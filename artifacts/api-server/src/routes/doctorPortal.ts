import { Router, type RequestHandler } from "express";
import mongoose from "mongoose";
import {
  GetDoctorPortalAccessResponse,
  GetDoctorPortalResponse,
  SubmitDoctorPortalQuizBody,
  SubmitDoctorPortalQuizParams,
  SubmitDoctorPortalQuizResponse,
  UpdateDoctorPortalLessonProgressBody,
  UpdateDoctorPortalLessonProgressParams,
  UpdateDoctorPortalLessonProgressResponse,
} from "@workspace/api-zod";
import { User } from "../mongodb/models";
import { DoctorPortalProgress } from "../mongodb/doctorPortalModels";
import { requireAuth } from "../middleware/rbac";
import {
  doctorPortalCourse,
  findDoctorPortalLesson,
  gradeDoctorPortalQuiz,
  normalizeDoctorPortalPhone,
  publicDoctorPortalCourse,
} from "../services/doctorPortalCourse";
import {
  buildDoctorPortalQuizHistoryAppend,
  toDoctorPortalProgressResponse,
} from "../services/doctorPortalProgress";

const router = Router();

async function findDoctorPortalAccountId(req: any): Promise<string | null> {
  const sessionUser = req.rbacUser;
  const userId = String(sessionUser?.id || "");
  const currentUser = mongoose.Types.ObjectId.isValid(userId)
    ? await User.findById(userId)
        .select({ phone: 1, whatsappPhone: 1, role: 1, isActive: 1 })
        .lean()
    : sessionUser?.email
      ? await User.findOne({ email: sessionUser.email })
          .select({ phone: 1, whatsappPhone: 1, role: 1, isActive: 1 })
          .lean()
      : null;

  if (
    !currentUser ||
    !["student", "teacher", "parent"].includes(String(currentUser.role)) ||
    currentUser.isActive === false ||
    ![currentUser.phone, currentUser.whatsappPhone].some(
      (phone) =>
        normalizeDoctorPortalPhone(phone) ===
        normalizeDoctorPortalPhone(process.env.DOCTOR_PORTAL_ALLOWED_PHONE),
    )
  ) {
    return null;
  }
  return String(currentUser._id);
}

const requireDoctorPortalAccount: RequestHandler = async (req, res, next) => {
  try {
    if (!normalizeDoctorPortalPhone(process.env.DOCTOR_PORTAL_ALLOWED_PHONE)) {
      res.status(503).json({ error: "البوابة الخاصة غير مهيأة بعد." });
      return;
    }
    if (mongoose.connection.readyState !== 1) {
      res.status(503).json({ error: "تعذر التحقق من الحساب حاليًا." });
      return;
    }

    const userId = await findDoctorPortalAccountId(req);
    if (!userId) {
      res.status(404).json({ error: "هذه الصفحة غير متاحة لهذا الحساب." });
      return;
    }

    (req as any).doctorPortalUserId = userId;
    next();
  } catch (error) {
    req.log.error({ error }, "Could not verify restricted doctor portal account");
    res.status(503).json({ error: "تعذر التحقق من الحساب حاليًا." });
  }
};

async function loadProgress(userId: string) {
  return DoctorPortalProgress.findOne({ userId }).lean();
}

router.get("/access", requireAuth, async (req, res): Promise<void> => {
  if (
    !normalizeDoctorPortalPhone(process.env.DOCTOR_PORTAL_ALLOWED_PHONE) ||
    mongoose.connection.readyState !== 1
  ) {
    res.status(503).json({ error: "تعذر التحقق من الحساب حاليًا." });
    return;
  }
  try {
    const response = GetDoctorPortalAccessResponse.parse({
      enabled: Boolean(await findDoctorPortalAccountId(req)),
    });
    res.set("Cache-Control", "private, no-store");
    res.json(response);
  } catch (error) {
    req.log.error({ error }, "Could not check restricted doctor portal access");
    res.status(503).json({ error: "تعذر التحقق من الحساب حاليًا." });
  }
});

router.get("/", requireAuth, requireDoctorPortalAccount, async (req, res): Promise<void> => {
  try {
    const userId = String((req as any).doctorPortalUserId);
    const savedProgress = await loadProgress(userId);
    const response = GetDoctorPortalResponse.parse({
      displayName: "هنا ياسر",
      course: publicDoctorPortalCourse(),
      progress: toDoctorPortalProgressResponse(savedProgress),
    });
    res.set("Cache-Control", "private, no-store");
    res.json(response);
  } catch (error) {
    req.log.error({ error }, "Could not load restricted doctor portal");
    res.status(500).json({ error: "تعذر تحميل المسار الطبي." });
  }
});

router.patch(
  "/lessons/:lessonId",
  requireAuth,
  requireDoctorPortalAccount,
  async (req, res): Promise<void> => {
    const params = UpdateDoctorPortalLessonProgressParams.safeParse(req.params);
    const body = UpdateDoctorPortalLessonProgressBody.safeParse(req.body);
    if (!params.success || !body.success) {
      res.status(400).json({ error: "بيانات التقدم غير صالحة." });
      return;
    }
    if (!findDoctorPortalLesson(params.data.lessonId)) {
      res.status(404).json({ error: "الدرس غير موجود." });
      return;
    }

    try {
      const userId = String((req as any).doctorPortalUserId);
      const update = body.data.completed
        ? { $addToSet: { completedLessonIds: params.data.lessonId } }
        : { $pull: { completedLessonIds: params.data.lessonId } };
      const progress = await DoctorPortalProgress.findOneAndUpdate(
        { userId },
        { ...update, $setOnInsert: { userId } },
        { upsert: true, new: true, setDefaultsOnInsert: true },
      ).lean();
      const response = UpdateDoctorPortalLessonProgressResponse.parse(
        toDoctorPortalProgressResponse(progress),
      );
      res.set("Cache-Control", "private, no-store");
      res.json(response);
    } catch (error) {
      req.log.error({ error }, "Could not save restricted doctor portal progress");
      res.status(500).json({ error: "تعذر حفظ التقدم." });
    }
  },
);

router.post(
  "/lessons/:lessonId/quiz",
  requireAuth,
  requireDoctorPortalAccount,
  async (req, res): Promise<void> => {
    const params = SubmitDoctorPortalQuizParams.safeParse(req.params);
    const body = SubmitDoctorPortalQuizBody.safeParse(req.body);
    if (!params.success || !body.success) {
      res.status(400).json({ error: "الإجابات غير صالحة." });
      return;
    }
    const lesson = findDoctorPortalLesson(params.data.lessonId);
    if (!lesson) {
      res.status(404).json({ error: "الدرس غير موجود." });
      return;
    }
    const graded = gradeDoctorPortalQuiz(lesson, body.data.answers);
    if (!graded) {
      res.status(400).json({ error: "أجب عن جميع أسئلة الدرس مرة واحدة." });
      return;
    }

    try {
      const userId = String((req as any).doctorPortalUserId);
      const attemptedAt = new Date();
      const attempt = {
        attemptId: new mongoose.Types.ObjectId().toString(),
        lessonId: lesson.id,
        score: graded.score,
        total: graded.total,
        attemptedAt: attemptedAt.toISOString(),
      };
      const previousProgress = await loadProgress(userId);
      const quizHistoryAppend = buildDoctorPortalQuizHistoryAppend(
        previousProgress,
        attempt,
      );
      const progress = await DoctorPortalProgress.findOneAndUpdate(
        { userId },
        {
          $set: {
            [`quizResults.${lesson.id}`]: {
              score: graded.score,
              total: graded.total,
              attemptedAt,
            },
          },
          $push: {
            quizHistory: {
              $each: quizHistoryAppend.map((entry) => ({
                ...entry,
                attemptedAt: new Date(entry.attemptedAt),
              })),
            },
          },
          $setOnInsert: { userId },
        },
        { upsert: true, new: true, setDefaultsOnInsert: true },
      ).lean();
      const response = SubmitDoctorPortalQuizResponse.parse({
        lessonId: lesson.id,
        score: graded.score,
        total: graded.total,
        results: graded.results,
          progress: toDoctorPortalProgressResponse(progress),
      });
      res.set("Cache-Control", "private, no-store");
      res.json(response);
    } catch (error) {
      req.log.error({ error }, "Could not save restricted doctor portal quiz");
      res.status(500).json({ error: "تعذر حفظ نتيجة الاختبار." });
    }
  },
);

export default router;
