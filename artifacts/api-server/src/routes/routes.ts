import type { Express, Request as ExpressRequest, Response } from "express";
type Request = ExpressRequest<Record<string, string>>;
import type { ISubscription, StudentProgram, TahsiliSubject } from "../mongodb/models";
import {
  Question,
  TahsiliQuestion,
  TahsiliQuestionDraft,
  TahsiliUnscoredPracticeAttempt,
} from "../mongodb/models";
import {
  DownloadQudratVerbalBookFileParams,
  GetTahsiliUnscoredPracticeResultParams,
  GetTahsiliUnscoredPracticeResultResponse,
  GetTahsiliUnscoredPracticeSourceImageParams,
  ListTahsiliUnscoredPracticeHistoryResponse,
  StartTahsiliUnscoredPracticeBody,
  StartTahsiliUnscoredPracticeResponse,
  StartTahsiliSubjectTestBody,
  SubmitTahsiliUnscoredPracticeBody,
  SubmitTahsiliUnscoredPracticeResponse,
  SubmitTahsiliSubjectTestBody,
  GetQudratQuantitativeBookLessonParams,
  GetQudratVerbalBookLessonParams,
  GetQudratVerbalVideoProgressResponse,
  RecordQudratVerbalVideoProgressBody,
  RecordQudratVerbalVideoProgressParams,
  RecordQudratVerbalVideoProgressResponse,
  SubmitQudratQuantitativeBookLessonBody,
  SubmitQudratQuantitativeBookLessonParams,
  SubmitQudratVerbalBookLessonBody,
  SubmitQudratVerbalBookLessonParams,
} from "@workspace/api-zod";
import { createServer, type Server } from "http";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import mongoose from 'mongoose';
import passport from 'passport';
import { Strategy as GoogleStrategy } from 'passport-google-oauth20';
import { storage } from "../storage";
import { examQuestionPayload, dailyExamQuestions } from "../services/examQuestionPayload";
import { attachPaperModelSourceImages } from "../services/paperModelQuestionImages";
import { createPaperModelPreparationCache } from "../services/paperModelPreparationCache";
import { calculatePaperModelScore, PaperModelScoreError } from "../services/paperModelScoring";
import { logger } from "../lib/logger";
import { registerExamLearningReportRoutes } from './examLearningReportRoutes';
import { registerQuestionVideoRoutes } from './questionVideoRoutes';
import { registerRemedialPracticeRoutes } from './remedialPracticeRoutes';
import { registerPreparationCourseRoutes } from './preparationCourseRoutes';
import { mongoStorage } from "../mongodb/mongoStorage";
import path from "path";
import fs from "fs";
import { fileURLToPath } from 'url';
import multer from 'multer';

import { insertQuestionSchema } from "@workspace/db";
import { TestType, TestDifficulty } from "../shared/types";
import bcrypt from 'bcryptjs';
import { registerInstitutionRoutes } from './institutions';
import { registerQuestionFeedbackRoutes } from './questionFeedbackRoutes';
import { registerPaperExamRoutes } from './paperExamRoutes';
import { savePaperExamResultToHistory } from '../services/paperExamResultHistory';
import {
  PaperExamService,
  paperExamQuestionPlan,
  type PaperExamConfig,
  type PaperExamQuestionCandidate,
} from '../services/paperExamService';
import { paperExamMongoRepository } from '../services/paperExamMongoRepository';
import { exec } from 'child_process';
import { sendTestEmail, sendOTPEmail, sendWelcomeEmail, sendSubscriptionApprovalEmail, sendExamResults, sendPasswordResetEmail, notifyAdminNewSubscription, notifyAdminReceiptUploaded, notifyAdminInstitutionRequest, sendInvitationEmail, sendCustomEmail } from '../services/emailService';
import crypto from 'crypto';
import { createAdminAccessToken } from '../adminSessionToken';
import {
  notifyAdminNewStudent,
  notifyAdminSubscription,
} from '../services/adminWhatsAppNotifications';
import { createGeideaPaymentRouter } from '../routes/geideaPaymentRoutes';
import { latestFutureSubscriptionEnd, subscriptionPeriod } from '../services/subscriptionBilling';
import {
  buildStudentQuestionSearchFilter,
  normalizeStudentQuestionSearchQuery,
  rankStudentQuestionSearchResults,
  toStudentQuestionSearchResult,
  type StudentQuestionSearchCategory,
} from '../services/studentQuestionSearch';
import {
  consumePhoneOtp,
  normalizeSaudiPhone,
  requestPhoneOtp,
  verifyPhoneOtp,
  verifyPhoneVerificationToken,
} from '../services/phoneOtpService';
import { authPhoneStorageCandidates } from '../services/authPhoneLookup';
import {
  createWalletSubscriptionGift,
  findStudentAccountByPhone,
  WalletGiftError,
} from '../services/walletGiftService';
import { sendWhatsAppText } from '../services/whatsappService';
import { readDeviceTrials, writeDeviceTrials } from '../services/deviceTrialStore';
import { getClientIp } from '../middleware/sessionIp';
import { isPublicLeaderboardEntry } from '../services/publicLeaderboard';
import {
  applyMonthlyLeaderboardAward,
  currentRiyadhMonth,
  getMonthlyLeaderboardEntries,
  getMonthlyLeaderboardSnapshot,
} from '../services/monthlyLeaderboardService';
import { sendStudentExamResult } from '../services/whatsappBot';
import {
  getDeviceKey,
  MAX_REGISTERED_DEVICES,
  publicDevices,
  registerDevice,
} from '../services/deviceSecurity';
import { createPushSubscriptionRouter } from '../pushSubscriptionRoutes';
import {
  PersistentMediaStorageUnavailableError,
  storeMediaBuffer,
} from '../services/mediaStorage';
import { fetchR2VerbalObject } from '../services/qudratVerbalBookFilesService';
import {
  TAHSILI_PLAYLIST_REFERENCES,
  TAHSILI_SOURCE_CATALOG,
} from '../services/tahsiliSourceCatalog';
import {
  completeLearningSession,
  createLearningSession,
  LearningAttemptError,
  recordVerifiedDailyStudyQuestion,
  recordVerifiedLearningAttempt,
} from '../services/learningProfileService';
import {
  calculateVerifiedStudyDayStreak,
  creditedStudySeconds,
  normalizeDailyGoalTarget,
} from '../services/studentProgressPolicy';
import { classifySavedTestProgram } from '../services/studentDashboardMetrics';
import { ExamGradingError, gradeTrustedExam } from '../services/trustedExamGrade';
import {
  getExamEligibleQuestionCounts,
  PersonalizedQuestionPoolError,
  selectPersonalizedExamSections,
} from '../services/personalizedQuestionBankService';
import {
  FOUNDATION_PLACEMENT_VERSION,
  getFoundationPlacementQuestion,
  getFoundationPlacementQuestions,
  scoreFoundationPlacementAssessment,
  shuffleFoundationPlacementQuestions,
  toPublicFoundationPlacementQuestion,
  type FoundationPlacementProgram,
} from '../services/foundationPlacementAssessment';
import {
  LearningErrorEvidence,
  LearningAttempt,
  LearningSession,
} from '../mongodb/learningProfileModels';
import {
  LearningErrorEvidenceError,
  publicLearningErrorEvidence,
  recordSelfReportedLearningErrorEvidence,
} from '../services/learningErrorService';
import {
  getQudratQuantitativeBook,
  getQudratQuantitativeBookLesson,
  QuantitativeBookServiceError,
  submitQudratQuantitativeBookLesson,
} from '../services/qudratQuantitativeBookService';
import {
  getQudratVerbalBook,
  getQudratVerbalBookLesson,
  submitQudratVerbalBookLesson,
  VerbalBookServiceError,
} from '../services/qudratVerbalBookService';
import {
  fetchQudratVerbalAnalogyVideo,
  fetchQudratVerbalBookFile,
  fetchQudratVerbalContextualErrorVideo,
  fetchQudratVerbalReadingComprehensionVideo,
  fetchQudratVerbalSentenceCompletionVideo,
  getQudratVerbalAnalogyVideo,
  getQudratVerbalBookFile,
  getQudratVerbalContextualErrorVideo,
  getQudratVerbalReadingComprehensionVideo,
  getQudratVerbalSentenceCompletionVideo,
  VerbalBookFileStorageError,
} from '../services/qudratVerbalBookFilesService';
import {
  MasteryError,
  listApprovedMasteryNodes,
  publicStudentMastery,
  recalculateMasteryForAttempt,
  recalculateStudentMastery,
} from '../services/masteryService';
import {
  StudentDiagnosticError,
  getStudentDiagnosticDecision,
  normalizeDiagnosticProgram,
  publicStudentDiagnosticDecision,
} from '../services/studentDiagnosticService';
import {
  getStudentRecommendations,
  publicStudentRecommendations,
} from '../services/studentRecommendationService';
import {
  annotateLearningReviewItemFromErrorEvidence,
  listDueLearningReviewItems,
  SpacedRepetitionError,
} from '../services/spacedRepetitionService';
import {
  DailyLearningSessionError,
  completeTodayLearningSession,
  getTodayLearningSession,
  publicTodayLearningSession,
  startTodayLearningSession,
  updateTodayLearningStep,
} from '../services/dailyLearningSessionService';
import {
  answerLearningCoachQuestion,
  generateAdaptiveQuestionFeedback,
  getStudentLearningCoachReport,
  selectAdaptiveQuestions,
} from '../services/studentLearningCoachService';
import { StudentDailyAdaptiveTest } from '../mongodb/learningCoachModels';
import { ensureStudentAccountTrial } from '../middleware/studentTrialAccess';
import { authPhoneLookupVariants } from "../services/authPhoneLookup";
import { TRIAL_CONFIG } from '../services/subscriptionEngine';
import {
  allowClientTechnicalReport,
  notifyTechnicalFailure,
} from '../services/technicalErrorAlerts';
import {
  QuestionSelectionError,
  publicQuestionSelection,
  selectAndPersistContentForSessionStep,
} from '../services/questionSelectionService';
import {
  AdaptiveLearningDecisionError,
  getAdaptiveLearningDecision,
  publicAdaptiveLearningDecision,
} from '../services/adaptiveLearningDecisionService';
import {
  LearningContentError,
  completeLearningContent,
  getFoundationPractice,
  getLearningContent,
  getLearningContentProgressSummary,
  getLearningContentProgress,
  publicLearningContentProgress,
  submitFoundationPractice,
  updateLearningContentProgress,
} from '../services/learningContentService';
import {
  getQudratVerbalVideoProgressSummary,
  recordQudratVerbalVideoProgress,
  VerbalVideoProgressError,
} from '../services/verbalVideoProgressService';
import {
  getFoundationLearningPath,
  isFoundationQuestionDifficulty,
  selectFoundationCoverageQuestions,
  type FoundationQuestionDifficulty,
} from '../services/foundationPersonalizationService';
import {
  LearningContentAnnotationError,
  createLearningContentAnnotation,
  deleteLearningContentAnnotation,
  listLearningContentAnnotations,
  updateLearningContentAnnotation,
} from '../services/learningContentAnnotationService';
import { redactImageBackedQuantitativeQuestionText } from '../services/studentQuestionTextPrivacy';

function getQuestionImageUrls(question: { imageUrl?: unknown; imageUrls?: unknown }): string[] {
  const urls = [
    ...(Array.isArray(question.imageUrls) ? question.imageUrls : []),
    question.imageUrl,
  ].filter((url): url is string => typeof url === 'string' && url.trim().length > 0);

  return Array.from(new Set(urls));
}

async function createQuestionBankCoverageTest(
  req: Request,
  res: Response,
  userId: string,
  category: 'verbal' | 'quantitative',
  count: number,
  difficulty: FoundationQuestionDifficulty,
): Promise<void> {
  const { questions: selectedQuestions, coverage } = await selectFoundationCoverageQuestions(
    userId,
    category,
    count,
    difficulty,
  );
  if (selectedQuestions.length === 0) {
    res.status(404).json({ message: 'لا توجد أسئلة متاحة بهذا المستوى حالياً' });
    return;
  }

  const attemptId = crypto.randomUUID();
  const session = req.session as any;
  const attempts = session.mobileExamAttempts || {};
  const now = Date.now();
  for (const [id, attempt] of Object.entries(attempts) as [string, any][]) {
    if (!attempt?.createdAt || now - Number(attempt.createdAt) > 2 * 60 * 60 * 1000) {
      delete attempts[id];
    }
  }

  let learningSessionId: string | undefined;
  if (mongoose.connection.readyState === 1 && mongoose.Types.ObjectId.isValid(userId)) {
    try {
      const learningSession = await createLearningSession(userId, {
        programId: 'program.qudrat',
        subjectId: category === 'verbal'
          ? 'subject.qudrat.verbal'
          : 'subject.qudrat.quantitative',
        idempotencyKey: `question-bank-coverage:${attemptId}`,
      });
      learningSessionId = String(learningSession.session._id);
    } catch (error) {
      console.error('[LearningAttempt] question-bank test session creation failed', error);
    }
  }

  const questions = selectedQuestions.map((question: any) => {
    const id = String(question._id);
    attempts[attemptId] ??= {
      userId,
      category,
      difficulty,
      createdAt: now,
      learningSessionId,
      coverage,
      status: 'in_progress',
      questions: [],
    };
    attempts[attemptId].questions.push({
      id,
      correctOptionIndex: Number(question.correctOptionIndex),
      optionsCount: Array.isArray(question.options) ? question.options.length : 0,
    });
    return {
      id,
      text: question.text,
      options: question.options,
      category,
      difficulty: question.difficulty || difficulty,
      imageUrl: getQuestionImageUrls(question)[0] || null,
      imageUrls: getQuestionImageUrls(question),
      source: typeof question.source?.passageText === 'string' && question.source.passageText.trim()
        ? {
            passageText: question.source.passageText,
            ...(typeof question.source.passageLabel === 'string' && question.source.passageLabel.trim()
              ? { passageLabel: question.source.passageLabel }
              : {}),
          }
        : undefined,
    };
  });

  session.mobileExamAttempts = attempts;
  await new Promise<void>((resolve, reject) =>
    req.session.save((error) => error ? reject(error) : resolve())
  );
  res.json({ attemptId, questions, total: questions.length, coverage });
}

async function saveLoginSession(req: Request, context: string) {
  const clientIp = getClientIp(req);
  if (!clientIp) {
    throw new Error("SESSION_IP_UNAVAILABLE");
  }
  (req.session as any).clientIp = clientIp;

  let lastError: unknown;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      await new Promise<void>((resolve, reject) => {
        req.session.save((error) => error ? reject(error) : resolve());
      });
      return;
    } catch (error) {
      lastError = error;
      if (attempt === 0) {
        await new Promise((resolve) => setTimeout(resolve, 75));
      }
    }
  }

  console.error(`[Auth] session save failed after retry (${context}):`, lastError);
  throw lastError instanceof Error ? lastError : new Error(String(lastError || "SESSION_SAVE_FAILED"));
}

const deviceLimitAlertCooldowns = new Map<string, number>();
const DEVICE_LIMIT_ALERT_COOLDOWN_MS = 10 * 60 * 1000;
const DEVICE_MANAGEMENT_TOKEN_TTL_MS = 15 * 60 * 1000;

const DEFAULT_PRIMARY_SUBSCRIPTION_PLAN = {
  key: 'pro',
  type: 'Pro',
  name: 'باقة 3 أشهر',
  durationDays: 90,
  priceSar: 39,
  description: 'اشتراك كامل لمدة 3 أشهر في منصة قدراتك التعليمية.',
  features: [
    'وصول كامل للمحتوى والاختبارات',
    'حفظ التقدم والإحصائيات',
    'خطة يومية ومتابعة مستمرة',
    'دعم فني عبر واتساب',
  ],
};

const SIX_MONTH_SUBSCRIPTION_PLAN = {
  key: 'proLifePlus',
  type: 'Pro Life Plus',
  name: 'باقة 6 أشهر',
  durationDays: 180,
  priceSar: 69,
  description: 'اشتراك كامل لمدة 6 أشهر في منصة قدراتك التعليمية.',
  features: DEFAULT_PRIMARY_SUBSCRIPTION_PLAN.features,
};

async function getPrimarySubscriptionPlan() {
  const { PlatformSetting } = await import('../mongodb/models');
  const setting = await PlatformSetting.findOne({ key: 'subscription_primary_plan' }).lean();
  const value = (setting?.value || {}) as Record<string, unknown>;
  const durationDays = Number(value.durationDays);
  const priceSar = Number(value.priceSar);
  return {
    ...DEFAULT_PRIMARY_SUBSCRIPTION_PLAN,
    ...value,
    durationDays: Number.isInteger(durationDays) && durationDays > 0 ? durationDays : DEFAULT_PRIMARY_SUBSCRIPTION_PLAN.durationDays,
    priceSar: Number.isFinite(priceSar) && priceSar >= 0 ? priceSar : DEFAULT_PRIMARY_SUBSCRIPTION_PLAN.priceSar,
    type: 'Pro',
    key: 'pro',
  };
}

async function getSubscriptionPlanCatalog() {
  const primaryPlan = await getPrimarySubscriptionPlan();
  return [
    {
      key: 'free',
      type: 'free',
      name: 'الباقة المجانية',
      durationDays: 0,
      priceSar: 0,
      description: 'ابدأ مجانًا مع وصول أساسي للتدريب.',
      features: ['اختبار مجاني يوميًا', 'محتوى أساسي', 'تقارير مختصرة'],
    },
    primaryPlan,
    SIX_MONTH_SUBSCRIPTION_PLAN,
  ];
}

async function getSubscriptionPlanByKey(planKey: string) {
  const plans = await getSubscriptionPlanCatalog();
  return plans.find((plan) => plan.key === planKey && plan.key !== 'free') || null;
}

function subscriptionIdentityCandidates(userId: unknown, email?: unknown) {
  const values: Array<string | mongoose.Types.ObjectId | number> = [];
  const rawId = String(userId || '').trim();
  if (rawId) {
    values.push(rawId);
    if (/^\d+$/.test(rawId)) values.push(Number(rawId));
    if (mongoose.Types.ObjectId.isValid(rawId)) {
      values.push(new mongoose.Types.ObjectId(rawId));
    }
  }
  const normalizedEmail = String(email || '').trim().toLowerCase();
  if (normalizedEmail) values.push(normalizedEmail);
  return values;
}

async function findActiveMongoSubscription(userId: unknown, email?: unknown) {
  const { Subscription } = await import('../mongodb/models');
  const candidates = subscriptionIdentityCandidates(userId, email);
  if (!candidates.length) return null;
  const now = new Date();
  return Subscription.findOne({
    userId: { $in: candidates },
    status: 'active',
    startDate: { $lte: now },
    endDate: { $gt: now },
  }).sort({ endDate: -1 });
}

function notifyDeviceLimitReached(user: any): void {
  let phone = '';
  try {
    phone = normalizeSaudiPhone(user?.phone || user?.phoneNumber || '');
  } catch {
    return;
  }
  const userKey = String(user?._id || user?.id || phone || '');
  if (!phone || !userKey) return;

  const now = Date.now();
  const lastAlertAt = deviceLimitAlertCooldowns.get(userKey) || 0;
  if (now - lastAlertAt < DEVICE_LIMIT_ALERT_COOLDOWN_MS) return;
  deviceLimitAlertCooldowns.set(userKey, now);

  const message = [
    'تنبيه أمني من قدراتك',
    '',
    'تم رفض محاولة تسجيل دخول من جهاز جديد لأن حسابك مستخدم على جهازين بالفعل.',
    'إذا كانت المحاولة منك، احذف جهازاً قديماً من صفحة الحساب ثم حاول مجدداً.',
    'إذا لم تكن منك، غيّر كلمة المرور فوراً.',
  ].join('\n');

  void Promise.resolve()
    .then(() => sendWhatsAppText(phone, message, "customer_security"))
    .catch((error) => {
      console.error('Failed to send device-limit WhatsApp alert:', error);
    });
}

function sendDeviceLimitResponse(req: Request, res: Response, user: any, devices: unknown) {
  const managementToken = crypto.randomBytes(24).toString('hex');
  (req.session as any).deviceManagement = {
    userId: String(user?._id || user?.id || ''),
    token: managementToken,
    expiresAt: Date.now() + DEVICE_MANAGEMENT_TOKEN_TTL_MS,
  };

  notifyDeviceLimitReached(user);
  return new Promise<void>((resolve) => {
    req.session.save((error) => {
      if (error) {
        console.error('Device management session save error:', error);
        res.status(500).json({ error: 'تعذر فتح إدارة الأجهزة. حاول مرة أخرى.' });
      } else {
        res.status(409).json({
          message: 'وصلت إلى الحد الأقصى لجهازين. اختر جهازًا من القائمة لحذفه ثم حاول تسجيل الدخول مجددًا.',
          code: 'DEVICE_LIMIT_REACHED',
          devices: publicDevices(devices),
          limit: MAX_REGISTERED_DEVICES,
          managementToken,
        });
      }
      resolve();
    });
  });
}

function deviceManagementAccess(req: Request) {
  const session = req.session as any;
  if (session.userId) {
    return { userId: String(session.userId), challenge: false };
  }

  const challenge = session.deviceManagement;
  const token = String(req.headers['x-device-management-token'] || '');
  if (
    challenge?.userId &&
    challenge.token &&
    token &&
    challenge.token === token &&
    Number(challenge.expiresAt) > Date.now()
  ) {
    return { userId: String(challenge.userId), challenge: true };
  }

  return null;
}

// RBAC System - Sprint 0
import { 
  requireAuth, 
  requirePermission, 
  requireAnyPermission, 
  requireRole, 
  requireAdmin as rbacRequireAdmin,
  requireInstitutionAccess,
  requireOwnership,
  permissions 
} from '../middleware/rbac';

// Get __dirname equivalent for ES modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

type ParentNotificationSummary = {
  linkedParents: number;
  sent: number;
  failed: number;
};

async function notifyLinkedParentsOfResult(
  studentId: string | number,
  result: any,
): Promise<ParentNotificationSummary> {
  try {
    const id = String(studentId);
    const percentage = Math.round(Number(result.percentage ?? (result.totalQuestions ? result.score / result.totalQuestions * 100 : 0)));
    const rawTestName = String(result.testName || result.testType || 'الاختبار');
    const testNames: Record<string, string> = {
      verbal: 'القدرات اللفظية',
      quantitative: 'القدرات الكمية',
      qiyas: 'اختبار قياس',
      standard: 'اختبار القدرات',
      paper_model: 'النموذج الورقي',
      qudrat_scientific: 'القدرات العامة - المسار العلمي',
      qudrat_literary: 'القدرات العامة - المسار الأدبي',
      tahsili: 'الاختبار التحصيلي',
    };
    const testName = testNames[rawTestName] || rawTestName;
    const score = Number(result.score || 0);
    const total = Number(result.totalQuestions || 0);
    let studentName = 'الطالب';
    const parentPhones = new Set<string>();
    const addParentPhone = (rawPhone: unknown) => {
      if (!rawPhone) return;
      try {
        parentPhones.add(normalizeSaudiPhone(String(rawPhone)));
      } catch (error) {
        console.warn('[Parent Results] Ignoring invalid parent phone number');
      }
    };

    try {
      const users = JSON.parse(fs.readFileSync('attached_assets/user.json', 'utf-8'));
      const student = users.find((user: any) => String(user.id) === id);
      studentName = student?.fullName || student?.name || student?.username || studentName;
      users
        .filter((user: any) => user.role === 'parent' && (user.childIds || []).map(String).includes(id))
        .forEach((parent: any) => {
          addParentPhone(parent.phone || parent.whatsapp);
        });
    } catch {}

    if (mongoose.connection.readyState === 1) {
      const { User } = await import('./mongodb/models');
      const student = await User.findById(id).lean().catch(() => null) as any;
      studentName = student?.fullName || student?.username || studentName;
      const parents = await User.find({ role: 'parent', childIds: id }).lean() as any[];
      parents.forEach(parent => {
        addParentPhone(parent.phone || parent.whatsappPhone);
      });
    }

    if (parentPhones.size === 0) {
      console.info(`[Parent Results] No linked parent found for student ${id}`);
      return { linkedParents: 0, sent: 0, failed: 0 };
    }

    const message = [
      `نتيجة جديدة للطالب ${studentName}`,
      `الاختبار: ${testName}`,
      `النتيجة: ${score} من ${total} (${percentage}%)`,
      'يمكنك مشاهدة جميع الإحصائيات من لوحة ولي الأمر في منصة قدراتك.',
      'للدعم: 0510510140',
    ].join('\n');
    const deliveries = await Promise.allSettled(
      [...parentPhones].map(phone => sendWhatsAppText(phone, message)),
    );
    const failedDeliveries = deliveries.filter(delivery => delivery.status === 'rejected').length;
    const sentDeliveries = deliveries.length - failedDeliveries;
    if (failedDeliveries > 0) {
      console.warn(
        `[Parent Results] ${failedDeliveries}/${deliveries.length} WhatsApp notifications failed for student ${id}`,
      );
    }
    if (sentDeliveries > 0) {
      console.info(
        `[Parent Results] ${sentDeliveries}/${deliveries.length} WhatsApp notifications sent for student ${id}`,
      );
    }
    return {
      linkedParents: parentPhones.size,
      sent: sentDeliveries,
      failed: failedDeliveries,
    };
  } catch (error) {
    console.error('Parent result notification error:', error);
    return { linkedParents: 0, sent: 0, failed: 1 };
  }
}

async function scheduleAiReviewAndEmail(bookingId: string, userId: string): Promise<void> {
  const { ExamBooking, User } = await import('./mongodb/models');
  const booking = await ExamBooking.findById(bookingId).lean() as any;
  if (!booking) return;

  const resultVisibleAt = booking.resultVisibleAt ? new Date(booking.resultVisibleAt).getTime() : Date.now() + 12 * 60 * 1000;
  const delayMs = Math.max(resultVisibleAt - Date.now(), 0);

  await new Promise(resolve => setTimeout(resolve, delayMs));

  try {
    const fresh = await ExamBooking.findById(bookingId).lean() as any;
    if (!fresh || fresh.aiReviewDone) {
      console.log(`[AI Review] Booking ${bookingId} already reviewed — skipping`);
      return;
    }

    console.log(`[AI Review] Starting AI review for booking ${bookingId}...`);
    const { reviewExamBooking } = await import('./services/aiExamReview');
    const result = await reviewExamBooking(fresh as any);

    await mongoStorage.updateExamBookingAfterAiReview(bookingId, {
      sectionResults: result.correctedSectionResults,
      totalScore: result.correctedTotalScore,
      verbalScore: result.correctedVerbalScore,
      quantScore: result.correctedQuantScore,
      totalScoreOutOf100: result.correctedTotalScoreOutOf100,
      verbalPercent: result.correctedVerbalPercent,
      quantPercent: result.correctedQuantPercent,
      correctAnswers: result.correctedCorrectAnswers,
      wrongAnswers: result.correctedWrongAnswers,
      skippedAnswers: result.correctedSkippedAnswers,
    });

    const dbUser = await User.findOne({ _id: userId }).lean() as any;
    const userEmail = dbUser?.email;
    const userFullName = dbUser?.fullName || dbUser?.name || dbUser?.username || 'الطالب';

    void sendStudentExamResult(dbUser?.whatsappPhone || dbUser?.phone, fresh).catch((error) =>
      console.error('[WhatsApp Exam Result] student notification failed:', error),
    );

    await notifyLinkedParentsOfResult(userId, {
      testType: fresh.examType || 'standard',
      score: result.correctedCorrectAnswers,
      totalQuestions: fresh.totalQuestions || 100,
      percentage: result.correctedTotalScoreOutOf100,
    });

    if (userEmail) {
      const scheduledAtStr = new Date(fresh.scheduledAt).toLocaleDateString('ar-SA', {
        year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit',
      });
      try {
        const sent = await sendExamResults(userEmail, userFullName, {
          bookingId,
          scheduledAt: scheduledAtStr,
          totalScoreOutOf100: result.correctedTotalScoreOutOf100,
          verbalPercent: result.correctedVerbalPercent,
          quantPercent: result.correctedQuantPercent,
          correctAnswers: result.correctedCorrectAnswers,
          wrongAnswers: result.correctedWrongAnswers,
          skippedAnswers: result.correctedSkippedAnswers,
          totalQuestions: 100,
          cheatingFlag: false,
        });
        if (sent) {
          await mongoStorage.markExamResultEmailSent(bookingId);
          console.log(`📧 [AI Review] نتيجة الاختبار المراجَعة أُرسلت إلى ${userEmail}`);
        }
      } catch (emailErr) {
        console.error('[AI Review] Error sending result email:', emailErr);
      }
    }
  } catch (err) {
    console.error(`[AI Review] Error reviewing booking ${bookingId}:`, err);
    await ExamBooking.findByIdAndUpdate(bookingId, {
      aiReviewDone: true,
      resultVisibleAt: new Date(),
    });
  }
}

async function recoverPendingAiReviews(): Promise<void> {
  if (mongoose.connection.readyState !== 1) {
    return;
  }

  try {
    const pending = await mongoStorage.getPendingAiReviews();
    if (pending.length === 0) return;
    console.log(`[AI Review Recovery] Found ${pending.length} bookings pending AI review`);
    for (const b of pending) {
      scheduleAiReviewAndEmail(String(b._id), b.userId).catch(e =>
        console.error('[AI Review Recovery] error:', e)
      );
    }
  } catch (err) {
    console.error('[AI Review Recovery] startup check failed:', err);
  }
}

async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  mapper: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let nextIndex = 0;
  const workerCount = Math.min(Math.max(1, concurrency), items.length);
  await Promise.all(
    Array.from({ length: workerCount }, async () => {
      while (true) {
        const index = nextIndex++;
        if (index >= items.length) return;
        results[index] = await mapper(items[index], index);
      }
    }),
  );
  return results;
}

export async function registerRoutes(app: Express): Promise<Server> {
  const emailProvider = process.env.SMTP2GO_API_KEY
    ? 'SMTP2Go'
    : (process.env.QODRATAK_MAIL_PASSWORD || process.env.SMTP_PASS)
      ? `secure SMTP (${process.env.MAIL_HOST || 'mailserver.dmail.sa'}:${process.env.MAIL_SMTP_PORT || '465'})`
      : 'not configured';
  console.log(`✅ Email service: ${emailProvider} - info@qodratak.sa`);

  // Admin middleware - Revalidates admin and its effective permissions on each request.
  const defaultLegacyAdminPermissions = [
    'view_dashboard',
    'view_students',
    'manage_students',
    'view_subscriptions',
    'manage_subscriptions',
    'view_questions',
    'manage_questions',
    'manage_tests',
    'manage_announcements',
    'manage_support',
    'manage_settings',
    'manage_exams',
    'manage_institutions',
    'manage_notifications',
    'manage_content',
    'manage_wallets',
    'manage_employees',
    'manage_accounting',
    'manage_question_reports',
    'manage_admins',
  ];
  const defaultSupportAdminPermissions = ['view_dashboard', 'view_students', 'manage_support', 'view_question_reports'];
  const legacyAdminPermission = (req: Request) => {
    const pathName = req.path.replace(/^\/api\/admin/, '');
    const readOnly = req.method === 'GET';
    if (pathName.startsWith('/dashboard')) return 'view_dashboard';
    if (pathName.startsWith('/users')) return readOnly ? 'view_students' : 'manage_students';
    if (pathName.startsWith('/subscriptions')) return readOnly ? 'view_subscriptions' : 'manage_subscriptions';
    if (pathName.startsWith('/questions') || pathName.startsWith('/question-contributions')) return readOnly ? 'view_questions' : 'manage_questions';
    if (pathName.startsWith('/test-templates')) return 'manage_tests';
    if (pathName.startsWith('/announcements') || pathName === '/broadcast-email') return 'manage_announcements';
    if (pathName.startsWith('/support-tickets') || pathName.startsWith('/whatsapp')) return 'manage_support';
    if (pathName.startsWith('/settings') || pathName.startsWith('/subscription-plan')) return 'manage_settings';
    if (pathName.startsWith('/scheduled-exams')) return 'manage_exams';
    if (pathName.startsWith('/institution-requests') || pathName.startsWith('/institutions')) return 'manage_institutions';
    if (pathName.startsWith('/notifications')) return 'manage_notifications';
    if (pathName.startsWith('/seasonal-exams') || pathName.startsWith('/foundation-content') || pathName.startsWith('/platform-reviews')) return 'manage_content';
    if (pathName.startsWith('/wallets') || pathName.startsWith('/leaderboard')) return 'manage_wallets';
    if (pathName.startsWith('/employees')) return 'manage_employees';
    if (pathName.startsWith('/accounting')) return 'manage_accounting';
    if (pathName.startsWith('/question-reports')) return 'manage_question_reports';
    if (pathName.startsWith('/admins')) return 'manage_admins';
    return null;
  };
  const hasLegacyAdminPermission = (admin: any, permission: string | null) => {
    if (!permission) return true;
    if (admin?.role === 'super_admin' || admin?.role === 'system_admin') return true;
    const permissions = Array.isArray(admin?.permissions) && admin.permissions.length > 0
      ? admin.permissions
      : admin?.role === 'support'
        ? defaultSupportAdminPermissions
        : defaultLegacyAdminPermissions;
    return permissions.includes('all') || permissions.includes(permission);
  };
  const requireAdmin = async (req: Request, res: Response, next: Function) => {
    try {
      const sessionAdmin = (req.session as any).admin;
      if (sessionAdmin?.isDemo) return res.status(401).json({ error: "أُلغي الدخول التجريبي؛ سجل الدخول بحساب الإدارة الفعلي" });

      if ((req.session as any).isAdmin && (req.session as any).adminId) {
        const admin = await mongoStorage.getAdminById((req.session as any).adminId);
        if (admin && admin.isActive !== false) {
          if (!hasLegacyAdminPermission(admin, legacyAdminPermission(req))) {
            return res.status(403).json({ error: 'ليس لديك صلاحية للوصول إلى هذا القسم' });
          }
          (req as any).admin = admin;
          next();
        } else {
          (req.session as any).isAdmin = false;
          (req.session as any).adminId = null;
          res.status(401).json({ error: 'تم إلغاء صلاحيات المدير' });
        }
    } else {
        res.status(401).json({ error: 'غير مصرح - يجب تسجيل الدخول كمدير' });
      }
    } catch (error) {
      console.error('Admin middleware error:', error);
      res.status(500).json({ error: 'خطأ في التحقق من الصلاحيات' });
    }
  };

  app.get('/api/subscription/plan', async (_req: Request, res: Response) => {
    try {
      const plan = await getPrimarySubscriptionPlan();
      const plans = await getSubscriptionPlanCatalog();
      res.json({ plan, plans });
    } catch (error) {
      console.error('Get public subscription plan error:', error);
      res.status(500).json({ error: 'فشل في جلب خطة الاشتراك' });
    }
  });

  // Add CORS headers for API routes (strict same origin only)
  app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    const host = req.headers.host;

    // Strict same origin check - exact match only
    const allowedOrigins = [
      `https://${host}`,
      `http://${host}`,
      `http://localhost:5000`,
      `https://localhost:5000`
    ];

    if (origin && allowedOrigins.includes(origin)) {
      res.header('Access-Control-Allow-Origin', origin);
      res.header('Access-Control-Allow-Credentials', 'true');
    } else if (!origin) {
      // No origin header means same-origin request (direct server call)
      res.header('Access-Control-Allow-Origin', `https://${host}`);
      res.header('Access-Control-Allow-Credentials', 'true');
    }

    res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization');
    res.header('Vary', 'Origin');

    if (req.method === 'OPTIONS') {
      res.sendStatus(200);
    } else {
      next();
    }
  });

  // Keep source OCR/stem text server-side for image-backed quantitative questions.
  // Explanation services can resolve it from the canonical question record.
  app.use('/api', (req, res, next) => {
    const requestPath = req.originalUrl.split("?")[0];
    if (/^\/api\/(?:admin|teacher)(?:\/|$)/.test(requestPath)) return next();
    const originalJson = res.json.bind(res);
    (res as any).json = (body: unknown) => {
      const session = (req as any).session;
      const role = String(session?.role || session?.userRole || (req as any).user?.role || "").toLowerCase();
      const isPrivileged = Boolean(
        (req as any).admin || session?.isAdmin || session?.admin ||
        ["admin", "teacher", "institution_admin", "institution_manager"].includes(role),
      );
      return originalJson(isPrivileged ? body : redactImageBackedQuantitativeQuestionText(body) as any);
    };
    next();
  });

  // Initialize passport
  app.use(passport.initialize());
  app.use(passport.session());
  app.use("/api", createGeideaPaymentRouter({
    requireAuth,
    getPlanByKey: getSubscriptionPlanByKey,
  }));

  passport.serializeUser((user: any, done) => {
    done(null, user);
  });

  passport.deserializeUser((user: any, done) => {
    done(null, user);
  });

  // Serve PDF files from attached_assets
  app.get('/api/download/book/:filename', (req: Request, res: Response) => {
    const filename = req.params.filename;
    const filePath = path.join(__dirname, '..', 'attached_assets', filename);

    // Check if file exists
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: 'File not found' });
    }

    // Set headers for PDF download
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(filename)}"`);

    // Stream the file
    const fileStream = fs.createReadStream(filePath);
    fileStream.pipe(res);
  });

  // Serve original question crops only for questions whose answer key has been
  // reviewed; OCR draft images are available exclusively in the admin queue.
  app.get('/api/tahsili/question-bank/:questionId/source-image', requireAuth, requireRole('student'), async (req: Request, res: Response) => {
    try {
      if (!await requireTahsiliStudentAccess(req, res)) return;
      const questionId = Number(req.params.questionId);
      if (!Number.isSafeInteger(questionId) || questionId < 1) {
        return res.status(400).json({ error: 'معرّف السؤال غير صالح' });
      }
      const question = await TahsiliQuestion.findOne({
        questionId,
        answerConfidence: 'verified',
      }).select('sourceImageObjectKey').lean() as any;
      if (!question?.sourceImageObjectKey) return res.status(404).json({ error: 'صورة السؤال غير متاحة' });
      const upstream = await fetchR2VerbalObject(question.sourceImageObjectKey, {
        method: 'GET',
        range: typeof req.headers.range === 'string' ? req.headers.range : undefined,
      });
      if (!upstream.ok && upstream.status !== 206) {
        return res.status(upstream.status === 404 ? 404 : 502).json({ error: 'تعذر تحميل صورة السؤال' });
      }
      res.status(upstream.status);
      for (const header of ['content-type', 'content-length', 'content-range', 'accept-ranges', 'etag']) {
        const value = upstream.headers.get(header);
        if (value) res.setHeader(header, value);
      }
      res.setHeader('Cache-Control', 'private, no-store');
      if (!upstream.body) return res.end();
      Readable.fromWeb(upstream.body as any).pipe(res);
    } catch (error) {
      req.log.error({ err: error }, 'Unable to serve reviewed Tahsili question image');
      if (!res.headersSent) res.status(503).json({ error: 'تعذر تحميل صورة السؤال الآن' });
    }
  });

  // Tahsili question bank (separate from the legacy Qudrat question bank).
  app.get('/api/tahsili/question-bank', requireAuth, requireRole('student'), async (req: Request, res: Response) => {
    try {
      if (!await requireTahsiliStudentAccess(req, res)) return;
      const { TahsiliQuestion } = await import('../mongodb/models');
      const page = Math.max(1, Number.parseInt(String(req.query.page || '1'), 10) || 1);
      const limit = Math.min(50, Math.max(1, Number.parseInt(String(req.query.limit || '12'), 10) || 12));
      const subject = String(req.query.subject || '').trim();
      const search = String(req.query.search || '').trim();
      const subcategory = String(req.query.subcategory || '').trim();
      const allowedSubjects = ['رياضيات', 'فيزياء', 'كيمياء', 'أحياء', 'علم الأرض'];
      const query: Record<string, unknown> = { answerConfidence: 'verified' };

      if (subject && subject !== 'الكل' && allowedSubjects.includes(subject)) query.subject = subject;
      if (subcategory && subcategory !== 'الكل') query.subcategory = subcategory;
      if (search) {
        query.$or = [
          { text: { $regex: search, $options: 'i' } },
          { topic: { $regex: search, $options: 'i' } },
          { subcategory: { $regex: search, $options: 'i' } },
        ];
      }

      const [total, questions, subjectCounts] = await Promise.all([
        TahsiliQuestion.countDocuments(query),
        TahsiliQuestion.find(query)
          .sort({ subject: 1, questionId: 1 })
          .skip((page - 1) * limit)
          .limit(limit)
          .select('questionId subject subcategory text options correctOptionIndex difficulty topic explanation sourcePage sourceQuestionNumber printedQuestionNumber sourceImageObjectKey')
          .lean(),
        TahsiliQuestion.aggregate([
          { $match: { answerConfidence: 'verified' } },
          { $group: { _id: '$subject', count: { $sum: 1 } } },
          { $sort: { _id: 1 } },
        ]),
      ]);

      const subcategoryQuery: Record<string, unknown> = { answerConfidence: 'verified' };
      if (subject && subject !== 'الكل' && allowedSubjects.includes(subject)) {
        subcategoryQuery.subject = subject as TahsiliSubject;
      }
      const subcategories = await TahsiliQuestion.distinct('subcategory', subcategoryQuery);

      res.json({
        questions: questions.map((question: any) => {
          const { sourceImageObjectKey, ...publicQuestion } = question;
          return {
            ...publicQuestion,
            sourceImageUrl: sourceImageObjectKey
              ? `/api/tahsili/question-bank/${question.questionId}/source-image`
              : null,
          };
        }),
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
        subjectCounts: Object.fromEntries(subjectCounts.map((item: { _id: string; count: number }) => [item._id, item.count])),
        subcategories: subcategories.filter(Boolean).sort(),
      });
    } catch (error) {
      console.error('Get Tahsili question bank error:', error);
      res.status(500).json({ error: 'فشل في جلب بنك أسئلة التحصيلي' });
    }
  });

  // Tahsili exam endpoints (protected) - using device-based approach like subscription/status
  app.get('/api/tahsili/exams/:examId', requireAuth, requireRole('student'), async (req: Request, res: Response) => {
    return res.status(410).json({
      error: 'تم إيقاف هذا الاختبار القديم. استخدم مركز الاختبارات المبني على الأسئلة المعتمدة.',
      code: 'TAHSILI_LEGACY_EXAM_RETIRED',
      testsPath: '/tahsilik/tests',
    });
    /*
    try {
      // Get deviceId and userId from query parameters (like subscription/status endpoint)
      const { deviceId, userId } = req.query;

      if (!deviceId) {
        return res.status(400).json({ error: 'Device ID is required' });
      }

      let hasActiveSubscription = false;

      // Check user subscription first (if userId is provided) - same logic as subscription/status
      if (userId) {
        try {
          const users = JSON.parse(fs.readFileSync("attached_assets/user.json", "utf-8"));
          const user = users.find((u: any) => u.id === parseInt(userId as string));

          if (user && user.subscription) {
            const now = new Date();
            // تأكد من تحويل التاريخ بشكل صحيح
            const endDateStr = user.subscription.endDate;
            const endDate = new Date(endDateStr + 'T23:59:59Z'); // إضافة الوقت لنهاية اليوم

            console.log('📅 Subscription check:', {
              userId,
              subscriptionType: user.subscription.type,
              endDateStr,
              endDate: endDate.toISOString(),
              now: now.toISOString(),
              isActive: now < endDate
            });

            // Check if subscription is active and not expired
            if (now < endDate) {
              // Define all valid premium subscription types
              const validPremiumTypes = ['Pro', 'Pro Life', 'Pro Life Plus', 'Pro Live'];

              if (validPremiumTypes.includes(user.subscription.type)) {
                hasActiveSubscription = true;
              }
            }
          }
        } catch (error) {
          console.error("Error reading user data:", error);
        }
      }

      // If no active user subscription, check device trials (same as subscription/status)
      if (!hasActiveSubscription) {
        try {
          const deviceTrials = readDeviceTrials();

          const deviceTrial = deviceTrials.find((trial: any) => trial.deviceId === deviceId);
          const now = new Date();

          if (deviceTrial) {
            const trialEnd = new Date(deviceTrial.trialEndDate);
            if (now < trialEnd) {
              hasActiveSubscription = true; // Trial is active
            }
          }
        } catch (error) {
          console.error("Error checking device trials:", error);
        }
      }

      if (!hasActiveSubscription) {
        return res.status(403).json({ error: 'Premium subscription required' });
      }

      const { examId } = req.params;

      // Map exam IDs to file names
      const examFiles: { [key: string]: string } = {
        'exam-50': 'exam-50.json',
        'exam-10': 'exam-10.json',
        'exam-100': 'exam-100.json',
        'exam-110': 'exam-110.json'
      };

      const fileName = examFiles[examId];
      if (!fileName) {
        return res.status(404).json({ error: 'Exam not found' });
      }

      // Use process.cwd() to ensure correct path in both dev and production
      const filePath = path.join(process.cwd(), 'server', 'data', fileName);

      // Check if file exists
      if (!fs.existsSync(filePath)) {
        console.error(`Exam file not found at: ${filePath}`);
        return res.status(404).json({ error: `لم يتم العثور على أسئلة الاختبار المحدد: ${examId}` });
      }

      // Read and parse the exam file
      const fileContent = fs.readFileSync(filePath, 'utf-8');
      const examData = JSON.parse(fileContent);

      const learningAttemptId = crypto.randomUUID();
      const session = (req as any).session;
      const tahsiliAttempts = session.tahsiliLearningAttempts || {};
      tahsiliAttempts[learningAttemptId] = {
        userId: String(session?.userId || ''),
        examId,
        sourceKey: `tahsili:${examId}:${learningAttemptId}`,
        createdAt: Date.now(),
        questions: (examData.questions || []).map((question: any, index: number) => ({
          questionId: String(index + 1),
          correctOptionIndex: Number(
            (question.answerOptions || []).findIndex((option: any) => option?.isCorrect === true),
          ),
          optionsCount: Array.isArray(question.answerOptions) ? question.answerOptions.length : 0,
        })),
      };
      session.tahsiliLearningAttempts = tahsiliAttempts;
      await new Promise<void>((resolve, reject) =>
        session.save((error: any) => error ? reject(error) : resolve())
      );
      const clientExamData = {
        ...examData,
        questions: (examData.questions || []).map((question: any) => ({
          ...question,
          answerOptions: (question.answerOptions || []).map(({ isCorrect: _isCorrect, ...option }: any) => option),
        })),
      };
      res.json({ ...clientExamData, learningAttemptId });
    } catch (error) {
      console.error('Error loading Tahsili exam:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
    */
  });

  app.post('/api/tahsili/exams/:examId/submit', requireAuth, requireRole('student'), async (req: Request, res: Response) => {
    return res.status(410).json({
      error: 'تم إيقاف تصحيح الاختبارات القديمة غير المراجعة.',
      code: 'TAHSILI_LEGACY_EXAM_RETIRED',
      testsPath: '/tahsilik/tests',
    });
    /*
    const session = (req as any).session;
    const userId = String(session?.userId || '');
    if (!userId) return res.status(401).json({ error: 'يجب تسجيل الدخول أولاً' });
    const attemptId = String(req.body?.learningAttemptId || '');
    const attempts = session.tahsiliLearningAttempts || {};
    const attempt = attempts[attemptId];
    if (!attempt || attempt.examId !== req.params.examId || attempt.userId !== userId) {
      return res.status(400).json({ error: 'جلسة اختبار التحصيلي غير موجودة أو انتهت' });
    }
    if (attempt.status === 'completed' && attempt.result) {
      return res.status(200).json({ ...attempt.result, duplicate: true });
    }
    if (Date.now() - Number(attempt.createdAt) > 2 * 60 * 60 * 1000) {
      delete attempts[attemptId];
      session.tahsiliLearningAttempts = attempts;
      await new Promise<void>((resolve) => session.save(() => resolve()));
      return res.status(410).json({ error: 'انتهت صلاحية الاختبار. ابدأ اختبارًا جديدًا.' });
    }

    try {
      const submitted = Array.isArray(req.body?.answers) ? req.body.answers : [];
      const answerMap = new Map<string, number | null>();
      for (const answer of submitted) {
        const questionId = String(answer?.questionId || '');
        const rawIndex = answer?.selectedOptionIndex;
        const selectedIndex = rawIndex === null || rawIndex === undefined || rawIndex === '' || rawIndex === -1
          ? null
          : Number(rawIndex);
        if (!questionId || (selectedIndex !== null && !Number.isInteger(selectedIndex))) {
          return res.status(400).json({ error: 'إجابة التحصيلي غير صالحة' });
        }
        if (answerMap.has(questionId)) {
          return res.status(409).json({ error: 'تم إرسال سؤال التحصيلي أكثر من مرة' });
        }
        answerMap.set(questionId, selectedIndex);
      }
      const allowedIds = new Set(attempt.questions.map((question: any) => question.questionId));
      if ([...answerMap.keys()].some((questionId) => !allowedIds.has(questionId))) {
        return res.status(400).json({ error: 'الإجابة لا تنتمي إلى جلسة الاختبار' });
      }

      const answeredQuestions = attempt.questions.filter((question: any) => {
        const selectedAnswer = answerMap.get(question.questionId);
        return selectedAnswer !== null && selectedAnswer !== undefined;
      });
      const recorded = await mapWithConcurrency(answeredQuestions, 8, (question: any) =>
        recordVerifiedLearningAttempt(userId, {
          questionId: question.questionId,
          sourceType: 'legacy_json',
          sourceKey: attempt.sourceKey,
          programId: 'program.tahsili',
          selectedAnswer: answerMap.get(question.questionId) ?? null,
          responseTime: Math.max(0, Math.min(7200, Number(submitted.find((answer: any) => String(answer.questionId) === question.questionId)?.responseTime) || 0)),
          idempotencyKey: `${String(req.body?.idempotencyKey || attemptId)}:${question.questionId}`,
          metadata: { flow: 'tahsili-file-exam', examId: req.params.examId },
        }, {
          correctOptionIndex: question.correctOptionIndex,
          optionsCount: question.optionsCount,
        }));
      const recordedByQuestionId = new Map(
        answeredQuestions.map((question: any, index: number) => [
          question.questionId,
          recorded[index],
        ]),
      );
      const totalQuestions = attempt.questions.length;
      const answeredCount = answeredQuestions.length;
      const correctAnswers = recorded.filter((result: any) => result.attempt?.isCorrect).length;
      const wrongAnswers = answeredCount - correctAnswers;
      const skippedQuestions = totalQuestions - answeredCount;
      const percentage = totalQuestions > 0 ? (correctAnswers / totalQuestions) * 100 : 0;
      let savedResult: any;
      if (mongoose.connection.readyState === 1 && mongoose.Types.ObjectId.isValid(userId)) {
        savedResult = await mongoStorage.createTestResult({
          userId,
          program: 'tahsili',
          testType: 'custom',
          testName: `اختبار التحصيلي ${req.params.examId}`,
          difficulty: 'mixed',
          score: correctAnswers,
          totalQuestions,
          correctAnswers,
          wrongAnswers,
          skippedQuestions,
          percentage,
          timeTaken: Math.max(0, Number(req.body?.timeTakenSeconds) || 0),
          pointsEarned: correctAnswers * 10 - wrongAnswers - skippedQuestions * 0.5,
          isOfficial: false,
        } as any);
      }
      const result = {
        score: correctAnswers,
        totalQuestions,
        correctAnswers,
        wrongAnswers,
        skippedQuestions,
        percentage,
        questionResults: attempt.questions.map((question: any) => {
          const record = recordedByQuestionId.get(question.questionId) as any;
          return {
            questionId: question.questionId,
            selectedOptionIndex: answerMap.get(question.questionId) ?? null,
            correctOptionIndex: question.correctOptionIndex,
            isAnswered: Boolean(record?.attempt?.isAnswered),
            isCorrect: Boolean(record?.attempt?.isCorrect),
          };
        }),
        savedResultId: savedResult?._id ? String(savedResult._id) : undefined,
      };
      attempt.status = 'completed';
      attempt.result = result;
      attempts[attemptId] = attempt;
      session.tahsiliLearningAttempts = attempts;
      await new Promise<void>((resolve, reject) =>
        session.save((error: any) => error ? reject(error) : resolve())
      );
      return res.status(201).json(result);
    } catch (error: any) {
      if (error instanceof LearningAttemptError) {
        const status = error.code === 'UNKNOWN_QUESTION' ? 404 : error.code === 'IDEMPOTENCY_CONFLICT' ? 409 : 400;
        return res.status(status).json({ error: error.message, code: error.code });
      }
      console.error('Tahsili exam submission error:', error);
      return res.status(500).json({ error: 'فشل في حفظ محاولة التحصيلي' });
    }
    */
  });

  // Google OAuth configuration (only if credentials are provided)
  if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) {
    const appUrl = (process.env.APP_URL || 'http://localhost:5000').replace(/\/$/, '');
    passport.use(new GoogleStrategy({
      clientID: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
      callbackURL: `${appUrl}/api/auth/google/callback`
    }, async (accessToken, refreshToken, profile, done) => {
    try {
      // Create or update user
      const email = profile.emails?.[0]?.value;
      const name = profile.displayName;

      if (!email) {
        return done(new Error('No email found'));
      }

      const users = JSON.parse(fs.readFileSync("attached_assets/user.json", "utf-8"));
      let user = users.find((u: any) => u.email === email);

      if (!user) {
        // Create new user
        user = {
          name,
          email,
          subscription: {
            type: "free",
            startDate: new Date().toISOString().split('T')[0],
            endDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
          }
        };
        users.push(user);
        fs.writeFileSync("attached_assets/user.json", JSON.stringify(users, null, 2));
      }

      return done(null, user);
    } catch (error) {
      return done(error);
    }
  }));
  }

  // Auth routes will be added here

  app.get("/api/seed-questions", async (req: Request, res: Response) => {
    return res.status(410).json({ message: "تم إيقاف مصدر الأسئلة القديم. أدخل بنكًا مراجعًا جديدًا قبل التفعيل." });
  });

  // Get questions by category and difficulty
  app.get("/api/questions", async (req: Request, res: Response) => {
    try {
      const { category, difficulty, excludeSeen } = req.query;
      const sessionUserId = (req as any).session?.userId;

      if (excludeSeen === 'true') {
        if (!sessionUserId) return res.status(401).json({ message: "سجّل الدخول لعرض الأسئلة المخصصة لك." });
        try {
          const requestedCount = Number(req.query.count ?? 2000);
          const count = Number.isSafeInteger(requestedCount)
            ? Math.max(1, Math.min(requestedCount, 2000))
            : 2000;
          const unseenQuestions = await mongoStorage.getUnseenQuestions(
            String(sessionUserId),
            count,
            { category: category as string | undefined }
          );
          return res.json(unseenQuestions.map((q: any) => ({
            id: q.questionId,
            questionId: q.questionId,
            _id: q._id,
            text: q.text,
            options: q.options,
            correctOptionIndex: q.correctOptionIndex,
            category: q.category,
            subcategory: q.subcategory,
            difficulty: q.difficulty,
            explanation: q.explanation,
            studentTip: q.studentTip,
            answerStatus: q.answerStatus,
            source: q.source,
            imageUrl: getQuestionImageUrls(q)[0],
            imageUrls: getQuestionImageUrls(q),
          })));
        } catch (error) {
          console.error("Personalized question selection failed:", error);
          return res.status(503).json({ message: "تعذر تجهيز أسئلتك المخصصة الآن. أعد المحاولة بعد قليل." });
        }
      }

      const pgQuestions = category && difficulty
        ? await storage.getQuestionsByCategoryAndDifficulty(category as string, difficulty as string)
        : category
          ? await storage.getQuestionsByCategory(category as string)
          : await storage.getAllQuestions();

      try {
        const mongoQuestions = await mongoStorage.getQuestions(
          category as string | undefined,
          undefined,
          difficulty as string | undefined,
          10000
        );
        if (mongoQuestions && mongoQuestions.length > 0) {
          const mongoIds = new Set(mongoQuestions.map((q: any) => q.questionId));
          const mongoTexts = new Set(mongoQuestions.map((q: any) => q.text).filter(Boolean));
          const pgOnly = pgQuestions.filter(
            (q: any) =>
              !mongoIds.has(q.id ?? q.questionId) &&
              !mongoTexts.has(q.text),
          );
          const merged = [
            ...mongoQuestions.map((q: any) => ({
              id: q.questionId,
              questionId: q.questionId,
              _id: q._id,
              text: q.text,
              options: q.options,
              correctOptionIndex: q.correctOptionIndex,
              category: q.category,
              subcategory: q.subcategory,
              difficulty: q.difficulty,
              explanation: q.explanation,
              studentTip: q.studentTip,
              answerStatus: q.answerStatus,
              source: q.source,
              imageUrl: getQuestionImageUrls(q)[0],
              imageUrls: getQuestionImageUrls(q),
            })),
            ...pgOnly,
          ];
          return res.json(merged);
        }
      } catch {}

      return res.json(pgQuestions);
    } catch (error) {
      console.error("Error fetching questions:", error);
      return res.status(500).json({ message: "Error fetching questions" });
    }
  });

  app.post("/api/questions/personalized", requireAuth, async (req: Request, res: Response) => {
    try {
      const userId = String((req as any).session?.userId || "");
      const sections = await selectPersonalizedExamSections(userId, req.body?.sections);
      return res.json({
        sections: sections.map(({ sectionNumber, questions }) => ({
          sectionNumber,
          questions: questions.map((question: any) => ({
            id: question.questionId,
            questionId: question.questionId,
            _id: String(question._id),
            text: question.text,
            options: question.options,
            correctOptionIndex: question.correctOptionIndex,
            category: question.category,
            subcategory: question.subcategory,
            difficulty: question.difficulty,
            explanation: question.explanation,
            studentTip: question.studentTip,
            answerStatus: question.answerStatus,
            source: question.source,
            imageUrl: getQuestionImageUrls(question)[0],
            imageUrls: getQuestionImageUrls(question),
          })),
        })),
      });
    } catch (error) {
      if (error instanceof PersonalizedQuestionPoolError) {
        return res.status(error.status).json({ message: error.message });
      }
      console.error("Personalized exam question selection failed:", error);
      return res.status(503).json({ message: "تعذر تجهيز الاختبار الآن. أعد المحاولة بعد قليل." });
    }
  });

  app.get("/api/student/question-progress", requireAuth, async (req: Request, res: Response) => {
    try {
      const userId = String((req as any).session?.userId || "");
      return res.json(await mongoStorage.getStudentQuestionProgress(userId));
    } catch (error) {
      console.error("Student question progress failed:", error);
      return res.status(503).json({ message: "تعذر تحميل تقدم مكتبة الأسئلة الآن." });
    }
  });

  // Get questions statistics
  app.get("/api/questions/stats", async (req: Request, res: Response) => {
    try {
      const { Question } = await import("../mongodb/models");
      const [verbalCount, quantitativeCount, allVerbalCount, allQuantitativeCount, examEligibleCounts] = await Promise.all([
        Question.countDocuments({ category: "verbal", answerStatus: "approved" }),
        Question.countDocuments({ category: "quantitative", answerStatus: "approved" }),
        Question.countDocuments({ category: "verbal" }),
        Question.countDocuments({ category: "quantitative" }),
        getExamEligibleQuestionCounts(),
      ]);
      const totalCount = verbalCount + quantitativeCount;

      const roundedToHundred = Math.floor(totalCount / 100) * 100;

      return res.json({
        verbal: verbalCount,
        quantitative: quantitativeCount,
        total: totalCount,
        roundedTotal: roundedToHundred,
        allVerbal: allVerbalCount,
        allQuantitative: allQuantitativeCount,
        allTotal: allVerbalCount + allQuantitativeCount,
        examEligibleVerbal: examEligibleCounts.verbal,
        examEligibleQuantitative: examEligibleCounts.quantitative,
        examEligibleTotal: examEligibleCounts.verbal + examEligibleCounts.quantitative,
      });
    } catch (error) {
      console.error("Error fetching questions stats:", error);
      return res.status(500).json({ message: "Error fetching questions stats" });
    }
  });

  // Get all questions from JSON file (for book generation)
  app.get("/api/questions/all", async (req: Request, res: Response) => {
    try {
      const { Question } = await import("../mongodb/models");
      const [verbal, quantitative] = await Promise.all([
        Question.find({ category: "verbal" }).lean(),
        Question.find({ category: "quantitative" }).lean(),
      ]);
      return res.json({ verbal, quantitative });
    } catch (error) {
      console.error("Error fetching all questions:", error);
      return res.status(500).json({ message: "Error fetching all questions" });
    }
  });

  const searchStudentQuestions = async (req: Request, res: Response) => {
    try {
      const query = normalizeStudentQuestionSearchQuery(req.query.query);
      if (!query) {
        return res.status(400).json({ message: "اكتب كلمة أو رقمًا للبحث (حتى 240 حرفًا)." });
      }

      const rawCategory = req.query.category;
      const category = rawCategory === "verbal" || rawCategory === "quantitative" || rawCategory === "general"
        ? rawCategory as StudentQuestionSearchCategory
        : undefined;
      if (rawCategory !== undefined && rawCategory !== "all" && !category) {
        return res.status(400).json({ message: "تصنيف البحث غير صالح." });
      }

      const candidateQuestions = await Question.find(buildStudentQuestionSearchFilter(query, category))
        .select("questionId category subcategory text options difficulty topic section imageUrl imageUrls keywords")
        .limit(160)
        .lean()
        .exec();
      const results = rankStudentQuestionSearchResults(candidateQuestions as any[], query)
        .slice(0, 20)
        .map((question) => toStudentQuestionSearchResult(question as any));

      return res.json({ query, total: results.length, results });
    } catch (error) {
      logger.error({ error }, "Student question search failed");
      return res.status(500).json({ message: "تعذر البحث الآن. حاول مرة أخرى." });
    }
  };

  // Both paths now require a student session and return sanitized, approved content only.
  app.get("/api/student/questions/search", requireAuth, requireRole("student"), searchStudentQuestions);
  app.get("/api/questions/search", requireAuth, requireRole("student"), searchStudentQuestions);

  app.post('/api/learning/foundation-test', requireAuth, async (req: Request, res: Response): Promise<void> => {
    const userId = studentOnly(req, res);
    if (!userId) return;
    const category = String(req.body?.category || '');
    const count = Number(req.body?.count);
    const difficulty = String(req.body?.difficulty || '');
    if (
      (category !== 'verbal' && category !== 'quantitative') ||
      !Number.isInteger(count) ||
      count < 5 ||
      count > 60 ||
      !isFoundationQuestionDifficulty(difficulty)
    ) {
      res.status(400).json({ message: 'بيانات الاختبار غير صالحة' });
      return;
    }
    try {
      await createQuestionBankCoverageTest(req, res, userId, category, count, difficulty);
    } catch (error) {
      console.error('Foundation coverage test creation failed:', error);
      res.status(500).json({ message: 'تعذر إنشاء الاختبار حالياً' });
    }
  });

  // Get random questions for multiplayer / custom use
  app.get("/api/questions/random", async (req: Request, res: Response) => {
    try {
      const count = Math.min(parseInt(String(req.query.count || '10')), 100);
      const type = String(req.query.type || 'mixed');
      let category: string | undefined;
      if (type === 'verbal') category = 'verbal';
      else if (type === 'quantitative') category = 'quantitative';

      const all = await mongoStorage.getQuestions(category, undefined, undefined, 3000);
      if (!all || all.length === 0) {
        return res.json({ questions: [] });
      }
      const shuffled = [...all].sort(() => Math.random() - 0.5).slice(0, count);
      const questions = shuffled.map((q: any) => ({
        _id: q._id,
        id: q.questionId || q._id,
        text: q.text,
        question: q.text,
        options: q.options,
        choices: q.options,
        correctOptionIndex: q.correctOptionIndex ?? 0,
        correctAnswer: q.correctOptionIndex ?? 0,
        type: q.category || 'verbal',
        category: q.category,
        difficulty: q.difficulty,
        explanation: q.explanation,
        imageUrl: getQuestionImageUrls(q)[0],
        imageUrls: getQuestionImageUrls(q),
      }));
      return res.json({ questions, total: questions.length });
    } catch (error) {
      console.error("Error fetching random questions:", error);
      return res.status(500).json({ message: "Error fetching random questions" });
    }
  });

  // Mobile exam flow keeps answer keys on the server and grades against the
  // authenticated session. This prevents clients from forging scores/user IDs.
  app.get("/api/mobile/questions/free-test/:category", requireAuth, async (req: Request, res: Response) => {
    try {
      const category = String(req.params.category);
      const sessionUserId = String((req as any).session?.userId || '');
      if (!sessionUserId) return res.status(401).json({ message: 'يجب تسجيل الدخول' });
      if (category !== 'verbal' && category !== 'quantitative') {
        return res.status(400).json({ message: "Category must be 'verbal' or 'quantitative'" });
      }
      await createQuestionBankCoverageTest(req, res, sessionUserId, category, 20, 'mixed');
    } catch (error) {
      console.error('Mobile free-test error:', error);
      return res.status(500).json({ message: 'تعذر تحميل الاختبار حالياً' });
    }
  });

  app.post("/api/mobile/test-results", requireAuth, async (req: Request, res: Response) => {
    try {
      const sessionUserId = String((req as any).session?.userId || '');
      const attemptId = String(req.body?.attemptId || '');
      const attempts = (req.session as any).mobileExamAttempts || {};
      const attempt = attempts[attemptId];
      if (!attempt || attempt.userId !== sessionUserId) {
        return res.status(400).json({ message: 'انتهت جلسة الاختبار أو تم إرسالها مسبقاً' });
      }
      if (attempt.status === 'completed' && attempt.result) {
        return res.status(200).json({ ...attempt.result, duplicate: true });
      }
      if (Date.now() - Number(attempt.createdAt) > 2 * 60 * 60 * 1000) {
        delete attempts[attemptId];
        return res.status(410).json({ message: 'انتهت صلاحية الاختبار. ابدأ اختباراً جديداً.' });
      }

      const submitted = Array.isArray(req.body?.answers) ? req.body.answers : [];
      if (submitted.length > attempt.questions.length) {
        return res.status(400).json({ message: 'عدد الإجابات أكبر من عدد أسئلة الاختبار' });
      }
      const answerMap = new Map<string, { selectedIndex: number; responseTime: number }>();
      for (const answer of submitted) {
        const questionId = String(answer?.questionId || '');
        const selectedIndex = Number(answer?.selectedIndex);
        const responseTime = Math.max(0, Math.min(Number(answer?.responseTime) || 0, 86400));
        const matchingQuestion = attempt.questions.find((question: any) => String(question.id) === questionId);
        if (
          !questionId ||
          !matchingQuestion ||
          answerMap.has(questionId) ||
          !Number.isInteger(selectedIndex) ||
          selectedIndex < 0 ||
          (Number.isInteger(matchingQuestion.optionsCount) && selectedIndex >= matchingQuestion.optionsCount)
        ) {
          return res.status(400).json({ message: 'تحتوي الإجابات على سؤال أو خيار غير صالح' });
        }
        answerMap.set(questionId, { selectedIndex, responseTime });
      }
      const totalQuestions = attempt.questions.length;
      let score = 0;
      let skippedQuestions = 0;
      for (const question of attempt.questions) {
        if (!answerMap.has(question.id)) skippedQuestions += 1;
        else if (answerMap.get(question.id)?.selectedIndex === question.correctOptionIndex) score += 1;
      }
      const wrongAnswers = totalQuestions - score - skippedQuestions;
      const pointsEarned = score * 10 - wrongAnswers - skippedQuestions * 0.5;
      const percentage = totalQuestions > 0 ? score / totalQuestions * 100 : 0;
      const timeTaken = Math.max(0, Math.min(Number(req.body?.timeTaken) || 0, 2 * 60 * 60));

      if (mongoose.connection.readyState === 1 && mongoose.Types.ObjectId.isValid(sessionUserId)) {
        for (const question of attempt.questions) {
          await recordVerifiedLearningAttempt(sessionUserId, {
            questionId: String(question.id),
            sourceType: 'mongo_question',
            sourceKey: 'question-bank',
            programId: 'program.qudrat',
            subjectId: attempt.category === 'verbal'
              ? 'subject.qudrat.verbal'
              : 'subject.qudrat.quantitative',
            selectedAnswer: answerMap.get(question.id)?.selectedIndex ?? null,
            responseTime: answerMap.get(question.id)?.responseTime ?? 0,
            sessionId: attempt.learningSessionId,
            idempotencyKey: `mobile-free:${attemptId}:${question.id}`,
            metadata: {
              flow: 'question-bank-coverage-test',
              difficulty: attempt.difficulty || 'mixed',
            },
          });
        }
      }

      let savedResult: any;
      if (mongoose.Types.ObjectId.isValid(sessionUserId)) {
        savedResult = await mongoStorage.createTestResult({
          userId: sessionUserId,
          program: 'qudrat',
          testType: attempt.category,
          difficulty: attempt.difficulty || 'mixed',
          score,
          totalQuestions,
          correctAnswers: score,
          wrongAnswers,
          skippedQuestions,
          percentage,
          timeTaken,
          pointsEarned,
          isOfficial: false,
        } as any);
      } else {
        const numericUserId = Number(sessionUserId);
        if (!Number.isFinite(numericUserId)) {
          return res.status(400).json({ message: 'معرّف المستخدم غير صالح' });
        }
        savedResult = await storage.createTestResult({
          userId: numericUserId,
          testType: attempt.category,
          difficulty: 'mixed',
          score,
          totalQuestions,
          pointsEarned,
        });
      }

      try {
        await mongoStorage.markQuestionsAsSeen(
          sessionUserId,
          attempt.questions.map((question: any) => question.id),
        );
      } catch {}
      const parentNotification = await notifyLinkedParentsOfResult(sessionUserId, {
        ...savedResult,
        testType: attempt.category,
        score,
        totalQuestions,
        percentage,
      });
      const responsePayload = {
        ...(typeof savedResult?.toObject === 'function' ? savedResult.toObject() : savedResult),
        score,
        totalQuestions,
        correctAnswers: score,
        wrongAnswers,
        skippedQuestions,
        percentage,
        pointsEarned,
        parentNotification,
      };
      attempt.status = 'completed';
      attempt.result = responsePayload;
      attempts[attemptId] = attempt;
      (req.session as any).mobileExamAttempts = attempts;
      await new Promise<void>((resolve, reject) =>
        req.session.save((error) => error ? reject(error) : resolve())
      );
      return res.status(201).json(responsePayload);
    } catch (error) {
      console.error('Mobile test result error:', error);
      return res.status(500).json({ message: 'تعذر حفظ نتيجة الاختبار' });
    }
  });

  app.get("/api/mobile/test-results", requireAuth, async (req: Request, res: Response) => {
    try {
      const sessionUserId = String((req as any).session?.userId || '');
      if (mongoose.Types.ObjectId.isValid(sessionUserId)) {
        const { results } = await mongoStorage.getUserTestResults(sessionUserId, 1, 100);
        return res.json(results);
      }
      const numericUserId = Number(sessionUserId);
      if (!Number.isFinite(numericUserId)) return res.status(400).json({ message: 'معرّف المستخدم غير صالح' });
      return res.json(await storage.getTestResultsByUser(numericUserId));
    } catch (error) {
      console.error('Mobile test results error:', error);
      return res.status(500).json({ message: 'تعذر تحميل النتائج' });
    }
  });

  // Get a specific question by ID
  app.get("/api/questions/:id", async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const question = await storage.getQuestionsById(parseInt(id));

      if (!question) {
        return res.status(404).json({ message: "Question not found" });
      }

      return res.json(question);
    } catch (error) {
      console.error("Error fetching question:", error);
      return res.status(500).json({ message: "Error fetching question" });
    }
  });

  // Get questions for free tests (20 mixed questions)
  app.get("/api/questions/free-test/:category", async (req: Request, res: Response) => {
    try {
      const { category } = req.params;
      const sessionUserId = (req as any).session?.userId;

      if (category !== 'verbal' && category !== 'quantitative') {
        return res.status(400).json({ message: "Category must be 'verbal' or 'quantitative'" });
      }

      // For logged-in users, return unseen questions
      if (sessionUserId) {
        try {
          const unseenQuestions = await mongoStorage.getUnseenQuestions(
            String(sessionUserId),
            200,
            { category }
          );
          const validUnseen = dailyExamQuestions(unseenQuestions);
          if (validUnseen.length > 0) return res.json(validUnseen);
          return res.status(409).json({ message: "أنهيت الأسئلة المتاحة لهذا القسم؛ لا توجد إجابات خاطئة لإعادتها الآن." });
        } catch (error) {
          console.error("Personalized daily question selection failed:", error);
          return res.status(503).json({ message: "تعذر تجهيز اختبارك اليومي الآن." });
        }
      }

      const allQuestions = await storage.getQuestionsByCategory(category);
      const shuffled = [...allQuestions].sort(() => Math.random() - 0.5);
      const selectedQuestions = dailyExamQuestions(shuffled);

      return res.json(selectedQuestions);
    } catch (error) {
      console.error("Error fetching free test questions:", error);
      return res.status(500).json({ message: "Error fetching free test questions" });
    }
  });

  // Bulk insert questions endpoint (for admins) - Protected by RBAC
  app.post("/api/questions/bulk", requireAuth, requirePermission(permissions.QUESTIONS_CREATE), async (req: Request, res: Response) => {
    try {
      const { questions: questionsData } = req.body;

      if (!Array.isArray(questionsData) || questionsData.length === 0) {
        return res.status(400).json({ message: "Questions array is required" });
      }

      // Convert questions from the uploaded format to our schema format
      const convertedQuestions: any[] = questionsData.map((q: any) => ({
        category: "quantitative",
        subcategory: q.category || "عام",
        text: q.text,
        options: q.options,
        correctOptionIndex: q.correctOptionIndex,
        difficulty: "intermediate",
        explanation: q.explanation || "",
        topic: q.category || "general",
        dialect: "standard",
        keywords: [q.category || "general"],
        section: 1
      }));

      // Insert questions using storage
      const insertedQuestions = [];
      for (const question of convertedQuestions) {
        const inserted = await storage.createQuestion(question);
        insertedQuestions.push(inserted);
      }

      return res.json({
        success: true,
        count: insertedQuestions.length,
        questions: insertedQuestions
      });
    } catch (error) {
      console.error("Error bulk inserting questions:", error);
      return res.status(500).json({ message: "Error inserting questions", error: String(error) });
    }
  });

  // Custom exam creation removed

  // Save test result - نظام النقاط الموحد: +10 صح، -1 خطأ، -0.5 متروك - Protected by RBAC
  app.post("/api/test-results", requireAuth, async (req: Request, res: Response) => {
    let learningAttemptsRecorded = 0;
    try {
      const {
        userId,
        testType,
        difficulty,
        score,
        totalQuestions,
        timeTaken,
        skippedQuestions,
        questionIds,
        answers,
        learningAnswers,
        scoredQuestionIds,
        idempotencyKey,
        sourceKey,
        institutionTestAssignmentId,
        examId,
        programId = 'program.qudrat',
        subjectId,
        sessionId,
      } = req.body;
      const sessionUserId = String((req as any).session?.userId || '');
      const effectiveUserId = userId || sessionUserId;

      if (!testType || !difficulty || score === undefined || !totalQuestions) {
        return res.status(400).json({ message: "Missing required fields" });
      }
      if (!sessionUserId || (userId && String(userId) !== sessionUserId)) {
        return res.status(403).json({ message: "لا يمكنك حفظ نتيجة لحساب آخر" });
      }

      let institutionalAssignment: any = null;
      let institutionalName = "";
      if (institutionTestAssignmentId !== undefined && institutionTestAssignmentId !== null && institutionTestAssignmentId !== "") {
        if (!mongoose.Types.ObjectId.isValid(String(institutionTestAssignmentId))) {
          return res.status(400).json({ message: "معرّف اختبار المؤسسة غير صالح" });
        }
        const [{ Institution, User, TestResult }, { InstitutionMember, InstitutionTestAssignment }, { activeInstitution, canStudentSubmitInstitutionTest }] = await Promise.all([
          import("../mongodb/models"),
          import("../mongodb/institutionModels"),
          import("../services/institutionService"),
        ]);
        const [student, membership] = await Promise.all([
          User.findById(sessionUserId).select("role").lean() as any,
          InstitutionMember.findOne({ userId: sessionUserId, role: "student", status: "active" }).lean() as any,
        ]);
        if (!student || student.role !== "student" || !membership) {
          return res.status(403).json({ message: "هذا الاختبار مخصص لطلاب المؤسسة المسجلين فقط." });
        }
        const [institution, assignment] = await Promise.all([
          Institution.findById(membership.institutionId).lean() as any,
          InstitutionTestAssignment.findOne({
            _id: institutionTestAssignmentId,
            institutionId: membership.institutionId,
            status: "active",
          }).lean() as any,
        ]);
        const previousResult = await TestResult.findOne({
          userId: sessionUserId,
          institutionTestAssignmentId: String(institutionTestAssignmentId),
        }).select("_id").lean();
        const access = canStudentSubmitInstitutionTest({
          userRole: student.role,
          memberRole: membership.role,
          memberStatus: membership.status,
          memberInstitutionId: membership.institutionId,
          institutionId: assignment?.institutionId || membership.institutionId,
          institutionIsActive: activeInstitution(institution),
          assignmentStatus: assignment?.status,
          dueAt: assignment?.dueAt,
          assignedExamId: Number(assignment?.examId ?? -1),
          submittedExamId: Number(examId),
          alreadyCompleted: Boolean(previousResult),
        });
        if (!access.allowed) return res.status(access.status).json({ message: access.message });
        institutionalAssignment = assignment;
        institutionalName = String(institution.name || "المؤسسة");
      }

      let resolvedScore = Number(score);
      let resolvedTotalQuestions = Number(totalQuestions);
      let resolvedSkippedQuestions = Number(skippedQuestions || 0);
      let resolvedWrongAnswers = resolvedTotalQuestions - resolvedScore - resolvedSkippedQuestions;
      let resolvedQuestionIds = Array.isArray(questionIds) ? questionIds.map(String) : [];
      let practiceQuestionOutcomes: Array<{ questionId: string; isCorrect: boolean }> = [];
      let correctedQuestions: any[] | undefined;
      if (Array.isArray(learningAnswers)) {
        if (!Array.isArray(scoredQuestionIds) || !scoredQuestionIds.length ||
            scoredQuestionIds.length > 2000 ||
            scoredQuestionIds.some((id: unknown) => typeof id !== 'string' || !/^[a-f0-9]{24}$/.test(id)) ||
            new Set(scoredQuestionIds).size !== scoredQuestionIds.length) {
          return res.status(400).json({ message: 'تعذر التحقق من قائمة أسئلة الاختبار. حدّث الصفحة وأعد المحاولة.' });
        }
        const gradingQuestions = await Question.find({ _id: { $in: scoredQuestionIds } })
          .select('_id questionId options correctOptionIndex answerStatus explanation studentTip subcategory source.passageText source.passageLabel').lean();
        if (gradingQuestions.length !== scoredQuestionIds.length) {
          return res.status(400).json({ message: 'بعض أسئلة الاختبار غير موجودة؛ لم تُحفظ درجة غير موثقة.' });
        }
        try {
          const grade = gradeTrustedExam(gradingQuestions as any, learningAnswers);
          resolvedScore = grade.score;
          resolvedTotalQuestions = grade.totalQuestions;
          resolvedSkippedQuestions = grade.skippedQuestions;
          resolvedWrongAnswers = grade.wrongAnswers;
          resolvedQuestionIds = gradingQuestions.map((q) => String(q.questionId));
          const answerByQuestionId = new Map<string, any>(
            learningAnswers.map((answer: any) => [
              String(answer?.questionId || answer?.id || ""),
              answer,
            ]),
          );
          practiceQuestionOutcomes = gradingQuestions.map((question: any) => {
            const answer = answerByQuestionId.get(String(question._id));
            const selected = answer?.selectedAnswer ?? answer?.selectedOptionIndex;
            const isAnswered = selected !== null && selected !== undefined && selected !== "" &&
              selected !== -1 && selected !== "-1";
            return {
              questionId: String(question._id),
              isCorrect: isAnswered && Number(selected) === Number(question.correctOptionIndex),
            };
          });
          correctedQuestions = gradingQuestions.map((q) => ({
            _id: String(q._id), correctOptionIndex: q.correctOptionIndex,
            explanation: q.explanation, studentTip: q.studentTip, subcategory: q.subcategory,
            source: q.source,
          }));
        } catch (error) {
          if (error instanceof ExamGradingError) return res.status(400).json({ message: error.message });
          throw error;
        }
        const evidenceQuestionIds = learningAnswers.map(
          (answer: any) => String(answer?.questionId || answer?.id || ''),
        );
        if (
          evidenceQuestionIds.some((questionId: string) => !questionId) ||
          new Set(evidenceQuestionIds).size !== evidenceQuestionIds.length
        ) {
          return res.status(400).json({ message: "قائمة أدلة الإجابات تحتوي على أسئلة غير صالحة أو مكررة" });
        }

        const answeredEvidence = learningAnswers.filter((answer: any) => {
          const selected = answer?.selectedAnswer ?? answer?.selectedOptionIndex;
          return selected !== null && selected !== undefined && selected !== '' &&
            selected !== -1 && selected !== '-1';
        });
        const verifiedQuestions = await mapWithConcurrency(answeredEvidence, 8, async (answer: any) => {
          const questionId = String(answer.questionId || answer.id);
          if (!mongoose.Types.ObjectId.isValid(questionId)) return null;
          const question = await Question.findById(questionId)
            .select('_id questionId correctOptionIndex category subcategory difficulty options answerStatus')
            .lean();
          if (
            !question ||
            question.answerStatus !== 'approved' ||
            (question.category !== 'verbal' && question.category !== 'quantitative') ||
            !Array.isArray(question.options)
          ) {
            return null;
          }
          return { answer, question };
        });
        const trustedQuestions = verifiedQuestions.filter(
          (entry): entry is NonNullable<typeof entry> => entry !== null,
        );
        const examSourceKey = String(
          sourceKey || `qiyas-exam:${testType}:${idempotencyKey || crypto.randomUUID()}`,
        );
        const recordedEvidence = await mapWithConcurrency(trustedQuestions, 8, ({ answer, question }) => {
          const subjectId = question.category === 'verbal'
            ? 'subject.qudrat.verbal'
            : 'subject.qudrat.quantitative';
          return recordVerifiedLearningAttempt(sessionUserId, {
            questionId: String(question._id),
            sourceType: 'mongo_question',
            sourceKey: String(answer.sourceKey || examSourceKey),
            programId: 'program.qudrat',
            subjectId,
            selectedAnswer: answer.selectedAnswer ?? answer.selectedOptionIndex,
            responseTime: answer.responseTime ?? 0,
            idempotencyKey: idempotencyKey
              ? `${String(idempotencyKey)}:${String(question._id)}`
              : undefined,
            metadata: {
              flow: 'qiyas-computerized-exam',
              testType,
              examId: answer.examId ?? null,
              questionCategory: question.category,
              subcategory: question.subcategory,
              difficulty: question.difficulty,
            },
          }, {
            correctOptionIndex: question.correctOptionIndex,
            optionsCount: question.options.length,
          });
        });
        learningAttemptsRecorded = recordedEvidence.length;
        await mongoStorage.recordQuestionPracticeOutcomes(String(sessionUserId), practiceQuestionOutcomes);
      }
      if (Array.isArray(answers)) {
        const answerQuestionIds = answers.map((answer: any) => String(answer?.questionId || answer?.id || ''));
        if (
          answerQuestionIds.some((questionId: string) => !questionId) ||
          new Set(answerQuestionIds).size !== answerQuestionIds.length
        ) {
          return res.status(400).json({ message: "قائمة الإجابات تحتوي على أسئلة غير صالحة أو مكررة" });
        }
        const inferredSubjectId =
          String(testType).toLowerCase().includes('verbal') || String(testType).includes('لفظ')
            ? 'subject.qudrat.verbal'
            : String(testType).toLowerCase().includes('quant') || String(testType).includes('كم')
              ? 'subject.qudrat.quantitative'
              : undefined;
        const answeredAnswers = answers.filter((answer: any) => {
          const rawSelectedAnswer = answer?.selectedAnswer ?? answer?.selectedOptionIndex;
          return rawSelectedAnswer !== null && rawSelectedAnswer !== undefined &&
            rawSelectedAnswer !== '' && rawSelectedAnswer !== -1 && rawSelectedAnswer !== '-1';
        });
        const submissionSourceKey = String(
          sourceKey || `test-result:${idempotencyKey || crypto.randomUUID()}`,
        );
        const resolvedAttempts = await mapWithConcurrency(answeredAnswers, 8, (answer: any) => {
          const selectedAnswer = answer?.selectedAnswer ?? answer?.selectedOptionIndex;
          return recordVerifiedLearningAttempt(sessionUserId, {
            questionId: String(answer.questionId || answer.id),
            sourceType: answer.sourceType || 'mongo_question',
            sourceKey: String(answer.sourceKey || submissionSourceKey),
            programId: String(answer.programId || programId),
            subjectId: answer.subjectId || subjectId || inferredSubjectId,
            selectedAnswer,
            responseTime: answer.responseTime ?? answer.timeSpent ?? 0,
            sessionId: answer.sessionId || sessionId,
            idempotencyKey: idempotencyKey
              ? `${String(idempotencyKey)}:${String(answer.questionId || answer.id)}`
              : undefined,
            metadata: {
              flow: 'test-results',
              testType,
              ...(answer.metadata || {}),
            },
          });
        });
        learningAttemptsRecorded = resolvedAttempts.length;
        resolvedScore = resolvedAttempts.filter((result: any) => result.attempt?.isCorrect).length;
        const answeredCount = resolvedAttempts.filter((result: any) => result.attempt?.isAnswered).length;
        resolvedTotalQuestions = Number(totalQuestions) || answers.length;
        resolvedSkippedQuestions = Math.max(0, resolvedTotalQuestions - answeredCount);
        resolvedWrongAnswers = answeredCount - resolvedScore;
        resolvedQuestionIds = answerQuestionIds;
        if (!practiceQuestionOutcomes.length) {
          const canonicalQuestionIds = [...new Set(answers
            .filter((answer: any) =>
              (answer?.sourceType || "mongo_question") === "mongo_question" &&
              mongoose.Types.ObjectId.isValid(String(answer?.questionId || answer?.id || "")),
            )
            .map((answer: any) => String(answer.questionId || answer.id)))];
          if (canonicalQuestionIds.length) {
            const canonicalQuestions = await Question.find({
              _id: { $in: canonicalQuestionIds },
              answerStatus: "approved",
              category: { $in: ["verbal", "quantitative"] },
            }).select("_id").lean();
            const correctnessById = new Map<string, boolean>(
              resolvedAttempts.flatMap((result: any) => result?.attempt?.questionId
                ? [[String(result.attempt.questionId), Boolean(result.attempt.isCorrect)] as [string, boolean]]
                : []),
            );
            practiceQuestionOutcomes = canonicalQuestions.map((question: any) => ({
              questionId: String(question._id),
              isCorrect: correctnessById.get(String(question._id)) === true,
            }));
            await mongoStorage.recordQuestionPracticeOutcomes(String(sessionUserId), practiceQuestionOutcomes);
          }
        }
      }

      // نظام النقاط الموحد: +10 صح، -1 خطأ، -0.5 متروك (يمكن أن تكون سالبة)
      const correctAnswers = resolvedScore;
      const skipped = resolvedSkippedQuestions;
      const wrongAnswers = resolvedWrongAnswers;

      const correctPoints = correctAnswers * 10;
      const wrongPenalty = wrongAnswers * 1;
      const skippedPenalty = skipped * 0.5;

      // إزالة Math.max للسماح بالنقاط السالبة
      const totalPoints = correctPoints - wrongPenalty - skippedPenalty;

      const percentage = (resolvedScore / resolvedTotalQuestions) * 100;

      const useMongoStorage =
        mongoose.connection.readyState === 1 &&
        mongoose.Types.ObjectId.isValid(sessionUserId);
      let result: any;
      if (useMongoStorage) {
        result = await mongoStorage.createTestResult({
          userId: sessionUserId,
          program: 'qudrat',
          testType,
          testId: institutionalAssignment ? String(institutionalAssignment._id) : undefined,
          institutionTestAssignmentId: institutionalAssignment ? String(institutionalAssignment._id) : undefined,
          testName: institutionalAssignment
            ? `${institutionalName} · ${institutionalAssignment.title}`
            : ({
            'free-verbal': 'الاختبار اللفظي اليومي',
            'free-quantitative': 'الاختبار الكمي اليومي',
            'adaptive': 'الاختبار التكيفي',
            'qiyas': ({
              '1': 'اختبار قدراتك التأهيلي', '2': 'اختبار لفظي - 65 سؤال',
              '3': 'اختبار كمي - 55 سؤال', '4': 'اختبار قياس عام 2025',
              '5': 'اختبار قدراتك', '6': 'اختبار قياس تجريبي',
              '7': 'اختبار نظام نمر', '8': 'قسم نمر واحد', '9': 'اختبار مخصص',
              '10': 'محاكاة الورقي التدريبية',
            } as Record<string, string>)[String(sourceKey || '').split(':')[1]] || 'اختبار المحاكاة',
          } as Record<string, string>)[String(testType)],
          difficulty,
          score: resolvedScore,
          totalQuestions: resolvedTotalQuestions,
          correctAnswers,
          wrongAnswers,
          skippedQuestions: skipped,
          percentage,
          timeTaken: Number(timeTaken) || 0,
          pointsEarned: totalPoints,
          isOfficial: false,
        } as any);
      } else {
        const numericUserId = Number(sessionUserId);
        if (!Number.isFinite(numericUserId)) {
          return res.status(400).json({ message: "معرّف المستخدم غير صالح" });
        }
        result = await storage.createTestResult({
          userId: numericUserId,
          testType,
          difficulty,
          score: resolvedScore,
          totalQuestions: resolvedTotalQuestions,
          pointsEarned: totalPoints
        });
      }
      const serializedResult =
        typeof result?.toObject === 'function' ? result.toObject() : result;
      const parentNotification = await notifyLinkedParentsOfResult(sessionUserId, {
        ...serializedResult,
        testType,
        score: resolvedScore,
        totalQuestions: resolvedTotalQuestions,
        percentage,
      });

      // حفظ التقدم القديم للنتائج التي لم ترسل أدلة تصحيح موثوقة.
      if (!practiceQuestionOutcomes.length && resolvedQuestionIds?.length && sessionUserId) {
        try {
          await mongoStorage.markQuestionsAsSeen(String(sessionUserId), resolvedQuestionIds);
        } catch (error) {
          console.error("Could not update legacy question history:", error);
        }
      }

      // تحديث نقاط المستخدم
      if (!useMongoStorage) try {
        const users = JSON.parse(fs.readFileSync("attached_assets/user.json", "utf-8"));
        const userIndex = users.findIndex((u: any) => String(u.id) === sessionUserId);

        if (userIndex !== -1) {
          users[userIndex].points = (users[userIndex].points || 0) + totalPoints;

          // تحديث المستوى بناءً على النقاط
          const points = users[userIndex].points;
          if (points >= 10000) users[userIndex].level = 5;
          else if (points >= 6000) users[userIndex].level = 4;
          else if (points >= 3000) users[userIndex].level = 3;
          else if (points >= 1000) users[userIndex].level = 2;
          else users[userIndex].level = 1;

          fs.writeFileSync("attached_assets/user.json", JSON.stringify(users, null, 2));
        }
      } catch (error) {
        console.error("Error updating user points:", error);
      }

      // تحديث لوحة المتصدرين
      try {
        await storage.updateLeaderboardEntry(effectiveUserId, totalPoints);
      } catch (error) {
        console.error("Error updating leaderboard:", error);
      }

      // التحقق من الشارات
      try {
        const badges = await storage.checkAndAwardBadges(effectiveUserId, {
          percentage,
          score: resolvedScore,
          totalQuestions: resolvedTotalQuestions,
          testType,
          difficulty,
          timeTaken
        } as any);

        return res.status(201).json({
          ...serializedResult,
          pointsEarned: totalPoints,
          learningAttemptsRecorded,
          correctedQuestions,
          badges,
          parentNotification,
        });
      } catch (error) {
        console.error("Error checking badges:", error);
        return res.status(201).json({
          ...serializedResult,
          pointsEarned: totalPoints,
          learningAttemptsRecorded,
          correctedQuestions,
          parentNotification,
        });
      }
    } catch (error) {
      if (error instanceof LearningAttemptError) {
        console.warn('[LearningAttempt] test-results submission rejected', {
          code: error.code,
          userId: String((req as any).session?.userId || ''),
        });
        const status = error.code === 'UNKNOWN_QUESTION' ? 404
          : error.code === 'IDEMPOTENCY_CONFLICT' ? 409
            : error.code === 'INVALID_SESSION' ? 400
              : 400;
        return res.status(status).json({ message: error.message, code: error.code });
      }
      console.error("Error saving test result:", error);
      return res.status(500).json({ message: "Error saving test result" });
    }
  });

  // Get test results for a user
  app.get("/api/test-results/user", requireAuth, async (req: Request, res: Response) => {
    try {
      const userId = String((req as any).session?.userId || '');
      if (mongoose.Types.ObjectId.isValid(userId)) {
        // limit(0) returns all this student's results, not just the first page.
        const { results } = await mongoStorage.getUserTestResults(userId, 1, 0);
        return res.json(results.map((result: any) =>
          typeof result.toObject === 'function' ? result.toObject() : result._doc ?? result));
      }
      const numericId = Number(userId);
      if (!Number.isInteger(numericId) || numericId < 1) {
        return res.status(400).json({ message: 'معرّف الطالب غير صالح' });
      }
      return res.json(await storage.getTestResultsByUser(numericId));
    } catch (error) {
      console.error('Error fetching session-owned results:', error);
      return res.status(500).json({ message: 'تعذر تحميل نتائجك' });
    }
  });

  app.get("/api/test-results/user/:userId", async (req: Request, res: Response) => {
    try {
      const { userId } = req.params;
      const { testType } = req.query;

      if (testType) {
        const results = await storage.getTestResultsByUserAndType(
          parseInt(userId),
          testType as string
        );
        return res.json(results);
      } else {
        const results = await storage.getTestResultsByUser(parseInt(userId));
        return res.json(results);
      }
    } catch (error) {
      console.error("Error fetching test results:", error);
      return res.status(500).json({ message: "Error fetching test results" });
    }
  });

  // Get detailed points history for a user
  app.get("/api/points-history/:userId", async (req: Request, res: Response) => {
    try {
      const { userId } = req.params;
      const results = await storage.getTestResultsByUser(parseInt(userId));

      // حساب الإحصائيات
      const totalTests = results.length;
      const totalPoints = results.reduce((sum, r) => sum + r.pointsEarned, 0);
      const averagePoints = totalTests > 0 ? totalPoints / totalTests : 0;
      const highestPoints = Math.max(...results.map(r => r.pointsEarned), 0);
      const lowestPoints = Math.min(...results.map(r => r.pointsEarned), 0);

      // تجميع النقاط حسب نوع الاختبار
      const pointsByType: { [key: string]: { total: number; count: number; tests: any[] } } = {};
      results.forEach(result => {
        if (!pointsByType[result.testType]) {
          pointsByType[result.testType] = { total: 0, count: 0, tests: [] };
        }
        pointsByType[result.testType].total += result.pointsEarned;
        pointsByType[result.testType].count += 1;
        pointsByType[result.testType].tests.push({
          id: result.id,
          points: result.pointsEarned,
          score: result.score,
          totalQuestions: result.totalQuestions,
          percentage: (result.score / result.totalQuestions) * 100,
          completedAt: result.completedAt,
          difficulty: result.difficulty
        });
      });

      // ترتيب الاختبارات حسب التاريخ (الأحدث أولاً)
      Object.keys(pointsByType).forEach(type => {
        pointsByType[type].tests.sort((a, b) =>
          new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime()
        );
      });

      // الاختبارات الأخيرة (آخر 10)
      const recentTests = results
        .sort((a, b) => new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime())
        .slice(0, 10)
        .map(r => ({
          id: r.id,
          testType: r.testType,
          difficulty: r.difficulty,
          points: r.pointsEarned,
          score: r.score,
          totalQuestions: r.totalQuestions,
          percentage: (r.score / r.totalQuestions) * 100,
          completedAt: r.completedAt
        }));

      // اختبارات بنقاط موجبة فقط
      const positivePointsTests = results
        .filter(r => r.pointsEarned > 0)
        .sort((a, b) => b.pointsEarned - a.pointsEarned);

      return res.json({
        statistics: {
          totalTests,
          totalPoints,
          averagePoints: Math.round(averagePoints * 10) / 10,
          highestPoints,
          lowestPoints,
          positiveTestsCount: positivePointsTests.length,
          negativeTestsCount: results.filter(r => r.pointsEarned < 0).length,
          zeroPointsTestsCount: results.filter(r => r.pointsEarned === 0).length
        },
        pointsByType,
        recentTests,
        topPerformances: positivePointsTests.slice(0, 5).map(r => ({
          id: r.id,
          testType: r.testType,
          difficulty: r.difficulty,
          points: r.pointsEarned,
          score: r.score,
          totalQuestions: r.totalQuestions,
          percentage: (r.score / r.totalQuestions) * 100,
          completedAt: r.completedAt
        }))
      });
    } catch (error) {
      console.error("Error fetching points history:", error);
      return res.status(500).json({ message: "Error fetching points history" });
    }
  });

  // Mark questions as seen (called from free tests / any test without full submission)
  app.post("/api/test-results/mark-seen", requireAuth, async (req: Request, res: Response) => {
    try {
      const sessionUserId = String((req as any).session?.userId || "");
      const { questionIds, answers: submittedAnswers } = req.body;
      if (Array.isArray(submittedAnswers) && submittedAnswers.length) {
        const validIds = submittedAnswers
          .map((answer: any) => String(answer?.questionId || ""))
          .filter((id: string) => mongoose.Types.ObjectId.isValid(id));
        if (validIds.length !== submittedAnswers.length || new Set(validIds).size !== validIds.length) {
          return res.status(400).json({ success: false, message: "تعذر التحقق من أسئلة الاختبار." });
        }
        const questions = await Question.find({
          _id: { $in: validIds },
          answerStatus: "approved",
          category: { $in: ["verbal", "quantitative"] },
        }).select("_id category subcategory options").lean();
        if (questions.length !== validIds.length) {
          return res.status(400).json({ success: false, message: "بعض أسئلة الاختبار لم تعد متاحة." });
        }
        const selectedById = new Map<string, any>(
          submittedAnswers.map((answer: any) => [String(answer.questionId), answer.selectedOptionIndex]),
        );
        const canonical = await Question.find({ _id: { $in: validIds } })
          .select("_id correctOptionIndex")
          .lean();
        const questionById = new Map<string, any>(
          questions.map((question: any) => [String(question._id), question]),
        );
        const correctById = new Map<string, any>(
          canonical.map((question: any) => [String(question._id), question]),
        );
        const outcomes = canonical.map((question: any) => {
          const selected = selectedById.get(String(question._id));
          return {
            questionId: String(question._id),
            isCorrect: selected !== null && selected !== undefined &&
              selected !== "" && selected !== -1 && selected !== "-1" &&
              Number(selected) === Number(question.correctOptionIndex),
          };
        });
        await mongoStorage.recordQuestionPracticeOutcomes(sessionUserId, outcomes);
        const submittedDateKey = getKsaDateStr();
        await mapWithConcurrency(submittedAnswers, 8, (answer: any) => {
          const questionId = String(answer.questionId);
          const question = questionById.get(questionId);
          const answerKey = correctById.get(questionId);
          return recordVerifiedLearningAttempt(sessionUserId, {
            questionId,
            sourceType: 'mongo_question',
            sourceKey: `free-test:${submittedDateKey}`,
            programId: 'program.qudrat',
            subjectId: question?.category === 'verbal'
              ? 'subject.qudrat.verbal'
              : question?.category === 'quantitative'
                ? 'subject.qudrat.quantitative'
                : undefined,
            selectedAnswer: answer.selectedOptionIndex ?? null,
            idempotencyKey: `free-test:${submittedDateKey}:${questionId}`,
            metadata: {
              flow: 'free-test-submission',
              subcategory: question?.subcategory,
            },
          }, answerKey ? {
            correctOptionIndex: Number(answerKey.correctOptionIndex),
            optionsCount: Number((question as any)?.options?.length || 0),
          } : undefined);
        });
        return res.json({ success: true, tracked: outcomes.length });
      }
      if (questionIds?.length && sessionUserId) {
        await mongoStorage.markQuestionsAsSeen(String(sessionUserId), questionIds.map(String));
      }
      return res.json({ success: true });
    } catch (error) {
      console.error("Could not record student question outcomes:", error);
      return res.status(503).json({ success: false, message: "تعذر حفظ تقدم الأسئلة." });
    }
  });

  // Advanced Test Results API for specialized tests
  app.post("/api/test-results/advanced", requireAuth, async (req: Request, res: Response) => {
    try {
      const userId: any = String((req.session as any)?.userId || '');
      const {
        testId,
        testName,
        testCategory,
        subcategory,
        totalQuestions,
        correctAnswers,
        wrongAnswers,
        skippedQuestions,
        percentage,
        timeTaken,
        timeLimit,
        difficulty,
        pointsEarned,
        streakBonus,
        performanceLevel,
        weakAreas,
        strongAreas,
        questionDetails,
        improvements,
        sessionId
      } = req.body;

      if (!userId || !testId || !testName || !testCategory || !subcategory) {
        return res.status(400).json({
          message: "Missing required fields for advanced test result"
        });
      }

      // نظام النقاط الموحد: +10 صح، -1 خطأ، -0.5 متروك
      const correctPoints = (correctAnswers || 0) * 10;
      const wrongPenalty = (wrongAnswers || 0) * 1;
      const skippedPenalty = (skippedQuestions || 0) * 0.5;
      const calculatedPoints = Math.max(0, correctPoints - wrongPenalty - skippedPenalty);

      const advancedResult = {
        userId,
        testId,
        testName,
        testCategory,
        subcategory,
        totalQuestions: totalQuestions || 0,
        correctAnswers: correctAnswers || 0,
        wrongAnswers: wrongAnswers || 0,
        skippedQuestions: skippedQuestions || 0,
        percentage: percentage || 0,
        timeTaken: timeTaken || 0,
        timeLimit: timeLimit || 0,
        difficulty: difficulty || 'متوسط',
        pointsEarned: calculatedPoints, // استخدام النظام الموحد
        streakBonus: streakBonus || 0,
        performanceLevel: performanceLevel || 'مقبول',
        weakAreas: weakAreas || [],
        strongAreas: strongAreas || [],
        questionDetails: questionDetails || [],
        improvements: improvements || [],
        sessionId: sessionId || null,
        completedAt: new Date().toISOString()
      };

      // MongoDB is the durable source for modern accounts. The JSON branch is
      // retained only for legacy numeric accounts.
      try {
        const useMongoStorage =
          mongoose.connection.readyState === 1 &&
          mongoose.Types.ObjectId.isValid(userId);
        let persistedResult: any = advancedResult;
        if (useMongoStorage) {
          const { TestResult, User } = await import('./mongodb/models');
          const normalizedTestType =
            String(testCategory).toLowerCase().includes('verbal') ||
            String(testCategory).includes('لفظ')
              ? 'verbal'
              : String(testCategory).toLowerCase().includes('quant') ||
                  String(testCategory).includes('كم')
                ? 'quantitative'
                : 'custom';
          const normalizedDifficulty =
            difficulty === 'beginner' || difficulty === 'advanced' || difficulty === 'mixed'
              ? difficulty
              : 'intermediate';
          persistedResult = await TestResult.create({
            userId,
            program: 'qudrat',
            testId: String(testId),
            testName,
            testType: normalizedTestType,
            difficulty: normalizedDifficulty,
            subcategory,
            score: Number(correctAnswers || 0),
            totalQuestions: Number(totalQuestions || 0),
            correctAnswers: Number(correctAnswers || 0),
            wrongAnswers: Number(wrongAnswers || 0),
            skippedQuestions: Number(skippedQuestions || 0),
            percentage: Number(percentage || 0),
            timeTaken: Number(timeTaken || 0),
            timeLimit: Number(timeLimit || 0),
            pointsEarned: calculatedPoints,
            isOfficial: false,
            questionDetails: questionDetails || [],
            weakAreas: weakAreas || [],
            strongAreas: strongAreas || [],
            completedAt: new Date(),
          });
          await User.findByIdAndUpdate(userId, {
            $inc: { points: calculatedPoints, totalTestsTaken: 1 },
          });
        } else {
          const filePath = path.join(process.cwd(), 'artifacts/api-server/server/data/advanced_results.json');
          let existingResults: any[] = [];
          try {
            existingResults = JSON.parse(fs.readFileSync(filePath, 'utf8'));
          } catch {}
          existingResults.push({ id: Date.now(), ...advancedResult });
          fs.mkdirSync(path.dirname(filePath), { recursive: true });
          fs.writeFileSync(filePath, JSON.stringify(existingResults, null, 2));
        }

        // Update user achievements and stats
        await updateUserAchievements(userId, advancedResult);
        await updatePerformanceAnalytics(userId, advancedResult);

        // تحديث نقاط المستخدم والتصنيف
        if (!useMongoStorage) try {
          const users = JSON.parse(fs.readFileSync("attached_assets/user.json", "utf-8"));
          const userIndex = users.findIndex((u: any) => String(u.id) === userId);

          if (userIndex !== -1) {
            users[userIndex].points = (users[userIndex].points || 0) + calculatedPoints;
            fs.writeFileSync("attached_assets/user.json", JSON.stringify(users, null, 2));
          }
        } catch (error) {
          console.error("Error updating user points:", error);
        }

        // تحديث لوحة المتصدرين
        try {
          await storage.updateLeaderboardEntry(userId, calculatedPoints);
        } catch (error) {
          console.error("Error updating leaderboard:", error);
        }

        const parentNotification = await notifyLinkedParentsOfResult(userId, {
          testName,
          testType: testCategory,
          score: correctAnswers || 0,
          totalQuestions: totalQuestions || 0,
          percentage: percentage || 0,
        });

        res.status(201).json({
          success: true,
          message: "Advanced test result saved successfully",
          result: advancedResult,
          persistedResultId: String(persistedResult?._id || persistedResult?.id || ''),
          pointsEarned: calculatedPoints,
          parentNotification,
        });

      } catch (fileError) {
        console.error("Error saving to file:", fileError);
        res.status(500).json({ message: "Error saving advanced test result" });
      }

    } catch (error) {
      console.error("Error saving advanced test result:", error);
      res.status(500).json({ message: "Error saving advanced test result" });
    }
  });

  // Get advanced test results for a user
  app.get("/api/test-results/advanced/:userId", requireAuth, async (req: Request, res: Response) => {
    try {
      const userId = String(req.params.userId);
      const sessionUserId = String((req.session as any)?.userId || '');
      if (!sessionUserId || sessionUserId !== userId) {
        return res.status(403).json({ message: "لا يمكنك قراءة نتائج حساب آخر" });
      }

      if (mongoose.connection.readyState === 1 && mongoose.Types.ObjectId.isValid(userId)) {
        const { TestResult } = await import('./mongodb/models');
        const results = await TestResult.find({
          userId,
          testType: { $in: ['verbal', 'quantitative', 'custom'] },
        }).sort({ completedAt: -1 }).lean();
        return res.json(results);
      }

      const filePath = path.join(process.cwd(), 'artifacts/api-server/server/data/advanced_results.json');
      let existingResults = [];

      try {
        const data = fs.readFileSync(filePath, 'utf8');
        existingResults = JSON.parse(data);
      } catch (error) {
        existingResults = [];
      }

      const userResults = existingResults.filter((result: any) => String(result.userId) === userId);

      res.json(userResults);
    } catch (error) {
      console.error("Error fetching advanced test results:", error);
      res.status(500).json({ message: "Error fetching advanced test results" });
    }
  });

  // Get user achievements
  app.get("/api/achievements/:userId", async (req: Request, res: Response) => {
    try {
      const userId = parseInt(req.params.userId);

      const filePath = path.join(process.cwd(), 'artifacts/api-server/server/data/achievements.json');
      let achievements = [];

      try {
        const data = fs.readFileSync(filePath, 'utf8');
        achievements = JSON.parse(data);
      } catch (error) {
        achievements = [];
      }

      const userAchievements = achievements.filter((achievement: any) => achievement.userId === userId);

      res.json(userAchievements);
    } catch (error) {
      console.error("Error fetching user achievements:", error);
      res.status(500).json({ message: "Error fetching user achievements" });
    }
  });

  // Get performance analytics
  app.get("/api/analytics/:userId", async (req: Request, res: Response) => {
    try {
      const userId = parseInt(req.params.userId);
      const { category, days } = req.query;

      const filePath = path.join(process.cwd(), 'artifacts/api-server/server/data/analytics.json');
      let analytics = [];

      try {
        const data = fs.readFileSync(filePath, 'utf8');
        analytics = JSON.parse(data);
      } catch (error) {
        analytics = [];
      }

      let userAnalytics = analytics.filter((item: any) => item.userId === userId);

      if (category) {
        userAnalytics = userAnalytics.filter((item: any) => item.category === category);
      }

      if (days) {
        const daysAgo = new Date();
        daysAgo.setDate(daysAgo.getDate() - parseInt(days as string));
        userAnalytics = userAnalytics.filter((item: any) =>
          new Date(item.date) >= daysAgo
        );
      }

      res.json(userAnalytics);
    } catch (error) {
      console.error("Error fetching performance analytics:", error);
      res.status(500).json({ message: "Error fetching performance analytics" });
    }
  });

  // Helper function to update user achievements
  async function updateUserAchievements(userId: number, testResult: any) {
    try {
      const filePath = path.join(process.cwd(), 'artifacts/api-server/server/data/achievements.json');
      let achievements = [];

      try {
        const data = fs.readFileSync(filePath, 'utf8');
        achievements = JSON.parse(data);
      } catch (error) {
        achievements = [];
      }

      const newAchievements = [];

      // Perfect score achievement
      if (testResult.percentage === 100) {
        newAchievements.push({
          id: Date.now(),
          userId,
          achievementType: 'perfect_score',
          achievementName: 'الكمالي',
          description: 'حصل على 100% في اختبار متقدم',
          iconName: 'Star',
          color: '#4f46e5',
          pointsAwarded: 50,
          earnedAt: new Date().toISOString(),
          category: testResult.testCategory,
          level: 1
        });
      }

      // Speed achievement
      if (testResult.timeTaken < (testResult.timeLimit * 0.7)) {
        newAchievements.push({
          id: Date.now() + 1,
          userId,
          achievementType: 'speed',
          achievementName: 'سرعة البرق',
          description: 'أكمل الاختبار في وقت قياسي',
          iconName: 'Zap',
          color: '#f59e0b',
          pointsAwarded: 30,
          earnedAt: new Date().toISOString(),
          category: testResult.testCategory,
          level: 1
        });
      }

      if (newAchievements.length > 0) {
        achievements.push(...newAchievements);

        // Ensure directory exists
        const dirPath = path.dirname(filePath);
        if (!fs.existsSync(dirPath)) {
          fs.mkdirSync(dirPath, { recursive: true });
        }

        fs.writeFileSync(filePath, JSON.stringify(achievements, null, 2));
      }
    } catch (error) {
      console.error("Error updating achievements:", error);
    }
  }

  // Helper function to update performance analytics
  async function updatePerformanceAnalytics(userId: number, testResult: any) {
    try {
      const filePath = path.join(process.cwd(), 'artifacts/api-server/server/data/analytics.json');
      let analytics = [];

      try {
        const data = fs.readFileSync(filePath, 'utf8');
        analytics = JSON.parse(data);
      } catch (error) {
        analytics = [];
      }

      const today = new Date().toISOString().split('T')[0];

      // Find or create today's analytics entry
      let todayAnalytics = analytics.find((item: any) =>
        item.userId === userId &&
        item.date.startsWith(today) &&
        item.category === testResult.testCategory
      );

      if (!todayAnalytics) {
        todayAnalytics = {
          id: Date.now(),
          userId,
          date: new Date().toISOString(),
          category: testResult.testCategory,
          subcategory: testResult.subcategory,
          averageScore: testResult.percentage,
          testsCompleted: 1,
          timeSpent: Math.round(testResult.timeTaken / 60), // convert to minutes
          improvementRate: 0,
          consistencyScore: 100,
          challengesCompleted: 1,
          streakCount: 1,
          weeklyGoalProgress: 1
        };
        analytics.push(todayAnalytics);
      } else {
        // Update existing analytics
        const newAverage = Math.round(
          (todayAnalytics.averageScore * todayAnalytics.testsCompleted + testResult.percentage) /
          (todayAnalytics.testsCompleted + 1)
        );

        todayAnalytics.averageScore = newAverage;
        todayAnalytics.testsCompleted += 1;
        todayAnalytics.timeSpent += Math.round(testResult.timeTaken / 60);
        todayAnalytics.challengesCompleted += 1;
        todayAnalytics.weeklyGoalProgress += 1;
      }

      // Ensure directory exists
      const dirPath = path.dirname(filePath);
      if (!fs.existsSync(dirPath)) {
        fs.mkdirSync(dirPath, { recursive: true });
      }

      fs.writeFileSync(filePath, JSON.stringify(analytics, null, 2));
    } catch (error) {
      console.error("Error updating analytics:", error);
    }
  }

  // تسجيل الدخول للمستخدمين
  app.post("/api/auth/login", async (req: Request, res: Response) => {
    try {
      const { email, identifier, password } = req.body;
      const loginId = (identifier || email || '').trim();

      if (!loginId || !password) {
        return res.status(400).json({ message: "يرجى إدخال بيانات تسجيل الدخول وكلمة المرور" });
      }

      const normalizedId = loginId.toLowerCase();
      const phoneVariants = authPhoneLookupVariants(loginId);

      // أولاً: تحقق من الأدمن (بالبريد أو اسم المستخدم أو رقم الجوال)
      if (mongoose.connection.readyState === 1) {
        try {
          const { Admin } = await import('./mongodb/models');
          let normalizedPhoneId: string | null = null;
          try {
            normalizedPhoneId = normalizeSaudiPhone(loginId);
          } catch {}
          const adminDoc = await Admin.findOne({
            $or: [
              { email: normalizedId },
              { username: normalizedId },
              { username: loginId },
               ...(normalizedPhoneId ? [{ phone: { $in: phoneVariants.length ? phoneVariants : [normalizedPhoneId] } }] : []),
            ]
          });
          if (adminDoc) {
            const adminPasswordValid = await bcrypt.compare(password, adminDoc.password);
            if (!adminPasswordValid) {
              return res.status(401).json({ message: "بيانات تسجيل الدخول غير صحيحة" });
            }
            if (!adminDoc.isActive) {
              return res.status(403).json({ message: "هذا الحساب معطل" });
            }
            (req.session as any).isAdmin = true;
            (req.session as any).adminId = String(adminDoc._id);
            const adminIdentity = {
              adminId: String(adminDoc._id),
              username: adminDoc.username,
              fullName: adminDoc.fullName,
              role: adminDoc.role,
              permissions: adminDoc.permissions || ['all'],
            };
            (req.session as any).admin = adminIdentity;
            (req.session as any).adminRole = adminIdentity.role;
            (req.session as any).adminUsername = adminIdentity.username;
            (req.session as any).adminPermissions = adminIdentity.permissions;
            return new Promise<void>((resolve) => {
              req.session.save((err) => {
                if (err) {
                  res.status(500).json({ message: 'خطأ في حفظ الجلسة' });
                } else {
                  res.json({
                    isAdmin: true,
                    admin: { username: adminDoc.username, fullName: adminDoc.fullName, role: adminDoc.role },
                    adminAccessToken: createAdminAccessToken(adminIdentity),
                  });
                }
                resolve();
              });
            });
          }
        } catch (_) {}
      }

      // قراءة ملف المستخدمين
      let users = [];
      const legacyUsersPath = "attached_assets/user.json";
      if (fs.existsSync(legacyUsersPath)) {
        try {
          const usersData = fs.readFileSync(legacyUsersPath, "utf-8");
          users = JSON.parse(usersData);
        } catch (error) {
          console.error("Error reading users file:", error);
        }
      }
      if (process.env.NODE_ENV !== 'production') {
        const existingIds = new Set(users.map((candidate: any) => String(candidate?.id)));
        users.push(...developmentDemoUsers().filter((candidate) => candidate.role !== "admin" && !existingIds.has(candidate.id)));
      }

      // البحث عن المستخدم بالبريد أو اسم المستخدم أو رقم الجوال
      const user = users.find((u: any) => {
        if (!u) return false;
        if (u.role === "admin" && (u.isDemo || u.id === "demo-admin" || u.username === "admin-demo")) return false;
        const emailMatch = u.email && u.email.trim().toLowerCase() === normalizedId;
        const usernameMatch = u.username && u.username.trim().toLowerCase() === normalizedId;
        const nameMatch = u.name && u.name.trim().toLowerCase() === normalizedId;
        const phoneMatch = [u.phone, u.whatsappPhone].some(value => value && (
          String(value).replace(/\s/g, "") === loginId.replace(/\s/g, "") ||
          authPhoneLookupVariants(String(value)).some(phone => phoneVariants.includes(phone))
        ));
        return emailMatch || usernameMatch || nameMatch || phoneMatch;
      });

      if (!user && mongoose.connection.readyState === 1) {
        // Fallback: check MongoDB for users registered via Telegram or other paths
        try {
          const { User: MongoUser } = await import('./mongodb/models');
          const mongoUser = await MongoUser.findOne({
            $or: [
              { email: normalizedId },
              { username: normalizedId },
              { username: loginId },
              { phone: loginId },
               ...(phoneVariants.length ? [
                 { phone: { $in: phoneVariants } }, { whatsappPhone: { $in: phoneVariants } },
               ] : []),
            ]
          });
          if (mongoUser) {
            if (!hasUsableUserPassword(mongoUser.password)) {
              return res.status(409).json({
                code: 'PASSWORD_NOT_SET',
                message: 'هذا الحساب لا يملك كلمة مرور بعد. سجّل الدخول برقم الجوال ثم عيّن كلمة مرور جديدة.',
              });
            }

            const isValid = mongoUser.password && mongoUser.password.startsWith('$2')
              ? await bcrypt.compare(password, mongoUser.password)
              : mongoUser.password === password;

            if (!isValid) {
              return res.status(401).json({ message: "البريد الإلكتروني أو كلمة المرور غير صحيحة" });
            }

            const mongoNormalized = {
              id: String(mongoUser._id),
              name: mongoUser.fullName || mongoUser.username,
              fullName: mongoUser.fullName || mongoUser.username,
              username: mongoUser.username,
              email: mongoUser.email || normalizedId,
              phone: mongoUser.phone,
              role: mongoUser.role || 'student',
              points: mongoUser.points || 0,
              level: mongoUser.level || 1,
              subscription: mongoUser.subscription || { type: 'free', status: 'active' },
              avatar: mongoUser.avatar,
              city: mongoUser.city,
            };

            const deviceAccess = registerDevice(mongoUser.devices, req, req.body?.deviceId);
            if (!deviceAccess.allowed) {
              return sendDeviceLimitResponse(req, res, mongoUser, deviceAccess.devices);
            }
            mongoUser.devices = deviceAccess.devices as any;
            await mongoUser.save();

            // ── 2FA check ──
            if (mongoUser.twoFactorEnabled && (mongoUser.twoFactorMethods || []).length > 0) {
              (req.session as any).pending2FA = { userId: String(mongoUser._id) };
              return new Promise<void>((resolve) => {
                req.session.save((err) => {
                  if (err) { res.status(500).json({ message: "خطأ في حفظ الجلسة" }); }
                  else { res.json({ require2FA: true, methods: mongoUser.twoFactorMethods }); }
                  resolve();
                });
              });
            }

            (req.session as any).userId = mongoNormalized.id;
            (req.session as any).userEmail = mongoNormalized.email;
            (req.session as any).userRole = mongoNormalized.role;

            return new Promise<void>((resolve) => {
              req.session.save((err) => {
                if (err) {
                  res.status(500).json({ message: "خطأ في حفظ الجلسة" });
                } else {
                  res.json(mongoNormalized);
                }
                resolve();
              });
            });
          }
        } catch (mongoFallbackErr) {
          console.error('MongoDB login fallback error:', mongoFallbackErr);
        }
        return res.status(401).json({ message: "بيانات تسجيل الدخول غير صحيحة. تحقق من البريد أو اسم المستخدم أو رقم الجوال" });
      }

      if (!user) {
        return res.status(401).json({ message: "بيانات تسجيل الدخول غير صحيحة. تحقق من البريد أو اسم المستخدم أو رقم الجوال" });
      }

      if (!hasUsableUserPassword(user.password)) {
        return res.status(409).json({
          code: 'PASSWORD_NOT_SET',
          message: 'هذا الحساب لا يملك كلمة مرور بعد. سجّل الدخول برقم الجوال ثم عيّن كلمة مرور جديدة.',
        });
      }

      // التحقق من كلمة المرور (دعم bcrypt للمستخدمين الجدد والنص العادي للقدامى)
      let isPasswordValid = false;

      // التحقق مما إذا كانت كلمة المرور مشفرة (bcrypt hashes تبدأ بـ $2)
      if (user.password && user.password.startsWith('$2')) {
        // كلمة مرور مشفرة - استخدام bcrypt للمقارنة
        isPasswordValid = await bcrypt.compare(password, user.password);
      } else {
        // كلمة مرور نص عادي (للمستخدمين القدامى)
        isPasswordValid = user.password === password;
      }

      if (!isPasswordValid) {
        return res.status(401).json({ message: "البريد الإلكتروني أو كلمة المرور غير صحيحة" });
      }

      // Demo administrators are limited to local, non-production previews.
      // They use the same login form as everyone else, but receive an admin session.
      if (user.role === 'admin' && user.isDemo) {
        if (process.env.NODE_ENV === 'production') {
          return res.status(403).json({ message: "حساب الإدارة التجريبي غير متاح في بيئة الإنتاج" });
        }

        const adminIdentity = {
          adminId: String(user.id),
          username: user.username,
          fullName: user.fullName || user.name,
          role: 'demo_admin',
          permissions: ['demo'],
          isDemo: true,
        };
        (req.session as any).admin = adminIdentity;
        (req.session as any).isAdmin = true;
        (req.session as any).adminId = String(user.id);

        return req.session.save((err) => {
          if (err) {
            console.error('Demo admin session save error:', err);
            return res.status(500).json({ message: "خطأ في حفظ جلسة الإدارة" });
          }
          return res.json({
            isAdmin: true,
            admin: { username: user.username, fullName: user.fullName || user.name, role: 'demo_admin', isDemo: true },
            adminAccessToken: createAdminAccessToken(adminIdentity),
          });
        });
      }

      const deviceAccess = registerDevice(user.devices, req, req.body?.deviceId);
      if (!deviceAccess.allowed) {
        return sendDeviceLimitResponse(req, res, user, deviceAccess.devices);
      }
      user.devices = deviceAccess.devices;

      // التحقق من حالة الاشتراك
      const today = new Date();
      let shouldUpdateUser = !user.isDemo;

      if (user.subscription) {
        // التحقق من انتهاء الاشتراك لجميع الباقات المدفوعة
        if (user.subscription.type !== 'free' && user.subscription.endDate) {
          const endDate = new Date(user.subscription.endDate);

          if (endDate < today) {
            // تحويل الاشتراك المنتهي إلى مجاني مع الاحتفاظ بمعلومات الاشتراك السابق
            user.previousSubscription = { ...user.subscription };
            user.subscription.type = "free";
            user.subscription.status = "expired";
            user.subscription.startDate = today.toISOString().split('T')[0];
            user.subscription.endDate = new Date(today.getTime() + 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]; // Free for 1 year
            shouldUpdateUser = true;
          }
        }
      } else {
        // إضافة اشتراك مجاني إذا لم يكن موجوداً
        user.subscription = {
          type: "free",
          status: "active",
          startDate: today.toISOString().split('T')[0],
          endDate: new Date(today.getTime() + 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
        };
        shouldUpdateUser = true;
      }

      // تحديث ملف المستخدمين إذا لزم الأمر
      if (shouldUpdateUser) {
        const updatedUsers = users.map((u: any) =>
          u.email === email ? user : u
        );

        try {
          fs.writeFileSync("attached_assets/user.json", JSON.stringify(updatedUsers, null, 2));
        } catch (error) {
          console.error("Error updating users file:", error);
        }
      }

      // إضافة المستخدم للتصنيف إذا لم يكن موجوداً (للمستخدمين القدامى)
      try {
        const userRank = await storage.getUserRank(user.id);
        if (!userRank) {
          // استخدام نقاط المستخدم الحقيقية من user.points بدلاً من 0
          const userPoints = user.points ?? 0;
          await storage.updateLeaderboardEntry(user.id, userPoints, user.name || user.username);
          console.log(`تمت إضافة المستخدم ${user.name || user.username} للتصنيف بـ ${userPoints} نقطة`);
        }
      } catch (error) {
        console.error("Error adding user to leaderboard on login:", error);
      }

      // Set user session with role information
      (req.session as any).userId = user.id;
      (req.session as any).userEmail = user.email;
      (req.session as any).userRole = user.role || 'student'; // الافتراضي للمستخدمين القدامى

      // Save session and wait for it to complete
      req.session.save((err) => {
        if (err) {
          console.error('Session save error:', err);
          return res.status(500).json({ message: "خطأ في حفظ الجلسة" });
        }

        console.log('User session saved:', user.id, user.email, user.role || 'student');

        // إرجاع بيانات المستخدم مع الدور (الافتراضي طالب للقدامى)
        const responseUser = {
          ...user,
          role: user.role || 'student'
        };
        // إزالة كلمة المرور من الاستجابة
        delete responseUser.password;
        return res.json(responseUser);
      });
    } catch (error) {
      console.error("Error during login:", error);
      return res.status(500).json({ message: "خطأ أثناء تسجيل الدخول" });
    }
  });

// Account recovery endpoint
app.post("/api/recover-account", async (req: Request, res: Response) => {
  try {
    const { email } = req.body;

    // Find user with this email
    const users = JSON.parse(fs.readFileSync("attached_assets/user.json", "utf-8"));
    const user = users.find((u: any) => u.email === email);

    // Log the request
    console.log(`Account info request for email: ${email}`);

    res.status(200).json({
      message: "إذا كان هذا البريد الإلكتروني مسجلاً، يرجى التواصل مع فريق الدعم لاسترداد حسابك"
    });
  } catch (error) {
    console.error("Error in account recovery:", error);
    res.status(500).json({ message: "حدث خطأ في عملية الاسترداد" });
  }
});

// MongoDB-backed OTP store helpers (replaces in-memory Map)
async function saveSignupOTP(email: string, otp: string, fullName: string, phone?: string) {
  const { PendingOTP } = await import('./mongodb/models');
  await PendingOTP.findOneAndUpdate(
    { email: email.trim().toLowerCase() },
    { email: email.trim().toLowerCase(), otp, fullName, phone, expiry: new Date(Date.now() + 10 * 60 * 1000) },
    { upsert: true, new: true }
  );
}
async function getSignupOTP(email: string) {
  const { PendingOTP } = await import('./mongodb/models');
  return PendingOTP.findOne({ email: email.trim().toLowerCase() }).lean();
}
async function deleteSignupOTP(email: string) {
  const { PendingOTP } = await import('./mongodb/models');
  await PendingOTP.deleteOne({ email: email.trim().toLowerCase() });
}
const telegramLoginSessions = new Map<string, { telegramId: string; telegramUsername: string; firstName: string; lastName: string; fullName: string; chatId: number; createdAt: Date }>();

// In-memory store for phone OTPs (sent via Telegram bot)
const phoneOtpStore = new Map<string, { otp: string; expiry: Date; chatId?: number }>();

function generateFourDigitOtp() {
  return crypto.randomInt(1000, 10_000).toString();
}

function hasUsableUserPassword(password: unknown) {
  const value = String(password || '').trim();
  return Boolean(value) && value !== 'external-auth';
}

function phoneStorageCandidates(phone: string) {
  return authPhoneStorageCandidates(phone);
}

function isDoctorPortalPhone(phone: string) {
  const allowedPhone = process.env.DOCTOR_PORTAL_ALLOWED_PHONE;
  if (!allowedPhone) return false;
  try {
    return normalizeSaudiPhone(phone) === normalizeSaudiPhone(allowedPhone);
  } catch {
    return false;
  }
}

function developmentDemoUsers() {
  if (process.env.NODE_ENV === 'production') return [];
  return [
    {
      id: 'development-student-demo',
      name: 'طالب تجريبي',
      fullName: 'طالب تجريبي',
      username: 'student-demo',
      email: 'student-demo@qodratak.local',
      password: 'StudentDemo@2026',
      role: 'student',
      points: 0,
      level: 1,
      subscription: { type: 'free', status: 'active' },
      devices: [],
      isDemo: true,
    },
    {
      id: 'development-institution-demo',
      name: 'مؤسسة تجريبية',
      fullName: 'مؤسسة تجريبية',
      username: 'institution-demo',
      email: 'institution-demo@qodratak.local',
      password: 'InstitutionDemo@2026',
      role: 'institution_admin',
      points: 0,
      level: 1,
      subscription: { type: 'free', status: 'active' },
      devices: [],
      isDemo: true,
    },
    {
      id: 'development-teacher-demo',
      name: 'معلم تجريبي',
      fullName: 'معلم تجريبي',
      username: 'teacher-demo',
      email: 'teacher-demo@qodratak.local',
      password: 'TeacherDemo@2026',
      role: 'teacher',
      points: 0,
      level: 1,
      subscription: { type: 'teacher', status: 'active' },
      devices: [],
      isDemo: true,
    },
    {
      id: 'development-admin-demo',
      name: 'مدير تجريبي',
      fullName: 'مدير تجريبي',
      username: 'admin-demo',
      email: 'admin-demo@qodratak.local',
      password: 'AdminDemo@2026',
      role: 'admin',
      devices: [],
      isDemo: true,
    },
  ];
}

  app.post('/api/auth/phone-otp/request', async (req: Request, res: Response) => {
    try {
      const purpose = req.body?.purpose;
      if (purpose !== 'login' && purpose !== 'signup') {
        return res.status(400).json({ error: 'نوع طلب رمز التحقق غير صالح' });
      }
      const phone = normalizeSaudiPhone(req.body?.phone);
      let users: any[] = [];
      try { users = JSON.parse(fs.readFileSync('attached_assets/user.json', 'utf-8')); } catch {}

      const phoneExistsLocally = users.some((user: any) => {
        try { return normalizeSaudiPhone(user.phone || user.whatsapp) === phone; } catch { return false; }
      });
      let phoneExistsInMongo = false;
      let phoneExistsForAdmin = false;
      if (mongoose.connection.readyState === 1) {
        const { User: MongoUser, Admin } = await import('./mongodb/models');
        const phoneCandidates = phoneStorageCandidates(phone);
        phoneExistsInMongo = Boolean(await MongoUser.exists({
          $or: [
            { phone: { $in: phoneCandidates } },
            { whatsappPhone: { $in: phoneCandidates } },
          ],
        }));
        phoneExistsForAdmin = Boolean(await Admin.exists({ phone: { $in: phoneCandidates }, isActive: true }));
      }

      if (purpose === 'signup' && (phoneExistsLocally || phoneExistsInMongo)) {
        return res.status(409).json({ error: 'رقم الجوال مستخدم مسبقاً' });
      }
      const firstTimeDoctorLogin =
        purpose === 'login' &&
        isDoctorPortalPhone(phone) &&
        !phoneExistsLocally &&
        !phoneExistsInMongo &&
        !phoneExistsForAdmin;
      if (purpose === 'login' && !phoneExistsLocally && !phoneExistsInMongo && !phoneExistsForAdmin && !firstTimeDoctorLogin) {
        return res.status(404).json({ error: 'لا يوجد حساب مرتبط بهذا الرقم' });
      }
      if (firstTimeDoctorLogin && mongoose.connection.readyState !== 1) {
        return res.status(503).json({ error: 'تعذر تجهيز الحساب الخاص الآن. حاول مرة أخرى لاحقًا.' });
      }

      const result = await requestPhoneOtp(phone, purpose);
      if (!result.sent) {
        return res.status(429).json({
          error: `يمكن إعادة إرسال الرمز بعد ${result.retryAfter} ثانية`,
          retryAfter: result.retryAfter,
        });
      }
      return res.json({
        success: true,
        retryAfter: result.retryAfter,
        message: 'تم إرسال رمز التحقق عبر واتساب',
      });
    } catch (error: any) {
      if (error?.message === 'WHATSAPP_NOT_CONNECTED') {
        return res.status(503).json({ error: 'خدمة واتساب غير مرتبطة بعد. تواصل مع إدارة المنصة.' });
      }
      if (error?.message === 'INVALID_PHONE') {
        return res.status(400).json({ error: 'أدخل رقم الجوال مع رمز الدولة بشكل صحيح' });
      }
      console.error('WhatsApp OTP request error:', error);
      return res.status(500).json({ error: 'تعذر إرسال رمز التحقق حالياً' });
    }
  });

  app.post('/api/auth/phone-otp/verify', async (req: Request, res: Response) => {
    try {
      const purpose = req.body?.purpose;
      if (purpose !== 'login' && purpose !== 'signup') {
        return res.status(400).json({ error: 'نوع طلب رمز التحقق غير صالح' });
      }
      const verification = verifyPhoneOtp(
        req.body?.phone,
        req.body?.otp,
        purpose,
        { consume: purpose !== 'login' },
      );
      if (purpose === 'signup') {
        return res.json({
          success: true,
          phone: verification.phone,
          verificationToken: verification.verificationToken,
        });
      }

      let users: any[] = [];
      try { users = JSON.parse(fs.readFileSync('attached_assets/user.json', 'utf-8')); } catch {}
      const localUser = users.find((user: any) => {
        try { return normalizeSaudiPhone(user.phone || user.whatsapp) === verification.phone; } catch { return false; }
      });

      let loginUser: any = null;
      if (mongoose.connection.readyState === 1) {
        const { Admin } = await import('./mongodb/models');
        const adminDoc = await Admin.findOne({
          phone: { $in: phoneStorageCandidates(verification.phone) },
          isActive: true,
        });
        if (adminDoc) {
          const adminIdentity = {
            adminId: String(adminDoc._id),
            username: adminDoc.username,
            fullName: adminDoc.fullName,
            role: adminDoc.role,
            permissions: adminDoc.permissions || ['all'],
          };
          (req.session as any).isAdmin = true;
          (req.session as any).adminId = String(adminDoc._id);
          (req.session as any).admin = adminIdentity;
          try {
            await saveLoginSession(req, "phone-otp-admin");
          } catch {
            return res.status(500).json({ error: 'تعذر حفظ جلسة الدخول. حاول مرة أخرى.' });
          }
          consumePhoneOtp(verification.phone, 'login');
          return res.json({
            isAdmin: true,
            admin: {
              username: adminDoc.username,
              fullName: adminDoc.fullName,
              role: adminDoc.role,
            },
            adminAccessToken: createAdminAccessToken(adminIdentity),
          });
        }
      }
      if (mongoose.connection.readyState === 1) {
        const { User: MongoUser } = await import('./mongodb/models');
        const phoneCandidates = phoneStorageCandidates(verification.phone);
        const mongoUser = await MongoUser.findOne({
          $or: [
            { phone: { $in: phoneCandidates } },
            { whatsappPhone: { $in: phoneCandidates } },
          ],
        }) as any;
        let resolvedMongoUser = mongoUser;
        if (!resolvedMongoUser && !localUser && purpose === 'login' && isDoctorPortalPhone(verification.phone)) {
          const username = 'hana_private_portal';
          const trialStartDate = new Date();
          const trialEndDate = new Date(
            trialStartDate.getTime() + TRIAL_CONFIG.TRIAL_DURATION_DAYS * 24 * 60 * 60 * 1000,
          );
          resolvedMongoUser = await MongoUser.findOneAndUpdate(
            { username },
            {
              $setOnInsert: {
                username,
                password: 'external-auth',
                phone: verification.phone,
                whatsappPhone: verification.phone,
                fullName: 'هنا ياسر',
                role: 'student',
                isVerified: true,
                isActive: true,
                trialUsed: true,
                trialStartDate,
                trialEndDate,
                subscription: {
                  type: 'free_trial',
                  status: 'active',
                  startDate: trialStartDate.toISOString(),
                  endDate: trialEndDate.toISOString(),
                  trialDays: TRIAL_CONFIG.TRIAL_DURATION_DAYS,
                },
              },
            },
            { upsert: true, returnDocument: 'after', runValidators: true, setDefaultsOnInsert: true },
          ) as any;
          let provisionedPhone = '';
          try {
            provisionedPhone = normalizeSaudiPhone(
              resolvedMongoUser?.phone || resolvedMongoUser?.whatsappPhone,
            );
          } catch {
            // Reject a username collision without exposing or modifying that account.
          }
          if (
            provisionedPhone !== verification.phone ||
            resolvedMongoUser?.role !== 'student' ||
            resolvedMongoUser?.isActive === false
          ) {
            return res.status(409).json({ error: 'تعذر ربط الحساب الخاص بهذا الرقم. تواصل مع إدارة المنصة.' });
          }
        }
        if (resolvedMongoUser) {
          const deviceAccess = registerDevice(resolvedMongoUser.devices, req, req.body?.deviceId);
          if (!deviceAccess.allowed) {
            return sendDeviceLimitResponse(req, res, resolvedMongoUser, deviceAccess.devices);
          }
          resolvedMongoUser.devices = deviceAccess.devices as any;
          await resolvedMongoUser.save();
          loginUser = {
            password: resolvedMongoUser.password,
            id: String(resolvedMongoUser._id),
            name: resolvedMongoUser.fullName || resolvedMongoUser.username,
            fullName: resolvedMongoUser.fullName || resolvedMongoUser.username,
            username: resolvedMongoUser.username,
            email: resolvedMongoUser.email,
            phone: resolvedMongoUser.phone || resolvedMongoUser.whatsappPhone,
            role: resolvedMongoUser.role || 'student',
            points: resolvedMongoUser.points || 0,
            level: resolvedMongoUser.level || 1,
            subscription: resolvedMongoUser.subscription || { type: 'free', status: 'active' },
            devices: resolvedMongoUser.devices,
          };
        }
      }
      if (localUser && !loginUser) {
        const deviceAccess = registerDevice(localUser.devices, req, req.body?.deviceId);
        if (!deviceAccess.allowed) {
          return sendDeviceLimitResponse(req, res, localUser, deviceAccess.devices);
        }
        localUser.devices = deviceAccess.devices;
        fs.writeFileSync('attached_assets/user.json', JSON.stringify(users, null, 2));
        loginUser = {
          ...localUser,
          id: String(localUser.id),
          name: localUser.name || localUser.fullName || localUser.username,
          fullName: localUser.fullName || localUser.name || localUser.username,
          role: localUser.role || 'student',
        };
      }
      if (!loginUser) return res.status(404).json({ error: 'الحساب غير موجود' });

      if (!hasUsableUserPassword(loginUser.password)) {
        (req.session as any).pendingPasswordSetup = {
          userId: loginUser.id,
          email: loginUser.email || null,
          phone: verification.phone,
          expiresAt: Date.now() + 15 * 60 * 1000,
        };
        try {
          await saveLoginSession(req, "phone-otp-password-setup");
        } catch {
          return res.status(500).json({ error: 'تعذر حفظ جلسة إعداد كلمة المرور. حاول مرة أخرى.' });
        }
        consumePhoneOtp(verification.phone, 'login');
        return res.json({
          requiresPasswordSetup: true,
          passwordSetupRequired: true,
          name: loginUser.fullName || loginUser.name || loginUser.username,
          phone: verification.phone,
        });
      }

      (req.session as any).userId = loginUser.id;
      (req.session as any).userEmail = loginUser.email;
      (req.session as any).userRole = loginUser.role || 'student';
      try {
        await saveLoginSession(req, "phone-otp-user");
      } catch {
        return res.status(500).json({ error: 'تعذر حفظ جلسة الدخول. حاول مرة أخرى.' });
      }
      consumePhoneOtp(verification.phone, 'login');
      const { password: _password, ...safeUser } = loginUser;
      return res.json(safeUser);
    } catch (error: any) {
      const messages: Record<string, string> = {
        INVALID_PHONE: 'أدخل رقم جوال سعودي صحيحاً',
        OTP_EXPIRED: 'انتهت صلاحية الرمز. اطلب رمزاً جديداً.',
        OTP_INVALID: 'رمز التحقق غير صحيح',
        OTP_ATTEMPTS_EXCEEDED: 'تم تجاوز عدد المحاولات. اطلب رمزاً جديداً.',
      };
      const message = messages[error?.message];
      if (!message) {
        console.error('WhatsApp OTP login completion error:', error);
      }
      return res.status(message ? 400 : 500).json({
        error: message || 'تم التحقق من الرمز، لكن تعذر إكمال تسجيل الدخول. حاول مرة أخرى بنفس الرمز.',
      });
    }
  });

  app.post('/api/auth/complete-password-setup', async (req: Request, res: Response) => {
    try {
      const pending = (req.session as any).pendingPasswordSetup;
      const password = String(req.body?.password || '');
      const confirmPassword = String(req.body?.confirmPassword || password);

      if (!pending || Number(pending.expiresAt || 0) < Date.now()) {
        delete (req.session as any).pendingPasswordSetup;
        return res.status(401).json({ error: 'انتهت جلسة إعداد كلمة المرور. سجّل الدخول برقم الجوال من جديد.' });
      }
      if (!/^\d{8}$/.test(password)) {
        return res.status(400).json({ error: 'كلمة المرور الجديدة يجب أن تكون 8 أرقام بالضبط' });
      }
      if (password !== confirmPassword) {
        return res.status(400).json({ error: 'كلمتا المرور غير متطابقتين' });
      }

      const passwordHash = await bcrypt.hash(password, 12);
      let savedUser: any = null;

      if (mongoose.connection.readyState === 1) {
        const { User: MongoUser } = await import('./mongodb/models');
        const mongoQuery: any[] = [];
        if (pending.userId && mongoose.Types.ObjectId.isValid(String(pending.userId))) {
          mongoQuery.push({ _id: pending.userId });
        }
        if (pending.email) mongoQuery.push({ email: String(pending.email).trim().toLowerCase() });
        if (pending.phone) mongoQuery.push({ phone: String(pending.phone) });

        if (mongoQuery.length > 0) {
          const mongoUser = await MongoUser.findOneAndUpdate(
            { $or: mongoQuery },
            { $set: { password: passwordHash } },
            { new: true },
          );
          if (mongoUser) {
            savedUser = {
              id: String(mongoUser._id),
              name: mongoUser.fullName || mongoUser.username,
              fullName: mongoUser.fullName || mongoUser.username,
              username: mongoUser.username,
              email: mongoUser.email,
              phone: mongoUser.phone,
              role: mongoUser.role || 'student',
              points: mongoUser.points || 0,
              level: mongoUser.level || 1,
              subscription: mongoUser.subscription || { type: 'free', status: 'active' },
              devices: mongoUser.devices,
            };
          }
        }
      }

      let users: any[] = [];
      try {
        users = JSON.parse(fs.readFileSync('attached_assets/user.json', 'utf-8'));
      } catch {}
      const localIndex = users.findIndex((user: any) => {
        if (pending.userId && String(user.id) === String(pending.userId)) return true;
        if (pending.email && String(user.email || '').trim().toLowerCase() === String(pending.email).trim().toLowerCase()) return true;
        if (pending.phone) {
          try { return normalizeSaudiPhone(user.phone || user.whatsapp) === String(pending.phone); } catch { return false; }
        }
        return false;
      });
      if (localIndex !== -1) {
        users[localIndex].password = passwordHash;
        fs.writeFileSync('attached_assets/user.json', JSON.stringify(users, null, 2));
        if (!savedUser) {
          savedUser = {
            ...users[localIndex],
            id: String(users[localIndex].id),
            name: users[localIndex].name || users[localIndex].fullName || users[localIndex].username,
            fullName: users[localIndex].fullName || users[localIndex].name || users[localIndex].username,
            role: users[localIndex].role || 'student',
          };
        }
      }

      if (!savedUser) {
        return res.status(404).json({ error: 'لم نعثر على الحساب لإكمال إعداد كلمة المرور' });
      }

      (req.session as any).userId = savedUser.id;
      (req.session as any).userEmail = savedUser.email;
      (req.session as any).userRole = savedUser.role || 'student';
      delete (req.session as any).pendingPasswordSetup;
      try {
        await saveLoginSession(req, "complete-password-setup");
      } catch {
        return res.status(500).json({ error: 'تعذر حفظ جلسة الدخول. حاول مرة أخرى.' });
      }
      const { password: _password, ...safeUser } = savedUser;
      return res.json(safeUser);
    } catch (error) {
      console.error('Complete password setup error:', error);
      return res.status(500).json({ error: 'تعذر حفظ كلمة المرور الجديدة' });
    }
  });

  app.post('/api/parent/phone-otp/request', async (req: Request, res: Response) => {
    try {
      const phone = normalizeSaudiPhone(req.body?.phone);
      const kind = req.body?.kind === 'child' ? 'child' : 'parent';
      let users: any[] = [];
      try { users = JSON.parse(fs.readFileSync('attached_assets/user.json', 'utf-8')); } catch {}
      const localUser = users.find((user: any) => {
        try { return normalizeSaudiPhone(user.phone || user.whatsapp) === phone; } catch { return false; }
      });
      let mongoUser: any = null;
      if (mongoose.connection.readyState === 1) {
        const { User } = await import('./mongodb/models');
        mongoUser = await User.findOne({ phone }).lean();
      }
      const existing = localUser || mongoUser;
      if (kind === 'parent' && existing) {
        return res.status(409).json({ error: 'يوجد حساب مرتبط بهذا الرقم. استخدم تسجيل الدخول.' });
      }
      if (kind === 'child' && (!existing || (existing.role || 'student') !== 'student')) {
        return res.status(404).json({ error: 'لم نجد حساب طالب مرتبطًا بهذا الرقم' });
      }
      const result = await requestPhoneOtp(phone, kind === 'child' ? 'link_child' : 'parent_signup');
      if (!result.sent) {
        return res.status(429).json({ error: `يمكن إعادة إرسال الرمز بعد ${result.retryAfter} ثانية`, retryAfter: result.retryAfter });
      }
      return res.json({ success: true, message: 'تم إرسال رمز التحقق عبر واتساب', retryAfter: result.retryAfter });
    } catch (error: any) {
      if (error?.message === 'WHATSAPP_NOT_CONNECTED') {
        return res.status(503).json({ error: 'خدمة واتساب غير مرتبطة بعد. تواصل مع المنصة على 0510510140.' });
      }
      if (error?.message === 'INVALID_PHONE') return res.status(400).json({ error: 'أدخل رقم جوال صحيحًا' });
      console.error('Parent OTP request error:', error);
      return res.status(500).json({ error: 'تعذر إرسال رمز التحقق حاليًا' });
    }
  });

  app.post('/api/parent/phone-otp/verify', async (req: Request, res: Response) => {
    try {
      const kind = req.body?.kind === 'child' ? 'child' : 'parent';
      const result = verifyPhoneOtp(req.body?.phone, req.body?.otp, kind === 'child' ? 'link_child' : 'parent_signup');
      return res.json({ success: true, phone: result.phone, verificationToken: result.verificationToken });
    } catch (error: any) {
      const messages: Record<string, string> = {
        INVALID_PHONE: 'أدخل رقم جوال صحيحًا',
        OTP_EXPIRED: 'انتهت صلاحية الرمز. اطلب رمزًا جديدًا.',
        OTP_INVALID: 'رمز التحقق غير صحيح',
        OTP_ATTEMPTS_EXCEEDED: 'تم تجاوز عدد المحاولات. اطلب رمزًا جديدًا.',
      };
      return res.status(messages[error?.message] ? 400 : 500).json({ error: messages[error?.message] || 'تعذر التحقق من الرمز' });
    }
  });

  app.post('/api/parent/register', async (req: Request, res: Response) => {
    try {
      const fullName = String(req.body?.fullName || '').trim();
      const phone = normalizeSaudiPhone(req.body?.phone);
      const children = Array.isArray(req.body?.children) ? req.body.children : [];
      if (fullName.split(/\s+/).length < 2) return res.status(400).json({ error: 'أدخل اسم ولي الأمر الثنائي' });
      if (!verifyPhoneVerificationToken(req.body?.parentVerificationToken, phone, 'parent_signup')) {
        return res.status(400).json({ error: 'يجب تأكيد رقم ولي الأمر أولًا' });
      }
      if (children.length === 0) return res.status(400).json({ error: 'أضف طالبًا واحدًا على الأقل' });

      let users: any[] = [];
      try { users = JSON.parse(fs.readFileSync('attached_assets/user.json', 'utf-8')); } catch {}
      if (users.some((user: any) => {
        try { return normalizeSaudiPhone(user.phone || user.whatsapp) === phone; } catch { return false; }
      })) return res.status(409).json({ error: 'رقم ولي الأمر مستخدم مسبقًا' });

      const verifiedChildren = [];
      for (const child of children) {
        const childPhone = normalizeSaudiPhone(child?.phone);
        if (!verifyPhoneVerificationToken(child?.verificationToken, childPhone, 'link_child')) {
          return res.status(400).json({ error: `لم يتم تأكيد رقم الطالب ${childPhone}` });
        }
        const localChild = users.find((user: any) => {
          try { return normalizeSaudiPhone(user.phone || user.whatsapp) === childPhone && (user.role || 'student') === 'student'; } catch { return false; }
        });
        let mongoChild: any = null;
        if (mongoose.connection.readyState === 1) {
          const { User } = await import('./mongodb/models');
          mongoChild = await User.findOne({ phone: childPhone, role: 'student' }).lean();
        }
        const found = mongoChild || localChild;
        if (!found) return res.status(404).json({ error: `لم نجد حساب الطالب المرتبط بالرقم ${childPhone}` });
        verifiedChildren.push({ id: String(found.id || found._id), phone: childPhone });
      }

      const now = new Date();
      const newUser: any = {
        id: users.length + 1,
        name: fullName,
        fullName,
        username: `parent_${phone}_${Date.now().toString(36)}`,
        phone,
        whatsapp: phone,
        password: await bcrypt.hash(crypto.randomBytes(24).toString('hex'), 10),
        role: 'parent',
        childIds: verifiedChildren.map(child => child.id),
        points: 0,
        level: 1,
        createdAt: now.toISOString(),
      };
      if (mongoose.connection.readyState !== 1) {
        return res.status(503).json({ error: 'تعذر حفظ حساب ولي الأمر بشكل دائم. حاول مرة أخرى بعد قليل.' });
      }

      const { User } = await import('./mongodb/models');
      const mongoParent = await User.create({
        username: newUser.username,
        password: newUser.password,
        phone,
        whatsappPhone: phone,
        fullName,
        role: 'parent',
        childIds: newUser.childIds,
        points: 0,
        level: 1,
        isVerified: true,
      });
      newUser.mongoId = String(mongoParent._id);

      users.push(newUser);
      try {
        fs.writeFileSync('attached_assets/user.json', JSON.stringify(users, null, 2));
      } catch (localWriteError) {
        console.error('Local parent compatibility copy failed:', localWriteError);
      }

      (req.session as any).userId = String(mongoParent._id);
      (req.session as any).userEmail = newUser.username;
      (req.session as any).userRole = 'parent';
      return req.session.save((error) => {
        if (error) return res.status(500).json({ error: 'تعذر حفظ جلسة ولي الأمر' });
        const { password: _password, ...safeUser } = newUser;
        return res.status(201).json({ ...safeUser, id: String(mongoParent._id) });
      });
    } catch (error: any) {
      if (error?.message === 'INVALID_PHONE') return res.status(400).json({ error: 'أحد أرقام الجوال غير صحيح' });
      console.error('Parent registration error:', error);
      return res.status(500).json({ error: 'تعذر إنشاء حساب ولي الأمر' });
    }
  });

  app.get('/api/parent/dashboard', requireAuth, async (req: Request, res: Response) => {
    try {
      const sessionUserId = String((req.session as any).userId || '');
      let users: any[] = [];
      try { users = JSON.parse(fs.readFileSync('attached_assets/user.json', 'utf-8')); } catch {}
      let parent: any = users.find((user: any) => String(user.id) === sessionUserId);
      if (!parent && mongoose.connection.readyState === 1 && mongoose.Types.ObjectId.isValid(sessionUserId)) {
        const { User } = await import('./mongodb/models');
        parent = await User.findById(sessionUserId).lean();
      }
      if (!parent || parent.role !== 'parent') return res.status(403).json({ error: 'هذه الصفحة مخصصة لولي الأمر' });

      const childIds = (parent.childIds || []).map(String);
      const children = [];
      const loadMongoChildResults = async (mongoChildId: string) => {
        const { TestResult, ExamBooking } = await import('./mongodb/models');
        const [testResults, bookedExamResults] = await Promise.all([
          TestResult.find({ userId: mongoChildId }).sort({ completedAt: -1 }).limit(100).lean(),
          ExamBooking.find({
            userId: mongoChildId,
            status: 'completed',
            aiReviewDone: true,
            resultVisibleAt: { $lte: new Date() },
          }).sort({ completedAt: -1 }).limit(50).lean(),
        ]);
        return [
          ...testResults,
          ...bookedExamResults.map((exam: any) => ({
            _id: exam._id,
            testType: exam.examType || 'standard',
            testName: exam.examType || 'اختبار القدرات',
            score: exam.correctAnswers || 0,
            totalQuestions: exam.totalQuestions || 100,
            percentage: exam.totalScoreOutOf100 || 0,
            completedAt: exam.completedAt,
            pointsEarned: 0,
          })),
        ];
      };
      for (const childId of childIds) {
        let child: any = users.find((user: any) => String(user.id) === childId);
        let results: any[] = [];
        if (child && mongoose.connection.readyState === 1) {
          const { User } = await import('./mongodb/models');
          let normalizedChildPhone = '';
          try { normalizedChildPhone = normalizeSaudiPhone(child.phone || child.whatsapp); } catch {}
          const durableChild = normalizedChildPhone
            ? await User.findOne({ phone: normalizedChildPhone, role: 'student' }).lean()
            : null;
          if (durableChild) {
            child = durableChild;
            results = await loadMongoChildResults(String((durableChild as any)._id));
          } else {
            results = await storage.getTestResultsByUser(Number(child.id));
          }
        } else if (child) {
          results = await storage.getTestResultsByUser(Number(child.id));
        } else if (mongoose.connection.readyState === 1 && mongoose.Types.ObjectId.isValid(childId)) {
          const { User } = await import('./mongodb/models');
          child = await User.findById(childId).lean();
          results = await loadMongoChildResults(childId);
        }
        if (!child) continue;
        const normalized = results.map((result: any) => ({
          id: String(result.id || result._id),
          testType: result.testType || result.testName || 'اختبار',
          score: Number(result.score || 0),
          totalQuestions: Number(result.totalQuestions || 0),
          percentage: Number(result.percentage ?? (result.totalQuestions ? result.score / result.totalQuestions * 100 : 0)),
          completedAt: result.completedAt,
          pointsEarned: Number(result.pointsEarned || 0),
        })).sort((a: any, b: any) => new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime());
        const totalTests = normalized.length;
        children.push({
          id: childId,
          fullName: child.fullName || child.name || child.username || 'الطالب',
          phone: child.phone || child.whatsapp || '',
          stats: {
            totalTests,
            averageScore: totalTests ? normalized.reduce((sum: number, item: any) => sum + item.percentage, 0) / totalTests : 0,
            bestScore: totalTests ? Math.max(...normalized.map((item: any) => item.percentage)) : 0,
            totalPoints: normalized.reduce((sum: number, item: any) => sum + item.pointsEarned, 0),
          },
          recentResults: normalized.slice(0, 10),
        });
      }
      return res.json({
        parent: { fullName: parent.fullName || parent.name || parent.username, phone: parent.phone || parent.whatsapp || '' },
        children,
      });
    } catch (error) {
      console.error('Parent dashboard error:', error);
      return res.status(500).json({ error: 'تعذر تحميل إحصائيات الأبناء' });
    }
  });

  app.post('/api/parent/children', requireAuth, async (req: Request, res: Response) => {
    try {
      if ((req.session as any).userRole !== 'parent') {
        return res.status(403).json({ error: 'هذه العملية مخصصة لولي الأمر' });
      }

      const childPhone = normalizeSaudiPhone(req.body?.phone);
      if (!verifyPhoneVerificationToken(req.body?.verificationToken, childPhone, 'link_child')) {
        return res.status(400).json({ error: 'يجب تأكيد رقم الطالب أولًا' });
      }

      let users: any[] = [];
      try { users = JSON.parse(fs.readFileSync('attached_assets/user.json', 'utf-8')); } catch {}

      const sessionUserId = String((req.session as any).userId || '');
      const sessionUsername = String((req.session as any).userEmail || '');
      const localParent = users.find((user: any) =>
        String(user.id) === sessionUserId ||
        (sessionUsername && String(user.username || '') === sessionUsername),
      );
      if (localParent && localParent.role !== 'parent') {
        return res.status(403).json({ error: 'هذه العملية مخصصة لولي الأمر' });
      }

      let mongoUserModel: any = null;
      let mongoParent: any = null;
      let mongoChild: any = null;
      if (mongoose.connection.readyState === 1) {
        const models = await import('./mongodb/models');
        mongoUserModel = models.User;
        if (mongoose.Types.ObjectId.isValid(sessionUserId)) {
          mongoParent = await mongoUserModel.findOne({ _id: sessionUserId, role: 'parent' });
        }
        if (!mongoParent && localParent?.phone) {
          mongoParent = await mongoUserModel.findOne({ role: 'parent', phone: localParent.phone });
        }
        if (!mongoParent && sessionUsername) {
          mongoParent = await mongoUserModel.findOne({ role: 'parent', username: sessionUsername });
        }
        mongoChild = await mongoUserModel.findOne({ phone: childPhone, role: 'student' }).lean();
      }

      const localChild = users.find((user: any) => {
        try {
          return normalizeSaudiPhone(user.phone || user.whatsapp) === childPhone &&
            (user.role || 'student') === 'student';
        } catch {
          return false;
        }
      });
      const child = mongoChild || localChild;
      if (!child) {
        return res.status(404).json({ error: 'لم نجد حساب طالب مرتبطًا بهذا الرقم' });
      }
      if (!localParent && !mongoParent) {
        return res.status(403).json({ error: 'لم نجد حساب ولي الأمر الحالي' });
      }

      const childId = String(child.id || child._id);
      const existingChildIds = new Set((localParent?.childIds || []).map(String));
      if (existingChildIds.has(childId) || (mongoParent?.childIds || []).map(String).includes(childId)) {
        return res.status(409).json({ error: 'هذا الطالب مضاف إلى حسابك مسبقًا' });
      }

      if (localParent) {
        localParent.childIds = Array.from(new Set([...(localParent.childIds || []).map(String), childId]));
        fs.writeFileSync('attached_assets/user.json', JSON.stringify(users, null, 2));
      }

      if (mongoParent) {
        await mongoUserModel.updateOne(
          { _id: mongoParent._id },
          { $addToSet: { childIds: childId } },
        );
      }

      return res.json({
        success: true,
        child: {
          id: childId,
          fullName: child.fullName || child.name || child.username || 'الطالب',
          phone: child.phone || child.whatsapp || childPhone,
        },
      });
    } catch (error: any) {
      if (error?.message === 'INVALID_PHONE') return res.status(400).json({ error: 'أدخل رقم جوال الطالب بشكل صحيح' });
      console.error('Add parent child error:', error);
      return res.status(500).json({ error: 'تعذر إضافة الطالب حاليًا' });
    }
  });

  app.get('/api/user/devices', async (req: Request, res: Response) => {
    try {
      const access = deviceManagementAccess(req);
      if (!access) return res.status(401).json({ error: 'يجب تسجيل الدخول أو إكمال التحقق أولاً' });
      const userId = access.userId;
      const currentDeviceKey = getDeviceKey(req, req.headers['x-device-id']);
      if (mongoose.connection.readyState === 1) {
        const { User: MongoUser } = await import('./mongodb/models');
        const mongoUser = await MongoUser.findById(userId).lean() as any;
        return res.json({
          devices: publicDevices(mongoUser?.devices, currentDeviceKey),
          limit: MAX_REGISTERED_DEVICES,
        });
      }

      const users = JSON.parse(fs.readFileSync('attached_assets/user.json', 'utf-8'));
      const user = users.find((candidate: any) => String(candidate.id) === userId);
      return res.json({
        devices: publicDevices(user?.devices, currentDeviceKey),
        limit: MAX_REGISTERED_DEVICES,
      });
    } catch (error) {
      console.error('Get devices error:', error);
      return res.status(500).json({ error: 'تعذر قراءة الأجهزة المسجلة' });
    }
  });

  app.delete('/api/user/devices/:deviceId', async (req: Request, res: Response) => {
    try {
      const deviceId = String(req.params.deviceId || '');
      if (!/^[a-f0-9]{32}$/.test(deviceId)) {
        return res.status(400).json({ error: 'معرّف الجهاز غير صالح' });
      }
      const access = deviceManagementAccess(req);
      if (!access) return res.status(401).json({ error: 'يجب تسجيل الدخول أو إكمال التحقق أولاً' });
      const userId = access.userId;
      if (mongoose.connection.readyState === 1) {
        const { User: MongoUser } = await import('./mongodb/models');
        await MongoUser.findByIdAndUpdate(userId, { $pull: { devices: { deviceKey: deviceId } } });
      } else {
        const users = JSON.parse(fs.readFileSync('attached_assets/user.json', 'utf-8'));
        const user = users.find((candidate: any) => String(candidate.id) === userId);
        if (!user) return res.status(404).json({ error: 'المستخدم غير موجود' });
        user.devices = (user.devices || []).filter((device: any) => device.deviceKey !== deviceId);
        fs.writeFileSync('attached_assets/user.json', JSON.stringify(users, null, 2));
      }
      if (access.challenge) {
        const challenge = (req.session as any).deviceManagement;
        challenge.deviceRemoved = true;
        challenge.updatedAt = Date.now();
        await new Promise<void>((resolve, reject) => {
          req.session.save((error) => error ? reject(error) : resolve());
        });
      }
      return res.json({ success: true });
    } catch (error) {
      console.error('Delete device error:', error);
      return res.status(500).json({ error: 'تعذر حذف الجهاز' });
    }
  });

  app.post('/api/auth/device-management/complete', async (req: Request, res: Response) => {
    try {
      const access = deviceManagementAccess(req);
      const challenge = (req.session as any).deviceManagement;
      if (!access?.challenge || !challenge?.deviceRemoved) {
        return res.status(400).json({ error: 'احذف جهازًا أولًا قبل إكمال تسجيل الدخول' });
      }

      let loginUser: any = null;
      if (mongoose.connection.readyState === 1) {
        const { User: MongoUser } = await import('./mongodb/models');
        const mongoUser = await MongoUser.findById(access.userId) as any;
        if (mongoUser) {
          const deviceAccess = registerDevice(mongoUser.devices, req, req.body?.deviceId);
          if (!deviceAccess.allowed) {
            return res.status(409).json({
              error: 'ما زال الحساب ممتلئًا بالأجهزة. احذف جهازًا آخر ثم حاول مجددًا.',
              code: 'DEVICE_LIMIT_REACHED',
              devices: publicDevices(deviceAccess.devices),
              limit: MAX_REGISTERED_DEVICES,
              managementToken: challenge.token,
            });
          }
          mongoUser.devices = deviceAccess.devices as any;
          await mongoUser.save();
          loginUser = {
            id: String(mongoUser._id),
            name: mongoUser.fullName || mongoUser.username,
            fullName: mongoUser.fullName || mongoUser.username,
            username: mongoUser.username,
            email: mongoUser.email,
            phone: mongoUser.phone,
            role: mongoUser.role || 'student',
            points: mongoUser.points || 0,
            level: mongoUser.level || 1,
            subscription: mongoUser.subscription || { type: 'free', status: 'active' },
            devices: mongoUser.devices,
          };
        }
      } else {
        const users = JSON.parse(fs.readFileSync('attached_assets/user.json', 'utf-8'));
        const user = users.find((candidate: any) => String(candidate.id) === access.userId);
        if (user) {
          const deviceAccess = registerDevice(user.devices, req, req.body?.deviceId);
          if (!deviceAccess.allowed) {
            return res.status(409).json({
              error: 'ما زال الحساب ممتلئًا بالأجهزة. احذف جهازًا آخر ثم حاول مجددًا.',
              code: 'DEVICE_LIMIT_REACHED',
              devices: publicDevices(deviceAccess.devices),
              limit: MAX_REGISTERED_DEVICES,
              managementToken: challenge.token,
            });
          }
          user.devices = deviceAccess.devices;
          fs.writeFileSync('attached_assets/user.json', JSON.stringify(users, null, 2));
          loginUser = { ...user };
        }
      }

      if (!loginUser) return res.status(404).json({ error: 'المستخدم غير موجود' });
      (req.session as any).userId = loginUser.id;
      (req.session as any).userEmail = loginUser.email;
      (req.session as any).userRole = loginUser.role || 'student';
      delete (req.session as any).deviceManagement;

      return req.session.save((sessionError) => {
        if (sessionError) return res.status(500).json({ error: 'تعذر حفظ جلسة الدخول' });
        const { password: _password, ...safeUser } = loginUser;
        return res.json(safeUser);
      });
    } catch (error) {
      console.error('Complete device-management login error:', error);
      return res.status(500).json({ error: 'تعذر إكمال تسجيل الدخول' });
    }
  });

app.post('/api/auth/signup/send-otp', async (req: Request, res: Response) => {
  try {
    const { email, fullName, phone } = req.body;
    if (!email || !fullName) return res.status(400).json({ error: 'البريد الإلكتروني والاسم مطلوبان' });

    // Check email not already registered
    let users: any[] = [];
    try { users = JSON.parse(fs.readFileSync('attached_assets/user.json', 'utf-8')); } catch {}
    if (users.some((u: any) => u.email && u.email.trim().toLowerCase() === email.trim().toLowerCase())) {
      return res.status(400).json({ error: 'البريد الإلكتروني مستخدم مسبقاً' });
    }

    const otp = generateFourDigitOtp();
    await saveSignupOTP(email, otp, fullName, phone);

    const { sendOTPEmail } = await import('./services/emailService');
    const sent = await sendOTPEmail(email, fullName, otp);
    if (!sent) return res.status(500).json({ error: 'فشل في إرسال رمز التحقق. تأكد من صحة البريد الإلكتروني.' });

    res.json({ success: true, message: 'تم إرسال رمز التحقق إلى بريدك الإلكتروني' });
  } catch (error) {
    console.error('Signup OTP error:', error);
    res.status(500).json({ error: 'حدث خطأ. حاول مرة أخرى.' });
  }
});

app.post('/api/auth/signup/verify-otp', async (req: Request, res: Response) => {
  try {
    const { email, otp } = req.body;
    if (!email || !otp) return res.status(400).json({ error: 'البريد ورمز التحقق مطلوبان' });

    const record = await getSignupOTP(email);
    if (!record) return res.status(400).json({ error: 'لم يتم طلب رمز تحقق لهذا البريد. أرسل الرمز مجدداً.' });
    if (new Date() > new Date(record.expiry)) {
      await deleteSignupOTP(email);
      return res.status(400).json({ error: 'انتهت صلاحية الرمز. أعد الإرسال.' });
    }
    if (record.otp !== otp.toString().trim()) return res.status(400).json({ error: 'رمز التحقق غير صحيح' });

    await deleteSignupOTP(email);
    res.json({ success: true, message: 'تم التحقق من البريد الإلكتروني بنجاح' });
  } catch (error) {
    res.status(500).json({ error: 'حدث خطأ في التحقق' });
  }
});

// Check OTP validity WITHOUT deleting it — used by Telegram flow pre-verify step
// The actual deletion happens later in /api/auth/telegram-complete
app.post('/api/auth/signup/check-otp', async (req: Request, res: Response) => {
  try {
    const { email, otp } = req.body;
    if (!email || !otp) return res.status(400).json({ error: 'البريد ورمز التحقق مطلوبان' });

    const record = await getSignupOTP(email);
    if (!record) return res.status(400).json({ error: 'لم يتم طلب رمز تحقق لهذا البريد. أرسل الرمز مجدداً.' });
    if (new Date() > new Date(record.expiry)) {
      await deleteSignupOTP(email);
      return res.status(400).json({ error: 'انتهت صلاحية الرمز. أعد الإرسال.' });
    }
    if (record.otp !== otp.toString().trim()) return res.status(400).json({ error: 'رمز التحقق غير صحيح' });

    // Do NOT delete — just confirm validity
    res.json({ success: true, message: 'رمز التحقق صحيح' });
  } catch (error) {
    res.status(500).json({ error: 'حدث خطأ في التحقق' });
  }
});

// ── Phone OTP via Telegram bot ──────────────────────────────────────────────
// Request phone OTP: stores OTP keyed by phone, returns a bot deep link
app.post('/api/auth/signup/request-phone-otp', async (req: Request, res: Response) => {
  try {
    const { phone } = req.body;
    if (!phone) return res.status(400).json({ error: 'رقم الجوال مطلوب' });

    const cleanPhone = phone.toString().replace(/\D/g, '');
    const otp = generateFourDigitOtp();
    const expiry = new Date(Date.now() + 10 * 60 * 1000);
    phoneOtpStore.set(cleanPhone, { otp, expiry });

    const botUsername = process.env.TELEGRAM_BOT_USERNAME || 'qodrataksite_bot';
    const deepLink = `https://t.me/${botUsername}?start=otp_${cleanPhone}`;

    res.json({ success: true, deepLink, message: 'افتح الرابط وستصلك رسالة في تيليجرام تحتوي على رمز التحقق' });
  } catch (error) {
    console.error('request-phone-otp error:', error);
    res.status(500).json({ error: 'حدث خطأ' });
  }
});

// Telegram bot webhook — receives messages and sends phone OTP
app.post('/api/telegram/webhook', async (req: Request, res: Response) => {
  res.sendStatus(200);
  try {
    const update = req.body;
    if (!update?.message) return;
    const chatId: number = update.message.chat.id;
    const text: string = update.message.text || '';
    const botToken = process.env.TELEGRAM_BOT_TOKEN;
    if (!botToken) return;

    const sendMsg = async (msg: string) => {
      await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: chatId, text: msg, parse_mode: 'HTML' })
      });
    };

    if (text.startsWith('/start otp_')) {
      const phone = text.replace('/start otp_', '').trim();
      const record = phoneOtpStore.get(phone);
      if (!record) {
        await sendMsg('⚠️ لا يوجد طلب تحقق لهذا الرقم أو انتهت صلاحيته. أعد المحاولة من الموقع.');
        return;
      }
      if (new Date() > record.expiry) {
        phoneOtpStore.delete(phone);
        await sendMsg('⏰ انتهت صلاحية رمز التحقق. أعد المحاولة من الموقع.');
        return;
      }
      phoneOtpStore.set(phone, { ...record, chatId });
      await sendMsg(`رمز التحقق في منصة قدراتك هو: <code>${record.otp}</code>\nصالح لمدة 10 دقائق`);
    } else if (text.startsWith('/start login_')) {
      // Telegram Bot-based login flow (no domain whitelisting needed)
      const sessionId = text.replace('/start login_', '').trim();
      if (!sessionId) return;
      const from = update.message.from;
      const telegramId = String(from.id);
      const telegramUsername = from.username || '';
      const firstName = from.first_name || '';
      const lastName = from.last_name || '';
      const fullName = [firstName, lastName].filter(Boolean).join(' ');
      // Store auth data for polling
      telegramLoginSessions.set(sessionId, {
        telegramId,
        telegramUsername,
        firstName,
        lastName,
        fullName,
        chatId,
        createdAt: new Date()
      });
      // Clean old sessions > 5 min
      const fiveMinAgo = new Date(Date.now() - 5 * 60 * 1000);
      telegramLoginSessions.forEach((v, k) => { if (v.createdAt < fiveMinAgo) telegramLoginSessions.delete(k); });
      await sendMsg(`✅ <b>تم التحقق من هويتك!</b>\n\nمرحباً ${firstName}، يمكنك العودة للموقع الآن لإتمام تسجيل الدخول.\n\n— منصة قدراتك 🎓`);
    } else if (text.startsWith('/start notify_')) {
      // Link Telegram for notifications
      const userId = text.replace('/start notify_', '').trim();
      if (!userId) { await sendMsg('❌ رابط غير صالح.'); return; }
      try {
        const { User } = await import('./mongodb/models');
        const telegramId = String(update.message.from?.id || chatId);
        const result = await User.findOneAndUpdate(
          { _id: userId },
          { telegramId, telegramChatId: chatId },
          { new: true }
        );
        if (result) {
          const name = result.fullName || result.username || 'الطالب';
          await sendMsg(`✅ <b>تم ربط حسابك بنجاح!</b>\n\nمرحباً ${name} 👋\n\nستصلك الآن إشعارات تيليجرام:\n📅 تذكير قبل ساعة من اختبارك\n📊 تقرير أسبوعي كل أحد\n\nيمكنك إدارة الإشعارات من إعدادات الإشعارات في قدراتك.\n\n— منصة قدراتك 🎓`);
        } else {
          await sendMsg('❌ لم يتم العثور على الحساب. تأكد من تسجيل الدخول في قدراتك أولاً.');
        }
      } catch (e) {
        await sendMsg('❌ حدث خطأ. حاول مرة أخرى.');
      }
    } else if (text === '/start') {
      await sendMsg('👋 أهلاً بك في بوت منصة قدراتك!\n\nللتحقق من رقم جوالك أو تسجيل الدخول، اضغط على الرابط من الموقع مباشرةً.');
    }
  } catch (err) {
    console.error('Telegram webhook error:', err);
  }
});

// ── NOTIFICATION PREFERENCES API ─────────────────────────────────────────────
app.get('/api/notifications/preferences', requireAuth, async (req: Request, res: Response) => {
  try {
    const { User } = await import('./mongodb/models');
    const mongoose = await import('mongoose');
    const sessionUserId = String((req as any).session?.userId || '');
    const sessionEmail = (req as any).session?.email || '';
    let user;
    if (mongoose.Types.ObjectId.isValid(sessionUserId) && sessionUserId.length === 24) {
      user = await User.findOne({ _id: sessionUserId });
    } else {
      user = await User.findOne({ $or: [{ email: sessionEmail }, { pgId: Number(sessionUserId) || 0 }] });
    }
    if (!user) return res.json({ telegramLinked: false, notifExamReminder: true, notifWeeklyReport: true, notifWhatsApp: true });
    res.json({
      telegramLinked: !!(user.telegramChatId || user.telegramId),
      telegramId: user.telegramId || null,
      whatsappPhone: user.whatsappPhone || user.phone || null,
      notifExamReminder: user.notifExamReminder !== false,
      notifWeeklyReport: user.notifWeeklyReport !== false,
      notifWhatsApp: user.notifWhatsApp !== false,
    });
  } catch (err) {
    res.status(500).json({ error: 'فشل جلب الإعدادات' });
  }
});

app.patch('/api/notifications/preferences', requireAuth, async (req: Request, res: Response) => {
  try {
    const { User } = await import('./mongodb/models');
    const mongoose = await import('mongoose');
    const sessionUserId = String((req as any).session?.userId || '');
    const sessionEmail = (req as any).session?.email || '';
    const { notifExamReminder, notifWeeklyReport, notifWhatsApp, whatsappPhone } = req.body;
    const update: any = {};
    if (typeof notifExamReminder === 'boolean') update.notifExamReminder = notifExamReminder;
    if (typeof notifWeeklyReport === 'boolean') update.notifWeeklyReport = notifWeeklyReport;
    if (typeof notifWhatsApp === 'boolean') update.notifWhatsApp = notifWhatsApp;
    if (typeof whatsappPhone === 'string') update.whatsappPhone = whatsappPhone;
    if (mongoose.Types.ObjectId.isValid(sessionUserId) && sessionUserId.length === 24) {
      await User.updateOne({ _id: sessionUserId }, update);
    } else {
      await User.updateOne({ $or: [{ email: sessionEmail }, { pgId: Number(sessionUserId) || 0 }] }, update);
    }
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'فشل تحديث الإعدادات' });
  }
});

app.post('/api/notifications/test', requireAuth, async (req: Request, res: Response) => {
  try {
    const { User } = await import('./mongodb/models');
    const user = await User.findOne({ _id: (req as any).session?.userId });
    if (!user) return res.status(404).json({ error: 'المستخدم غير موجود' });
    const chatId = user.telegramChatId || (user.telegramId ? Number(user.telegramId) : null);
    if (!chatId) return res.status(400).json({ error: 'لم يتم ربط تيليجرام بعد' });
    const { sendTelegramMessage } = await import('./services/notificationService');
    const msg = `🔔 <b>اختبار الإشعارات</b>\n\nمرحباً ${user.fullName || user.username}!\n\nالإشعارات تعمل بشكل صحيح ✅\n\nستصلك:\n📅 تذكير قبل ساعة من اختباراتك\n📊 تقرير أسبوعي كل أحد\n\n— منصة قدراتك 🎓`;
    const sent = await sendTelegramMessage(chatId, msg);
    if (sent) res.json({ success: true });
    else res.status(500).json({ error: 'فشل إرسال الرسالة' });
  } catch (err) {
    res.status(500).json({ error: 'خطأ في الخادم' });
  }
});

// ── Web Push Notification Routes ─────────────────────────────────────────────

app.use('/api/push', createPushSubscriptionRouter());

// Return the VAPID public key (needed by the client to subscribe)
app.get('/api/push/vapid-key', (_req: Request, res: Response) => {
  const key = process.env.VAPID_PUBLIC_KEY || '';
  if (!key) return res.status(503).json({ error: 'Push not configured' });
  res.json({ publicKey: key });
});

// Send a test push notification
app.post('/api/push/test', async (req: Request, res: Response) => {
  try {
    const sessionUserId = (req as any).session?.userId;
    if (!sessionUserId) return res.status(401).json({ error: 'يجب تسجيل الدخول' });
    const userId = String(sessionUserId);
    const { sendPushToUser } = await import('./services/pushService');
    const { type = 'general' } = req.body;

    const payloads: Record<string, any> = {
      general: {
        title: '🔔 اختبار الإشعارات',
        body: 'الإشعارات تعمل بشكل صحيح على جهازك! ✅',
        url: '/',
        tag: 'test',
      },
      exam: {
        title: '⏰ اختبارك بعد ساعة!',
        body: 'هذا مثال على تذكير الاختبار — سيصلك تلقائياً قبل موعدك',
        url: '/book-exam',
        tag: 'test-exam',
      },
      study: {
        title: '☀️ صباح الخير!',
        body: 'ابدأ يومك بـ 10 أسئلة من بنك الأسئلة 💪',
        url: '/question-bank',
        tag: 'test-study',
      },
      goal: {
        title: '⏰ هدفك اليومي لم يكتمل!',
        body: 'تبقى لك بعض الأسئلة لإكمال هدفك اليومي',
        url: '/question-bank',
        tag: 'test-goal',
      },
      achievement: {
        title: '🏆 إنجاز جديد!',
        body: 'حصلت على إنجاز: محلل الأخطاء 🎉',
        url: '/profile',
        tag: 'test-achievement',
      },
    };

    const payload = payloads[type] || payloads.general;
    const sent = await sendPushToUser(userId, payload);
    if (sent > 0) {
      res.json({ success: true, sent });
    } else {
      res.status(400).json({ error: 'لا توجد اشتراكات نشطة لهذا الجهاز' });
    }
  } catch (err) {
    console.error('push test error:', err);
    res.status(500).json({ error: 'خطأ في إرسال الإشعار' });
  }
});

// Verify phone OTP
app.post('/api/auth/signup/verify-phone-otp', async (req: Request, res: Response) => {
  try {
    const { phone, otp } = req.body;
    if (!phone || !otp) return res.status(400).json({ error: 'رقم الجوال والرمز مطلوبان' });

    const cleanPhone = phone.toString().replace(/\D/g, '');
    const record = phoneOtpStore.get(cleanPhone);
    if (!record) return res.status(400).json({ error: 'لم يتم طلب رمز لهذا الرقم أو انتهت صلاحيته' });
    if (new Date() > record.expiry) { phoneOtpStore.delete(cleanPhone); return res.status(400).json({ error: 'انتهت صلاحية الرمز. أعد المحاولة.' }); }
    if (record.otp !== otp.toString().trim()) return res.status(400).json({ error: 'رمز التحقق غير صحيح' });

    phoneOtpStore.delete(cleanPhone);
    res.json({ success: true, message: 'تم التحقق من رقم الجوال بنجاح' });
  } catch (error) {
    res.status(500).json({ error: 'حدث خطأ في التحقق' });
  }
});

app.post("/api/auth/register", async (req: Request, res: Response) => {
    // The active signup form uses register-multi: verified phone, hashed
    // password and Mongo identity. Never create incompatible file-backed
    // identities, expose plaintext passwords, or bypass signup verification.
    return res.status(410).json({
      code: "LEGACY_REGISTRATION_RETIRED",
      message: "مسار التسجيل القديم غير متاح. أنشئ حسابك من صفحة التسجيل بعد تأكيد رقم الجوال.",
      signupPath: "/signup",
    });
  });

  // Public registration is limited to students. Teacher and institution
  // accounts are provisioned by authorized administrators.
  app.post("/api/auth/register-multi", async (req: Request, res: Response) => {
    try {
      const { fullName, username, email, phone, password, role, whatsapp, telegramUsername, academicTrack, gradeLevel, studyGoal, targetScore, phoneVerificationToken } = req.body;

      // Validate required fields
      if (!fullName || !username || !password || !role) {
        return res.status(400).json({ message: "يرجى إدخال جميع البيانات المطلوبة" });
      }

      if (!phone || !verifyPhoneVerificationToken(phoneVerificationToken, phone, 'signup')) {
        return res.status(400).json({ message: "يجب تأكيد رقم الجوال عبر واتساب قبل إنشاء الحساب" });
      }

      // Validate password length
      if (password.length < 6) {
        return res.status(400).json({ message: "كلمة المرور يجب أن تكون 6 أحرف على الأقل" });
      }

      const normalizedUsername = String(username).trim();
      const normalizedRegEmail = email ? String(email).trim().toLowerCase() : undefined;
      if (normalizedUsername.length < 3) {
        return res.status(400).json({ message: "اسم المستخدم يجب أن يكون 3 أحرف على الأقل" });
      }

      if (role === 'institution_admin') {
        return res.status(400).json({ 
          message: "لا يمكن التسجيل كمؤسسة مباشرة. يرجى إرسال طلب تسجيل مؤسسة",
          redirectTo: "/signup?type=institution"
        });
      }

      if (role === 'teacher') {
        return res.status(403).json({
          message: "حسابات المعلمين تُنشأ من إدارة المنصة أو المؤسسة فقط",
          code: "TEACHER_PROVISIONING_REQUIRED",
        });
      }

      if (role !== 'student') {
        return res.status(400).json({ message: "نوع الحساب غير صالح" });
      }

      // Read existing users
      let users = [];
      try {
        const data = fs.readFileSync("attached_assets/user.json", "utf-8");
        users = JSON.parse(data);
      } catch (error) {
        fs.writeFileSync("attached_assets/user.json", "[]");
      }

      // Check if username or optional email already exists
      if (users.some((u: any) => u.username === normalizedUsername)) {
        return res.status(400).json({ message: "اسم المستخدم مستخدم من قبل" });
      }
      if (normalizedRegEmail && users.some((u: any) => u.email && u.email.trim().toLowerCase() === normalizedRegEmail)) {
        return res.status(400).json({ message: "البريد الإلكتروني مستخدم من قبل" });
      }
      const normalizedPhone = normalizeSaudiPhone(phone);
      if (users.some((u: any) => {
        try { return normalizeSaudiPhone(u.phone || u.whatsapp) === normalizedPhone; } catch { return false; }
      })) {
        return res.status(400).json({ message: "رقم الجوال مستخدم من قبل" });
      }

      // Hash password for security
      const hashedPassword = await bcrypt.hash(password, 10);

      const today = new Date();
      const newUserId = users.length + 1;

      const trialEnd = new Date(
        today.getTime() + TRIAL_CONFIG.TRIAL_DURATION_DAYS * 24 * 60 * 60 * 1000,
      );
      const subscription = {
        type: "free_trial",
        status: "active",
        startDate: today.toISOString(),
        endDate: trialEnd.toISOString(),
        trialDays: TRIAL_CONFIG.TRIAL_DURATION_DAYS,
      };

      // Create user object based on role
      const newUser: any = {
        id: newUserId,
        name: fullName,
        fullName,
        username: normalizedUsername,
        ...(normalizedRegEmail ? { email: normalizedRegEmail } : {}),
        phone: normalizedPhone,
        whatsapp: normalizedPhone,
        telegramUsername: telegramUsername || undefined,
        password: hashedPassword,
        role,
        subscription,
        ...(role === 'student' && {
          academicTrack: academicTrack || undefined,
          gradeLevel: gradeLevel || undefined,
          studyGoal: studyGoal || undefined,
          targetScore: targetScore ? Number(targetScore) : undefined,
        }),
        points: 100,
        level: 1,
        testsTaken: 0,
        averageScore: 0,
        folders: [],
        achievements: [],
        pointsHistory: [{
          points: 100,
          reason: "مكافأة الترحيب",
          date: today.toISOString()
        }],
        testHistory: [],
        savedQuestions: [],
        createdAt: today.toISOString()
      };

      if (mongoose.connection.readyState !== 1) {
        return res.status(503).json({ message: "تعذر حفظ الحساب بشكل دائم. حاول مرة أخرى بعد قليل." });
      }

      const { User: MongoUser } = await import('./mongodb/models');
      const existingMongoUser = await MongoUser.findOne({
        $or: [
          { username: normalizedUsername },
          { phone: normalizedPhone },
          ...(normalizedRegEmail ? [{ email: normalizedRegEmail }] : []),
        ],
      }).lean();
      if (existingMongoUser) {
        if (existingMongoUser.phone === normalizedPhone) {
          return res.status(400).json({ message: "رقم الجوال مستخدم من قبل" });
        }
        if (existingMongoUser.username === normalizedUsername) {
          return res.status(400).json({ message: "اسم المستخدم مستخدم من قبل" });
        }
        return res.status(400).json({ message: "البريد الإلكتروني مستخدم من قبل" });
      }

      const mongoUser = await MongoUser.create({
        username: normalizedUsername,
        password: hashedPassword,
        ...(normalizedRegEmail ? { email: normalizedRegEmail } : {}),
        phone: normalizedPhone,
        whatsappPhone: normalizedPhone,
        fullName,
        role,
        points: 100,
        level: 1,
        trialUsed: true,
        trialStartDate: today,
        trialEndDate: trialEnd,
        subscription,
      });
      newUser.mongoId = String(mongoUser._id);

      // Compatibility copy for legacy numeric-account routes. MongoDB remains
      // the source of truth and its ObjectId is used for the active session.
      users.push(newUser);
      try {
        fs.writeFileSync("attached_assets/user.json", JSON.stringify(users, null, 2));
      } catch (localWriteError) {
        console.error('Local compatibility user copy failed:', localWriteError);
      }

      console.log(`New ${role} account created: ${fullName} (${normalizedUsername}) - ${role === 'student' ? `${TRIAL_CONFIG.TRIAL_DURATION_DAYS}-day trial` : 'free forever'}`);
      if (role === 'student') {
        void notifyAdminNewStudent({
          fullName,
          username: normalizedUsername,
          phone: normalizedPhone,
          role,
        }).catch((error) =>
          console.error('Admin new-student WhatsApp notification failed:', error),
        );
      }

      // Add to leaderboard
      try {
        await storage.updateLeaderboardEntry(newUser.id, 0, newUser.name);
      } catch (error) {
        console.error("Error adding user to leaderboard:", error);
      }

      // Set user session
      (req.session as any).userId = String(mongoUser._id);
      (req.session as any).userEmail = newUser.email || newUser.username;
      (req.session as any).userRole = newUser.role;

      req.session.save((err) => {
        if (err) {
          console.error('Session save error:', err);
          return res.status(500).json({ message: "خطأ في حفظ الجلسة" });
        }

        // Return user without password
        const { password: _, ...userWithoutPassword } = newUser;
        return res.status(201).json({ ...userWithoutPassword, id: String(mongoUser._id) });
      });
    } catch (error) {
      console.error("Error in multi-role registration:", error);
      return res.status(500).json({ message: "حدث خطأ في التسجيل" });
    }
  });

  // Institution Request endpoint - Submit a request for admin approval
  app.post("/api/auth/institution-request", async (req: Request, res: Response) => {
    try {
      const { 
        institutionName, responsibleName, phone, email, whatsapp, 
        city, country, institutionType, studentsCount, notes 
      } = req.body;

      // Validate required fields
      if (!institutionName || !responsibleName || !phone || !email || !whatsapp || !city || !institutionType) {
        return res.status(400).json({ message: "يرجى إدخال جميع البيانات المطلوبة" });
      }

      // Check if email already has a pending request
      const existingRequests = await mongoStorage.getInstitutionRequests();
      const pendingRequest = existingRequests.find(
        (r: any) => r.email === email && r.status === 'pending'
      );

      if (pendingRequest) {
        return res.status(400).json({ 
          message: "يوجد طلب معلق بالفعل لهذا البريد الإلكتروني. سيتم التواصل معكم قريباً" 
        });
      }

      // Create institution request in MongoDB
      const institutionRequest = await mongoStorage.createInstitutionRequest({
        institutionName,
        responsibleName,
        phone,
        email,
        whatsapp,
        city,
        country: country || 'المملكة العربية السعودية',
        institutionType,
        studentsCount,
        notes,
        status: 'pending'
      });

      console.log(`New institution request submitted: ${institutionName} by ${responsibleName} (${email})`);

      // إرسال إشعار للأدمن
      notifyAdminInstitutionRequest(institutionName, responsibleName, email, phone).catch(() => {});

      return res.status(201).json({
        success: true,
        message: "تم إرسال طلبكم بنجاح. سيتم مراجعته والتواصل معكم خلال 24-48 ساعة",
        requestId: institutionRequest._id
      });
    } catch (error) {
      console.error("Error submitting institution request:", error);
      return res.status(500).json({ message: "حدث خطأ في إرسال الطلب" });
    }
  });

  // Get institution requests (Admin only)
  app.get("/api/admin/institution-requests", requireAdmin, async (req: Request, res: Response) => {
    try {
      const { status } = req.query;
      const requests = await mongoStorage.getInstitutionRequests(status as string);
      return res.json(requests);
    } catch (error) {
      console.error("Error fetching institution requests:", error);
      return res.status(500).json({ message: "خطأ في جلب الطلبات" });
    }
  });

  registerInstitutionRoutes(app, { requireAdmin: requireAdmin as any, verifyPhoneVerificationToken });
  registerQuestionFeedbackRoutes(app, requireAdmin as any);

  // Approve institution request (Admin only)
  app.post("/api/admin/institution-requests/:id/approve", requireAdmin, async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const { password } = req.body; // Admin can set initial password
      const adminId = (req as any).admin._id.toString();

      const request = await mongoStorage.getInstitutionRequestById(id);
      if (!request) {
        return res.status(404).json({ message: "الطلب غير موجود" });
      }

      if (request.status !== 'pending') {
        return res.status(400).json({ message: "هذا الطلب تمت معالجته مسبقاً" });
      }

      // Create institution admin user
      const hashedPassword = await bcrypt.hash(password || 'Institution123', 10);
      const today = new Date();

      let users = [];
      try {
        const data = fs.readFileSync("attached_assets/user.json", "utf-8");
        users = JSON.parse(data);
      } catch (error) {
        users = [];
      }

      const newUser = {
        id: users.length + 1,
        name: request.responsibleName,
        fullName: request.responsibleName,
        email: request.email,
        phone: request.phone,
        password: hashedPassword,
        role: 'institution_admin',
        institution: {
          id: Date.now(),
          name: request.institutionName,
          type: request.institutionType,
          city: request.city,
          country: request.country,
          createdAt: today.toISOString()
        },
        subscription: {
          type: "institution",
          status: "active",
          startDate: today.toISOString().split('T')[0],
          endDate: new Date(today.getTime() + 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
        },
        points: 0,
        level: 1,
        createdAt: today.toISOString()
      };

      users.push(newUser);
      fs.writeFileSync("attached_assets/user.json", JSON.stringify(users, null, 2));

      // Update request status
      await mongoStorage.approveInstitutionRequest(id, adminId);

      console.log(`Institution request approved: ${request.institutionName} - User created: ${request.email}`);

      return res.json({
        success: true,
        message: "تمت الموافقة على الطلب وإنشاء حساب المؤسسة",
        user: { email: request.email, name: request.responsibleName }
      });
    } catch (error) {
      console.error("Error approving institution request:", error);
      return res.status(500).json({ message: "خطأ في الموافقة على الطلب" });
    }
  });

  // Reject institution request (Admin only)
  app.post("/api/admin/institution-requests/:id/reject", requireAdmin, async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const { reason } = req.body;
      const adminId = (req as any).admin._id.toString();

      const request = await mongoStorage.getInstitutionRequestById(id);
      if (!request) {
        return res.status(404).json({ message: "الطلب غير موجود" });
      }

      if (request.status !== 'pending') {
        return res.status(400).json({ message: "هذا الطلب تمت معالجته مسبقاً" });
      }

      await mongoStorage.rejectInstitutionRequest(id, adminId, reason || 'لم يتم تحديد السبب');

      console.log(`Institution request rejected: ${request.institutionName}`);

      return res.json({
        success: true,
        message: "تم رفض الطلب"
      });
    } catch (error) {
      console.error("Error rejecting institution request:", error);
      return res.status(500).json({ message: "خطأ في رفض الطلب" });
    }
  });

  // Free account signup with Telegram verification
  app.post("/api/auth/signup-free", async (req: Request, res: Response) => {
    try {
      const { username, email, password } = req.body;

      if (!username || !email || !password) {
        return res.status(400).json({ message: "يرجى إدخال جميع البيانات المطلوبة" });
      }

      // Validate password (6+ digits only)
      if (password.length < 6 || !/^\d+$/.test(password)) {
        return res.status(400).json({ message: "كلمة المرور يجب أن تحتوي على 6 أرقام على الأقل" });
      }

      // Read existing users and pending registrations
      let users = [];
      let pendingUsers = [];

      try {
        const userData = fs.readFileSync("attached_assets/user.json", "utf-8");
        users = JSON.parse(userData);
      } catch (error) {
        users = [];
      }

      try {
        const pendingData = fs.readFileSync("attached_assets/pending_users.json", "utf-8");
        pendingUsers = JSON.parse(pendingData);
      } catch (error) {
        pendingUsers = [];
      }

      // Check if email already exists
      if (users.some((u: any) => u.email === email) || pendingUsers.some((u: any) => u.email === email)) {
        return res.status(400).json({ message: "البريد الإلكتروني مستخدم من قبل" });
      }

      const today = new Date();
      const trialEndDate = new Date(
        today.getTime() + TRIAL_CONFIG.TRIAL_DURATION_DAYS * 24 * 60 * 60 * 1000,
      );

      // Create pending user record
      const pendingUser = {
        id: Date.now(),
        username,
        email,
        password,
        status: "pending_verification",
        requestedAt: today.toISOString(),
        expiresAt: new Date(today.getTime() + 48 * 60 * 60 * 1000).toISOString(), // 48h to confirm
        trialDuration: TRIAL_CONFIG.TRIAL_DURATION_DAYS,
        trialEndDate: trialEndDate.toISOString(),
        subscription: {
          type: "free_trial",
          startDate: today.toISOString(),
          endDate: trialEndDate.toISOString(),
          verified: false
        }
      };

      // Add to pending users
      pendingUsers.push(pendingUser);

      // Ensure directory exists
      const filePath = "attached_assets/pending_users.json";
      fs.writeFileSync(filePath, JSON.stringify(pendingUsers, null, 2));

      // Log the registration request
      console.log(`New free account signup request: ${username} (${email})`);

      res.status(200).json({
        success: true,
        message: "تم إرسال طلبك للمراجعة. سيتم التواصل معك عبر البريد الإلكتروني خلال 24 ساعة",
        pendingId: pendingUser.id
      });

    } catch (error) {
      console.error("Error in free signup:", error);
      res.status(500).json({ message: "حدث خطأ أثناء إرسال الطلب" });
    }
  });

  // Approve/Reject pending account
  app.post("/api/auth/approve-account", async (req: Request, res: Response) => {
    try {
      const { pendingId, action, adminKey } = req.body; // adminKey for security

      if (!pendingId || !action) {
        return res.status(400).json({ message: "بيانات غير مكتملة" });
      }

      // Read pending users
      let pendingUsers = [];
      try {
        const pendingData = fs.readFileSync("attached_assets/pending_users.json", "utf-8");
        pendingUsers = JSON.parse(pendingData);
      } catch (error) {
        return res.status(404).json({ message: "لا توجد طلبات معلقة" });
      }

      const pendingUserIndex = pendingUsers.findIndex((u: any) => u.id.toString() === pendingId.toString());

      if (pendingUserIndex === -1) {
        return res.status(404).json({ message: "الطلب غير موجود" });
      }

      const pendingUser = pendingUsers[pendingUserIndex];

      if (action === "APPROVE") {
        // Create the user account
        let users = [];
        try {
          const userData = fs.readFileSync("attached_assets/user.json", "utf-8");
          users = JSON.parse(userData);
        } catch (error) {
          users = [];
        }

        const now = new Date();
        const trialEnd = new Date(
          now.getTime() + TRIAL_CONFIG.TRIAL_DURATION_DAYS * 24 * 60 * 60 * 1000,
        );

        const newUser = {
          id: users.length + 1,
          name: pendingUser.username,
          username: pendingUser.username,
          email: pendingUser.email,
          password: pendingUser.password,
          subscription: {
            type: "free_trial",
            startDate: now.toISOString(),
            endDate: trialEnd.toISOString(),
            verified: true,
            createdViaRequest: true
          },
          points: 150, // إضافية للحساب المطلوب
          level: 1,
          testsTaken: 0,
          averageScore: 0,
          folders: [],
          achievements: [],
          pointsHistory: [{
            points: 150,
            reason: "مكافأة الحساب المجاني المطلوب",
            date: now.toISOString()
          }],
          testHistory: [],
          savedQuestions: [],
          freeTrialData: {
            startDate: now.toISOString(),
            endDate: trialEnd.toISOString(),
            daysRemaining: TRIAL_CONFIG.TRIAL_DURATION_DAYS,
            isActive: true,
            requestApprovedAt: now.toISOString()
          }
        };

        users.push(newUser);
        fs.writeFileSync("attached_assets/user.json", JSON.stringify(users, null, 2));

        // Remove from pending
        pendingUsers.splice(pendingUserIndex, 1);
        fs.writeFileSync("attached_assets/pending_users.json", JSON.stringify(pendingUsers, null, 2));

        res.json({
          success: true,
          message: "تم تأكيد الحساب بنجاح",
          user: newUser
        });

      } else if (action === "REJECT") {
        // Remove from pending
        pendingUsers.splice(pendingUserIndex, 1);
        fs.writeFileSync("attached_assets/pending_users.json", JSON.stringify(pendingUsers, null, 2));

        res.json({
          success: true,
          message: "تم رفض الطلب"
        });
      } else {
        res.status(400).json({ message: "إجراء غير صحيح" });
      }

    } catch (error) {
      console.error("Error in account approval:", error);
      res.status(500).json({ message: "خطأ في معالجة الطلب" });
    }
  });

  // Check account status
  app.get("/api/auth/check-account/:email", async (req: Request, res: Response) => {
    try {
      const { email } = req.params;

      // Check in active users
      let users = [];
      try {
        const userData = fs.readFileSync("attached_assets/user.json", "utf-8");
        users = JSON.parse(userData);
      } catch (error) {
        users = [];
      }

      const activeUser = users.find((u: any) => u.email === email);
      if (activeUser) {
        return res.json({
          status: "active",
          accountType: activeUser.subscription?.type || "free",
          user: activeUser
        });
      }

      // Check in pending users
      let pendingUsers = [];
      try {
        const pendingData = fs.readFileSync("attached_assets/pending_users.json", "utf-8");
        pendingUsers = JSON.parse(pendingData);
      } catch (error) {
        pendingUsers = [];
      }

      const pendingUser = pendingUsers.find((u: any) => u.email === email);
      if (pendingUser) {
        return res.json({
          status: "pending_verification",
          requestedAt: pendingUser.requestedAt,
          expiresAt: pendingUser.expiresAt
        });
      }

      res.json({
        status: "not_found",
        message: "الحساب غير موجود"
      });

    } catch (error) {
      console.error("Error checking account status:", error);
      res.status(500).json({ message: "خطأ في فحص حالة الحساب" });
    }
  });

  app.post("/api/diagnostics/client-error", (req: Request, res: Response) => {
    const clientAddress = getClientIp(req);
    if (!allowClientTechnicalReport(clientAddress)) {
      return res.status(202).json({ accepted: false });
    }

    const rawType = String(req.body?.errorName || req.body?.kind || "BrowserError");
    const errorName = /^[A-Za-z][A-Za-z0-9_. -]{0,48}$/.test(rawType)
      ? rawType
      : "BrowserError";
    const pathName = String(req.body?.path || "/").split("?")[0].slice(0, 140);
    const message = String(req.body?.message || "").slice(0, 300);
    void notifyTechnicalFailure({
      source: "browser",
      path: pathName,
      errorName,
      message,
    });
    return res.status(202).json({ accepted: true });
  });

  // Logout route
  app.post("/api/auth/logout", async (req: Request, res: Response) => {
    try {
      req.session.destroy((err) => {
        if (err) {
          console.error("Error destroying session:", err);
          return res.status(500).json({ message: "Failed to logout" });
        }
        // Keep these names in sync with the session configuration. Clearing
        // only connect.sid left the real persistent cookie in the browser.
        res.clearCookie("__Host-qodratak.sid", { path: "/" });
        res.clearCookie("qodratak.sid", { path: "/" });
        res.clearCookie("connect.sid", { path: "/" });
        res.json({ message: "تم تسجيل الخروج بنجاح" });
      });
    } catch (error) {
      console.error("Logout error:", error);
      res.status(500).json({ message: "فشل في تسجيل الخروج" });
    }
  });

  // Legacy endpoint retained only to return an explicit failure. Browser-stored
  // identifiers must never be enough to recreate an authenticated session.
  app.all("/api/auth/restore-session", (_req: Request, res: Response) => {
    res.status(410).json({ message: "استعادة الجلسة من المتصفح لم تعد مدعومة. سجّل الدخول مرة أخرى." });
  });

  // Get user by ID
  app.get("/api/users/:id", async (req: Request, res: Response) => {
    try {
      const userId = parseInt(req.params.id);

      if (isNaN(userId)) {
        return res.status(400).json({ message: "Invalid user ID" });
      }

      const user = await storage.getUser(userId);
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }

      return res.json(user);
    } catch (error) {
      console.error("Error fetching user:", error);
      return res.status(500).json({ message: "Error fetching user" });
    }
  });

  // Update user points - Protected by RBAC
  app.patch("/api/users/:id/points", requireAuth, requirePermission(permissions.USERS_EDIT), async (req: Request, res: Response) => {
    try {
      const { points, reason } = req.body;
      const email = req.params.id;

      const users = JSON.parse(fs.readFileSync("attached_assets/user.json", "utf-8"));
      const userIndex = users.findIndex((u: any) => u.email === email);

      if (userIndex === -1) {
        return res.status(404).json({ message: "User not found" });
      }

      const user = users[userIndex];
      user.points = (user.points || 0) + points;

      // Update level based on points
      if (user.points >= 10000) user.level = 5;
      else if (user.points >= 6000) user.level = 4;
      else if (user.points >= 3000) user.level = 3;
      else if (user.points >= 1000) user.level = 2;
      else user.level = 1;

      // Add to points history
      if (!user.pointsHistory) user.pointsHistory = [];
      user.pointsHistory.push({
        points,
        reason,
        date: new Date().toISOString()
      });

      users[userIndex] = user;
      fs.writeFileSync("attached_assets/user.json", JSON.stringify(users, null, 2));

      res.status(200).json(user);
    } catch (error) {
      console.error("Error updating user points:", error);
      return res.status(500).json({ message: "Error updating user points" });
    }
  });

  // Folder routes - Using MongoDB storage - Protected by RBAC with ownership check
  app.get("/api/folders/user/:userId", requireAuth, requireOwnership('userId'), async (req: Request, res: Response) => {
    try {
      const userId = parseInt(req.params.userId);
      if (isNaN(userId)) {
        return res.status(400).json({ message: "Invalid user ID" });
      }

      const folders = await mongoStorage.getFoldersByUser(userId);
      res.json(folders);
    } catch (error) {
      console.error("Error getting user folders:", error);
      res.status(500).json({ message: "Error getting user folders" });
    }
  });

  // Add endpoint for generic folder route (fallback) - Protected by RBAC
  app.get("/api/folders/user", requireAuth, async (req: Request, res: Response) => {
    try {
      const sessionUserId = (req.session as any)?.userId;

      if (!sessionUserId) {
        return res.status(401).json({ message: "User not authenticated" });
      }

      const folders = await mongoStorage.getFoldersByUser(sessionUserId);
      res.json(folders);
    } catch (error) {
      console.error("Error getting user folders:", error);
      res.status(500).json({ message: "Error getting user folders" });
    }
  });

  // Auto-create mistakes folder after any test — creates folder + adds wrong question IDs in one call
  app.post("/api/folders/auto-mistakes", requireAuth, async (req: Request, res: Response) => {
    try {
      const sessionUserId = (req.session as any)?.userId;
      if (!sessionUserId) return res.status(401).json({ message: "يجب تسجيل الدخول أولاً" });

      const { testName, testType, wrongQuestionIds } = req.body;
      if (!Array.isArray(wrongQuestionIds) || wrongQuestionIds.length === 0) {
        return res.json({ success: false, message: "لا توجد أخطاء لحفظها" });
      }

      const uniqueIds: number[] = Array.from(new Set(wrongQuestionIds.map(Number).filter(n => !isNaN(n))));
      if (uniqueIds.length === 0) return res.json({ success: false, message: "معرّفات الأسئلة غير صالحة" });

      const examDate = new Date().toLocaleDateString('ar-SA', { year: 'numeric', month: 'short', day: 'numeric' });
      const folderName = testName
        ? `أخطاء ${testName} - ${examDate}`
        : `أخطاء ${testType || 'اختبار'} - ${examDate}`;

      const folder = await mongoStorage.createFolder({
        userId: String(sessionUserId),
        name: folderName,
        description: `أسئلة أخطأت فيها — ${examDate}`,
        color: '#ef4444',
        icon: '📝',
      });

      const result = await mongoStorage.addQuestionsToFolderBulk(String((folder as any)._id), uniqueIds);
      console.log(`📁 مجلد أخطاء أُنشئ تلقائياً: "${folderName}" — ${result.added} سؤال للمستخدم ${sessionUserId}`);
      res.json({ success: true, folder, added: result.added });
    } catch (error) {
      console.error("Error auto-creating mistakes folder:", error);
      res.status(500).json({ message: "خطأ في إنشاء مجلد الأخطاء" });
    }
  });

  // Create folder - Protected by RBAC
  app.post("/api/folders", requireAuth, requirePermission(permissions.FOLDERS_CREATE), async (req: Request, res: Response) => {
    try {
      const sessionUserId = (req.session as any)?.userId;
      const folder = req.body;

      if (!sessionUserId || !folder.name) {
        return res.status(400).json({ message: "User ID and folder name are required" });
      }

      const newFolder = await mongoStorage.createFolder({
        userId: sessionUserId,
        name: folder.name,
        description: folder.description,
        color: folder.color || "#4f46e5",
        icon: folder.icon || "folder",
        isDefault: folder.isDefault || false
      });

      res.status(201).json(newFolder);
    } catch (error) {
      console.error("Error creating folder:", error);
      res.status(500).json({ message: "Error creating folder" });
    }
  });

  // Get specific folder
  app.get("/api/folders/:id", async (req: Request, res: Response) => {
    try {
      const folderId = req.params.id;

      console.log(`📁 Fetching folder with ID: ${folderId}`);
      const folder = await mongoStorage.getFolderById(folderId);

      if (!folder) {
        console.error(`❌ Folder not found: ${folderId}`);
        return res.status(404).json({ message: "Folder not found" });
      }

      console.log(`✅ Folder found:`, folder);
      res.json(folder);
    } catch (error) {
      console.error("Error getting folder:", error);
      res.status(500).json({ message: "Error getting folder" });
    }
  });

  // Get folder questions
  app.get("/api/folders/:id/questions", async (req: Request, res: Response) => {
    try {
      const folderId = req.params.id;
      console.log(`📂 Fetching questions for folder: ${folderId}`);

      // Get question IDs from MongoDB
      const folderQuestionIds = await mongoStorage.getQuestionIdsInFolder(folderId);
      console.log(`📂 Found ${folderQuestionIds.length} question IDs in folder:`, folderQuestionIds);

      if (folderQuestionIds.length === 0) {
        return res.json([]);
      }

      // Get actual questions from in-memory storage
      const allQuestions = await storage.getAllQuestions();
      console.log(`📂 Total questions in storage: ${allQuestions.length}`);

      // Match by converting both to numbers for comparison
      const questions = allQuestions.filter(q => {
        const matches = folderQuestionIds.some(fqId => Number(fqId) === Number(q.id));
        return matches;
      });

      console.log(`📂 Matched ${questions.length} questions`);
      res.json(questions);
    } catch (error) {
      console.error("Error getting folder questions:", error);
      res.status(500).json({ message: "Error getting folder questions" });
    }
  });

  // Add question to folder - Protected by RBAC
  app.post("/api/folders/:id/questions", requireAuth, requirePermission(permissions.FOLDERS_EDIT), async (req: Request, res: Response) => {
    try {
      const folderId = req.params.id;
      const { questionId } = req.body;

      if (!questionId) {
        return res.status(400).json({ message: "Question ID is required" });
      }

      await mongoStorage.addQuestionToFolder({ folderId, questionId });
      res.json({ success: true, message: "Question added to folder successfully" });
    } catch (error) {
      console.error("Error adding question to folder:", error);
      res.status(500).json({ message: "Error adding question to folder" });
    }
  });

  app.delete("/api/folders/:id", requireAuth, requirePermission(permissions.FOLDERS_DELETE), async (req: Request, res: Response) => {
    try {
      const folderId = req.params.id;

      const deleted = await mongoStorage.deleteFolder(folderId);
      if (deleted) {
        res.status(200).json({ success: true, message: "Folder deleted successfully" });
      } else {
        res.status(404).json({ message: "Folder not found" });
      }
    } catch (error) {
      console.error("Error deleting folder:", error);
      res.status(500).json({ message: "Error deleting folder" });
    }
  });

  // Folder questions routes (alternative route pattern)
  app.get("/api/folders/:folderId/questions", async (req: Request, res: Response) => {
    try {
      const folderId = req.params.folderId;

      // Get question IDs from MongoDB
      const folderQuestionIds = await mongoStorage.getQuestionIdsInFolder(folderId);

      if (folderQuestionIds.length === 0) {
        return res.json([]);
      }

      // Get actual questions from in-memory storage
      const allQuestions = await storage.getAllQuestions();
      const questions = allQuestions.filter(q => folderQuestionIds.includes(q.id));

      res.json(questions);
    } catch (error) {
      console.error("Error getting folder questions:", error);
      res.status(500).json({ message: "Error getting folder questions" });
    }
  });

  app.post("/api/folders/:folderId/questions", requireAuth, requirePermission(permissions.FOLDERS_EDIT), async (req: Request, res: Response) => {
    try {
      const folderId = req.params.folderId;

      const { questionId } = req.body;
      if (!questionId) {
        return res.status(400).json({ message: "Question ID is required" });
      }

      const folderQuestion = {
        folderId,
        questionId,
        notes: req.body.notes
      };

      const newFolderQuestion = await mongoStorage.addQuestionToFolder(folderQuestion);
      res.status(201).json(newFolderQuestion);
    } catch (error) {
      console.error("Error adding question to folder:", error);
      res.status(500).json({ message: "Error adding question to folder" });
    }
  });

  app.delete("/api/folders/:folderId/questions/:questionId", requireAuth, requirePermission(permissions.FOLDERS_EDIT), async (req: Request, res: Response) => {
    try {
      const folderId = req.params.folderId;
      const questionId = parseInt(req.params.questionId);

      if (!folderId || isNaN(questionId)) {
        return res.status(400).json({ message: "Invalid folder or question ID" });
      }

      const deleted = await mongoStorage.removeQuestionFromFolder(folderId, questionId);
      if (deleted) {
        res.status(204).send();
      } else {
        res.status(404).json({ message: "Question not found in folder" });
      }
    } catch (error) {
      console.error("Error removing question from folder:", error);
      res.status(500).json({ message: "Error removing question from folder" });
    }
  });

  app.post("/api/folders/:folderId/questions/bulk", requireAuth, requirePermission(permissions.FOLDERS_EDIT), async (req: Request, res: Response) => {
    try {
      const folderId = req.params.folderId;
      if (!folderId) {
        return res.status(400).json({ message: "Invalid folder ID" });
      }

      const { questionIds } = req.body;

      if (!Array.isArray(questionIds)) {
        return res.status(400).json({ message: "Question IDs must be an array" });
      }

      if (questionIds.length === 0) {
        return res.status(400).json({ message: "Question IDs array cannot be empty" });
      }

      if (questionIds.length > 1000) {
        return res.status(400).json({ message: "Cannot add more than 1000 questions at once" });
      }

      if (!questionIds.every(id => typeof id === 'number' && Number.isInteger(id) && id > 0)) {
        return res.status(400).json({ message: "All question IDs must be positive integers" });
      }

      const uniqueQuestionIds = Array.from(new Set(questionIds));

      const result = await mongoStorage.addQuestionsToFolderBulk(folderId, uniqueQuestionIds);

      res.status(201).json({
        success: true,
        added: result.added,
        skipped: result.skipped,
        total: result.total,
        message: result.added > 0
          ? `تم إضافة ${result.added} سؤال إلى المجلد${result.skipped > 0 ? ` (تم تجاوز ${result.skipped} سؤال موجود مسبقاً)` : ''}`
          : `جميع الأسئلة موجودة مسبقاً في المجلد`
      });
    } catch (error) {
      console.error("Error adding questions to folder (bulk):", error);
      res.status(500).json({ message: "Error adding questions to folder" });
    }
  });

  // Download APK file
  app.get("/app/qudratak-app.apk", async (req: Request, res: Response) => {
    try {
      const apkPath = path.resolve(process.cwd(), "public/app/qudratak-app.apk");

      if (!fs.existsSync(apkPath)) {
        // إنشاء ملف APK إذا لم يكن موجوداً
        exec('node server/create-real-apk.js', (error: any) => {
          if (error) {
            console.error('Error creating APK:', error);
          }
        });

        return res.status(404).json({ message: "APK file not found. Please try again in a moment." });
      }

      // إعداد headers للتحميل
      res.setHeader('Content-Type', 'application/vnd.android.package-archive');
      res.setHeader('Content-Disposition', 'attachment; filename="qudratak-app-v2.1.0.apk"');
      res.setHeader('Cache-Control', 'no-cache');

      // إرسال الملف
      const fileStream = fs.createReadStream(apkPath);
      fileStream.pipe(res);

    } catch (error) {
      console.error("Error serving APK file:", error);
      res.status(500).json({ message: "Error downloading APK file" });
    }
  });

  // Device trial management endpoints
  app.post("/api/device-trial/start", async (req: Request, res: Response) => {
    try {
      const { deviceId, userId } = req.body;

      if (!deviceId) {
        return res.status(400).json({ message: "Device ID is required" });
      }

      // Check if device already used trial
      const deviceTrials = readDeviceTrials();

      const existingTrial = deviceTrials.find((trial: any) => trial.deviceId === deviceId);

      if (existingTrial) {
        return res.status(400).json({
          message: "This device has already used its trial",
          trialUsed: true,
          trialEndDate: existingTrial.trialEndDate
        });
      }

      // Create new trial
      const startDate = new Date();
      const endDate = new Date();
      endDate.setTime(
        startDate.getTime() + TRIAL_CONFIG.TRIAL_DURATION_DAYS * 24 * 60 * 60 * 1000,
      );

      const newTrial = {
        id: Date.now(),
        deviceId,
        userId: userId || null,
        trialStartDate: startDate.toISOString(),
        trialEndDate: endDate.toISOString(),
        isActive: true,
        createdAt: new Date().toISOString()
      };

      deviceTrials.push(newTrial);

      writeDeviceTrials(deviceTrials);

      res.json({
        success: true,
        trial: newTrial,
        message: "3-day trial started successfully"
      });

    } catch (error) {
      console.error("Error starting device trial:", error);
      res.status(500).json({ message: "Error starting device trial" });
    }
  });

  app.get("/api/device-trial/status/:deviceId", async (req: Request, res: Response) => {
    try {
      const { deviceId } = req.params;

      const deviceTrials = readDeviceTrials();

      const trial = deviceTrials.find((trial: any) => trial.deviceId === deviceId);

      if (!trial) {
        return res.json({
          trialAvailable: true,
          trialUsed: false,
          message: "3-day trial available for this device"
        });
      }

      const now = new Date();
      const endDate = new Date(trial.trialEndDate);
      const isExpired = now > endDate;

      res.json({
        trialAvailable: false,
        trialUsed: true,
        trialExpired: isExpired,
        trialStartDate: trial.trialStartDate,
        trialEndDate: trial.trialEndDate,
        daysRemaining: isExpired ? 0 : Math.ceil((endDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
      });

    } catch (error) {
      console.error("Error checking device trial status:", error);
      res.status(500).json({ message: "Error checking device trial status" });
    }
  });

  // Subscription management endpoints
  app.post("/api/subscription/create", requireAuth, async (req: Request, res: Response) => {
    res.status(410).json({ message: "مسار إنشاء الاشتراك القديم معطل. ابدأ الدفع من بوابة الاشتراك الآمنة." });
    return;
    try {
      const { userId, type, duration, paymentMethod, transactionId, price } = req.body;
      const primaryPlan = await getPrimarySubscriptionPlan();

      const startDate = new Date();
      const endDate = new Date(startDate);
      endDate.setDate(endDate.getDate() + primaryPlan.durationDays);

      const subscription = {
        id: Date.now(),
        userId,
        type: primaryPlan.type,
        status: 'active',
        startDate: startDate.toISOString(),
        endDate: endDate.toISOString(),
        autoRenew: false,
        paymentMethod,
        transactionId,
        price: primaryPlan.priceSar,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      // Save subscription
      const filePath = path.join(process.cwd(), 'artifacts/api-server/server/data/subscriptions.json');
      let subscriptions = [];

      try {
        const data = fs.readFileSync(filePath, 'utf8');
        subscriptions = JSON.parse(data);
      } catch (error) {
        subscriptions = [];
      }

      subscriptions.push(subscription);

      // Ensure directory exists
      const dirPath = path.dirname(filePath);
      if (!fs.existsSync(dirPath)) {
        fs.mkdirSync(dirPath, { recursive: true });
      }

      fs.writeFileSync(filePath, JSON.stringify(subscriptions, null, 2));

      // Create countdown timer
      const timer = {
        id: Date.now() + 1,
        userId,
        subscriptionId: subscription.id,
        endDate: endDate.toISOString(),
        isActive: true,
        notificationSent: false,
        daysRemaining: Math.ceil((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24)),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      // Save timer
      const timerPath = path.join(process.cwd(), 'artifacts/api-server/server/data/countdown_timers.json');
      let timers = [];

      try {
        const timerData = fs.readFileSync(timerPath, 'utf8');
        timers = JSON.parse(timerData);
      } catch (error) {
        timers = [];
      }

      timers.push(timer);
      fs.writeFileSync(timerPath, JSON.stringify(timers, null, 2));

      res.json({
        success: true,
        subscription,
        timer,
        message: "Subscription created successfully"
      });

    } catch (error) {
      console.error("Error creating subscription:", error);
      res.status(500).json({ message: "Error creating subscription" });
    }
  });

  app.get("/api/subscription/user/:userId", async (req: Request, res: Response) => {
    try {
      const userId = parseInt(req.params.userId);

      const filePath = path.join(process.cwd(), 'artifacts/api-server/server/data/subscriptions.json');
      let subscriptions = [];

      try {
        const data = fs.readFileSync(filePath, 'utf8');
        subscriptions = JSON.parse(data);
      } catch (error) {
        subscriptions = [];
      }

      const userSubscriptions = subscriptions
        .filter((sub: any) => sub.userId === userId)
        .sort((a: any, b: any) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

      res.json(userSubscriptions);

    } catch (error) {
      console.error("Error fetching user subscriptions:", error);
      res.status(500).json({ message: "Error fetching user subscriptions" });
    }
  });

  // Student reports are handled by registerQuestionFeedbackRoutes above.
  // They remain manual-review records and never spend AI tokens on submission.

  // Admin: Get question reports
  app.get('/api/admin/question-reports', requireAdmin, async (req: Request, res: Response) => {
    try {
      const { QuestionReport } = await import('./mongodb/models');
      const status = req.query.status as string | undefined;
      const filter: any = {};
      if (status && status !== 'all') filter.status = status;
      const reports = await QuestionReport.find(filter).sort({ createdAt: -1 }).limit(100);
      res.json(reports);
    } catch (e) {
      res.status(500).json({ error: 'فشل في جلب البلاغات' });
    }
  });

  // Admin: Update question report (approve/dismiss/fix)
  app.patch('/api/admin/question-reports/:id', requireAdmin, async (req: Request, res: Response) => {
    try {
      const { QuestionReport } = await import('./mongodb/models');
      const { status, adminNote, fixedQuestion, correctOptionIndex, applyFix } = req.body;
      const update: any = { reviewedAt: new Date() };
      if (status) update.status = status;
      if (adminNote !== undefined) update.adminNote = adminNote;
      if (fixedQuestion !== undefined) update.fixedQuestion = fixedQuestion;

      const report = await QuestionReport.findByIdAndUpdate(req.params.id, update, { new: true });

      // If applyFix: update the actual question in MongoDB
      if (applyFix && correctOptionIndex !== undefined && report) {
        try {
          const { Question } = await import('./mongodb/models');
          await Question.findOneAndUpdate({ id: report.questionId }, { correctOptionIndex: Number(correctOptionIndex) });
        } catch (fixErr) {
          console.warn('Failed to apply question fix:', fixErr);
        }
      }

      res.json(report);
    } catch (e) {
      res.status(500).json({ error: 'فشل في تحديث البلاغ' });
    }
  });

  // Get logged-in user's subscription history from MongoDB
  app.get("/api/user/my-subscriptions", async (req: Request, res: Response) => {
    try {
      const userId = (req.session as any)?.userId;
      if (!userId) return res.status(401).json([]);
      const { Subscription } = await import('./mongodb/models');
      const candidates = subscriptionIdentityCandidates(
        userId,
        (req.session as any)?.userEmail,
      );
      const subs = await Subscription.find({ userId: { $in: candidates } })
        .sort({ createdAt: -1 })
        .limit(20)
        .lean();
      res.json(subs.map((subscription: any) => ({
        ...subscription,
        invoiceNumber: `QDR-${new Date(subscription.createdAt).getFullYear()}-${String(subscription._id).slice(-8).toUpperCase()}`,
        currency: 'SAR',
      })));
    } catch (e) {
      console.error('my-subscriptions error:', e);
      res.status(500).json([]);
    }
  });

  // Get current user (for auth purposes)
  app.get("/api/user", async (req: Request, res: Response) => {
    try {
      // Check if user has active session
      const sessionUserId = (req.session as any)?.userId;
      const sessionEmail = (req.session as any)?.userEmail;

      if (!sessionUserId) {
        return res.status(401).json(null);
      }

      const userId = sessionUserId;

      // MongoDB is the primary source for current sessions. The legacy JSON
      // file is optional and is only used for accounts created by the old flow.
      let user: any = null;
      if (mongoose.connection.readyState === 1) try {
        const { User } = await import('./mongodb/models');
        const mongoUser = mongoose.Types.ObjectId.isValid(String(userId))
          ? await User.findById(userId)
          : sessionEmail
            ? await User.findOne({ email: sessionEmail })
            : null;
        if (mongoUser) {
          const activeSubscription = await findActiveMongoSubscription(
            mongoUser._id,
            mongoUser.email,
          );
          user = {
            id: mongoUser._id.toString(),
            name: mongoUser.fullName || mongoUser.username,
            fullName: mongoUser.fullName || mongoUser.username,
            username: mongoUser.username,
            email: mongoUser.email,
            phone: mongoUser.phone,
            role: mongoUser.role || 'student',
            subscription: activeSubscription ? {
              id: activeSubscription._id.toString(),
              type: activeSubscription.type,
              status: activeSubscription.status,
              startDate: activeSubscription.startDate.toISOString(),
              endDate: activeSubscription.endDate.toISOString(),
              price: activeSubscription.price,
              paymentMethod: activeSubscription.paymentMethod,
            } : ((mongoUser as any).subscription || { type: 'free', status: 'active' }),
            points: (mongoUser as any).points || 0,
            level: (mongoUser as any).level || 1,
            devices: (mongoUser as any).devices || [],
          };
        }
      } catch (mongoError) {
        console.warn('MongoDB current-user lookup unavailable:', mongoError);
      }

      if (!user) {
        try {
          const userFilePath = 'attached_assets/user.json';
          if (fs.existsSync(userFilePath)) {
            const users = JSON.parse(fs.readFileSync(userFilePath, "utf8"));
            user = users.find((u: any) => u.id === userId || String(u.id) === String(userId));
          }
        } catch (fileError) {
          console.warn('Legacy user file lookup unavailable:', fileError);
        }
      }

      if (!user && process.env.NODE_ENV !== 'production') {
        user = developmentDemoUsers().find((candidate) => String(candidate.id) === String(userId)) || null;
      }

      if (!user) {
        // Session exists but user not found - clear session
        req.session.destroy((err) => {
          if (err) console.error('Session destroy error:', err);
        });
        return res.status(401).json(null);
      }

      // Get user's real points from leaderboard (totalPoints reflects actual accumulated points)
      let realPoints = user.points || 50;
      let testsCount = 0;
      let averageScore = 0;

      try {
        const leaderboardEntry = await storage.getUserRank(userId);
        if (leaderboardEntry && leaderboardEntry.totalPoints !== undefined) {
          realPoints = leaderboardEntry.totalPoints;
          testsCount = leaderboardEntry.totalTests || 0;
          averageScore = leaderboardEntry.averageScore || 0;
        }
      } catch (error) {
        console.log('Could not fetch leaderboard points, using user.points as fallback');
      }

      // Return user with subscription info - preserve original subscription type
      const userData = {
        id: user.id,
        username: user.name,
        name: user.name,
        email: user.email,
        role: user.role || (req.session as any)?.userRole || 'student',
        points: realPoints,
        level: user.level || 1,
        testsTaken: testsCount,
        averageScore: averageScore,
        bio: user.bio || '',
        avatarUrl: user.avatarUrl || null,
        academicTrack: user.academicTrack || null,
        gradeLevel: user.gradeLevel || null,
        studyGoal: user.studyGoal || null,
        subscription: {
          ...user.subscription,
          // Ensure the subscription type is preserved exactly as stored
          type: user.subscription.type
        }
      };

      return res.json(userData);
    } catch (error) {
      console.error("Error fetching current user:", error);
      res.status(500).json({ message: "Error fetching current user" });
    }
  });

  // Time Management API Routes

  // Task routes
  app.get("/api/tasks/:userId", async (req: Request, res: Response) => {
    try {
      const userId = parseInt(req.params.userId);
      const tasks = await storage.getTasks(userId);
      res.json(tasks);
    } catch (error) {
      console.error("Error fetching tasks:", error);
      res.status(500).json({ message: "Error fetching tasks" });
    }
  });

  app.post("/api/tasks", async (req: Request, res: Response) => {
    try {
      const task = await storage.createTask(req.body);
      res.status(201).json(task);
    } catch (error) {
      console.error("Error creating task:", error);
      res.status(500).json({ message: "Error creating task" });
    }
  });

  app.patch("/api/tasks/:id", async (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id);
      const task = await storage.updateTask(id, req.body);
      res.json(task);
    } catch (error) {
      console.error("Error updating task:", error);
      res.status(500).json({ message: "Error updating task" });
    }
  });

  app.delete("/api/tasks/:id", async (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id);
      const deleted = await storage.deleteTask(id);
      res.json({ success: deleted });
    } catch (error) {
      console.error("Error deleting task:", error);
      res.status(500).json({ message: "Error deleting task" });
    }
  });

  // Habit routes
  app.get("/api/habits/:userId", async (req: Request, res: Response) => {
    try {
      const userId = parseInt(req.params.userId);
      const habits = await storage.getHabits(userId);
      res.json(habits);
    } catch (error) {
      console.error("Error fetching habits:", error);
      res.status(500).json({ message: "Error fetching habits" });
    }
  });

  app.post("/api/habits", async (req: Request, res: Response) => {
    try {
      const habit = await storage.createHabit(req.body);
      res.status(201).json(habit);
    } catch (error) {
      console.error("Error creating habit:", error);
      res.status(500).json({ message: "Error creating habit" });
    }
  });

  app.post("/api/habit-logs", async (req: Request, res: Response) => {
    try {
      const habitLog = await storage.createHabitLog(req.body);
      res.status(201).json(habitLog);
    } catch (error) {
      console.error("Error creating habit log:", error);
      res.status(500).json({ message: "Error creating habit log" });
    }
  });

  // Project routes
  app.get("/api/projects/:userId", async (req: Request, res: Response) => {
    try {
      const userId = parseInt(req.params.userId);
      const projects = await storage.getProjects(userId);
      res.json(projects);
    } catch (error) {
      console.error("Error fetching projects:", error);
      res.status(500).json({ message: "Error fetching projects" });
    }
  });

  app.post("/api/projects", async (req: Request, res: Response) => {
    try {
      const project = await storage.createProject(req.body);
      res.status(201).json(project);
    } catch (error) {
      console.error("Error creating project:", error);
      res.status(500).json({ message: "Error creating project" });
    }
  });

  // Pomodoro session routes
  app.post("/api/pomodoro-sessions", async (req: Request, res: Response) => {
    try {
      const session = await storage.createPomodoroSession(req.body);
      res.status(201).json(session);
    } catch (error) {
      console.error("Error creating pomodoro session:", error);
      res.status(500).json({ message: "Error creating pomodoro session" });
    }
  });

  app.get("/api/pomodoro-sessions/:userId", async (req: Request, res: Response) => {
    try {
      const userId = parseInt(req.params.userId);
      const date = req.query.date ? new Date(req.query.date as string) : undefined;
      const sessions = await storage.getPomodoroSessions(userId, date);
      res.json(sessions);
    } catch (error) {
      console.error("Error fetching pomodoro sessions:", error);
      res.status(500).json({ message: "Error fetching pomodoro sessions" });
    }
  });

  // API endpoint for sending email OTP
  app.post("/api/send-email-otp", async (req: Request, res: Response) => {
    try {
      const { email, otp } = req.body;
      if (!email || !otp) return res.status(400).json({ error: "Email and OTP are required" });
      const sent = await sendOTPEmail(email, '', otp);
      if (sent) {
        res.json({ success: true, message: "تم إرسال رمز التحقق بنجاح" });
      } else {
        res.status(500).json({ error: "فشل في إرسال البريد الإلكتروني" });
      }
    } catch (error: any) {
      console.error('Send email OTP error:', error);
      res.status(500).json({ error: "فشل في إرسال البريد الإلكتروني", details: error.message });
    }
  });

  // Admin: send test email
  app.post("/api/admin/send-test-email", requireAdmin, async (req: Request, res: Response) => {
    try {
      const { to } = req.body;
      if (!to) return res.status(400).json({ error: "يرجى تحديد البريد المستهدف" });
      const sent = await sendTestEmail(to);
      if (sent) {
        res.json({ success: true, message: `تم إرسال البريد التجريبي إلى ${to}` });
      } else {
        res.status(500).json({ error: "فشل في إرسال البريد التجريبي" });
      }
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Subscription and device trial routes
  app.post("/api/subscription/status", async (req: Request, res: Response) => {
    try {
      const { deviceId } = req.body;
      const sessionUserId = (req.session as any)?.userId;
      const sessionEmail = (req.session as any)?.userEmail;
      const userId = sessionUserId || null;

      if (!deviceId) {
        return res.status(400).json({ message: "Device ID is required" });
      }

      let hasActiveSubscription = false;
      let subscriptionType = 'Free';
      let subscriptionEndDate = null;
      let isUserSubscribed = false;
      let isTrialActive = false;
      let trialEndDate = null;
      let hasUsedTrial = false;
      let daysRemaining = 0;

      // Check user subscription first (if userId is provided)
      if (userId) {
        try {
          const mongoSubscription = await findActiveMongoSubscription(userId, sessionEmail);
          if (mongoSubscription) {
            hasActiveSubscription = true;
            subscriptionType = mongoSubscription.type;
            subscriptionEndDate = mongoSubscription.endDate;
            isUserSubscribed = true;
          }
        } catch (error) {
          console.error("Error reading MongoDB subscription:", error);
        }

        if (!isUserSubscribed) try {
          const users = JSON.parse(fs.readFileSync("attached_assets/user.json", "utf-8"));
          const user = users.find((u: any) => String(u.id) === String(userId));

          if (user && user.subscription) {
            const now = new Date();
            const endDate = new Date(user.subscription.endDate);
            const isLegacyTrial =
              user.subscription.type === 'free_trial' ||
              user.subscription.type === 'trial';

            if (isLegacyTrial) {
              hasUsedTrial = true;
              if (Number.isFinite(endDate.getTime()) && now < endDate) {
                isTrialActive = true;
                trialEndDate = endDate;
                subscriptionType = 'free_trial';
                isUserSubscribed = true;
              }
            } else if (now < endDate) {
              const validPremiumTypes = ['Pro', 'Pro Life', 'Pro Life Plus', 'Pro Live'];
              if (validPremiumTypes.includes(user.subscription.type)) {
                hasActiveSubscription = true;
                subscriptionType = user.subscription.type;
                subscriptionEndDate = endDate;
                isUserSubscribed = true;
              }
            }
          }
        } catch (error) {
          console.error("Error reading user data:", error);
        }

        if (!hasActiveSubscription && !isTrialActive) {
          const accountAccess = await ensureStudentAccountTrial(userId, sessionEmail);
          if (accountAccess) {
            hasUsedTrial = accountAccess.trialUsed;
            if (!accountAccess.paid && accountAccess.active && accountAccess.trialEndDate) {
              isTrialActive = true;
              trialEndDate = accountAccess.trialEndDate;
              subscriptionType = 'free_trial';
              isUserSubscribed = true;
            }
          } else if ((req.session as any)?.userRole === 'student') {
            hasUsedTrial = true;
          }
        }
      }

      // Device trials are for signed-out visitors only. Authenticated student
      if (userId) {
        const institutionAccess = await ensureStudentAccountTrial(userId, sessionEmail);
        if (institutionAccess?.user?.institutionId) {
          hasUsedTrial = true;
          hasActiveSubscription = institutionAccess.paid;
          isTrialActive = !institutionAccess.paid && institutionAccess.active;
          trialEndDate = institutionAccess.trialEndDate;
          subscriptionEndDate = institutionAccess.paid ? institutionAccess.endDate : null;
          if (!institutionAccess.paid) subscriptionType = institutionAccess.active ? 'free_trial' : 'free';
          isUserSubscribed = institutionAccess.active;
        }
      }
      // The institutional ledger overrides legacy JSON trial mirrors.
      // Device trials are for signed-out visitors only. Authenticated student
      // trials are bound to the account so changing devices cannot restart them.
      if (!userId && !isUserSubscribed) {
        try {
          const deviceTrials = readDeviceTrials();

          let deviceTrial = deviceTrials.find((trial: any) => trial.deviceId === deviceId);
          const now = new Date();

          if (!deviceTrial) {
            // Auto-start trial for new devices
            const trialEndDate = new Date(
              now.getTime() + TRIAL_CONFIG.TRIAL_DURATION_DAYS * 24 * 60 * 60 * 1000,
            );
            deviceTrial = {
              deviceId,
              trialStartDate: now.toISOString(),
              trialEndDate: trialEndDate.toISOString(),
              isActive: true,
              createdAt: now.toISOString()
            };
            deviceTrials.push(deviceTrial);
            writeDeviceTrials(deviceTrials);
          }

          if (deviceTrial) {
            hasUsedTrial = true;
            const endDate = new Date(deviceTrial.trialEndDate);

            if (now < endDate && deviceTrial.isActive) {
              isTrialActive = true;
              trialEndDate = endDate;
              subscriptionType = 'Pro';
              daysRemaining = Math.ceil((endDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
            }
          }
        } catch (error) {
          console.error("Error handling device trials:", error);
          throw error;
        }
      }

      // Calculate time remaining for active subscriptions or trials
      const activeEndDate = subscriptionEndDate || trialEndDate;
      const now = new Date();

      if (activeEndDate && (hasActiveSubscription || isTrialActive)) {
        const timeRemaining = new Date(activeEndDate).getTime() - now.getTime();
        daysRemaining = Math.ceil(timeRemaining / (1000 * 60 * 60 * 24));
      }

      const subscriptionStatus = {
        hasActiveSubscription: hasActiveSubscription || isTrialActive,
        subscriptionType,
        subscriptionEndDate: activeEndDate,
        isTrialActive: isTrialActive && !hasActiveSubscription,
        trialEndDate,
        daysRemaining: Math.max(0, daysRemaining),
        hoursRemaining: activeEndDate ? Math.max(0, Math.floor(((new Date(activeEndDate).getTime() - now.getTime()) % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60))) : 0,
        minutesRemaining: activeEndDate ? Math.max(0, Math.floor(((new Date(activeEndDate).getTime() - now.getTime()) % (1000 * 60 * 60)) / (1000 * 60))) : 0,
        isExpired: hasUsedTrial && !isTrialActive && !hasActiveSubscription,
        deviceId,
        canAccessPremiumFeatures: hasActiveSubscription || isTrialActive,
        userId: userId || null
      };

      res.json(subscriptionStatus);
    } catch (error) {
      console.error("Error checking subscription status:", error);
      res.status(500).json({ message: "Error checking subscription status" });
    }
  });

  app.post("/api/subscription/start-trial", async (req: Request, res: Response) => {
    try {
      const { deviceId } = req.body;
      const sessionUserId = (req.session as any)?.userId;
      const sessionEmail = (req.session as any)?.userEmail;

      if (!deviceId) {
        return res.status(400).json({ message: "Device ID is required" });
      }

      if (sessionUserId) {
        const accountAccess = await ensureStudentAccountTrial(sessionUserId, sessionEmail);
        if (!accountAccess) {
          return res.status(403).json({
            success: false,
            message: "الفترة التجريبية متاحة لحساب الطالب فقط.",
          });
        }
        if (accountAccess.paid) {
          return res.json({
            success: true,
            trialEndDate: null,
            message: "اشتراكك المدفوع نشط بالفعل.",
          });
        }
        if (!accountAccess.active) {
          return res.status(400).json({
            success: false,
            trialEndDate: accountAccess.trialEndDate,
            message: "انتهت الفترة التجريبية لهذا الحساب.",
          });
        }
        return res.json({
          success: true,
          trialEndDate: accountAccess.trialEndDate,
          message: "فترتك التجريبية متاحة بالفعل.",
        });
      }

      // Load device trials from the shared store, including legacy records.
      const deviceTrials = readDeviceTrials();

      // Check if device already used trial
      const existingTrial = deviceTrials.find((trial: any) => trial.deviceId === deviceId);

      if (existingTrial) {
        return res.status(400).json({
          success: false,
          message: "هذا الجهاز استخدم الفترة التجريبية من قبل"
        });
      }

      // Create new trial
      const now = new Date();
      const trialEndDate = new Date(
        now.getTime() + TRIAL_CONFIG.TRIAL_DURATION_DAYS * 24 * 60 * 60 * 1000,
      );

      const newTrial = {
        id: deviceTrials.length + 1,
        deviceId,
        trialStartDate: now.toISOString(),
        trialEndDate: trialEndDate.toISOString(),
        userId: null,
        isActive: true,
        createdAt: now.toISOString()
      };

      deviceTrials.push(newTrial);
      writeDeviceTrials(deviceTrials);

      res.json({
        success: true,
        trialEndDate: trialEndDate.toISOString(),
        message: "تم بدء الفترة التجريبية بنجاح"
      });
    } catch (error) {
      console.error("Error starting trial:", error);
      res.status(500).json({
        success: false,
        message: "خطأ في بدء الفترة التجريبية"
      });
    }
  });

  app.post("/api/subscription/create", requireAuth, async (req: Request, res: Response) => {
    res.status(410).json({ message: "مسار إنشاء الاشتراك القديم معطل. ابدأ الدفع من بوابة الاشتراك الآمنة." });
    return;
    try {
      const { userId, planType, paymentMethod, transactionId } = req.body;

      if (!userId || !planType) {
        return res.status(400).json({ message: "User ID and plan type are required" });
      }

      // Load subscriptions
      let subscriptions = [];
      try {
        const subsData = fs.readFileSync("attached_assets/subscriptions.json", "utf-8");
        subscriptions = JSON.parse(subsData);
      } catch (error) {
        subscriptions = [];
      }

      const now = new Date();
      if (!['pro', 'proLife', 'proLifePlus'].includes(planType)) {
        return res.status(400).json({ message: "Invalid plan type" });
      }
      const primaryPlan = await getPrimarySubscriptionPlan();
      const endDate = new Date(now.getTime() + primaryPlan.durationDays * 24 * 60 * 60 * 1000);
      const price = primaryPlan.priceSar;

      const newSubscription = {
        id: subscriptions.length + 1,
        userId,
        type: primaryPlan.type,
        status: 'pending',
        startDate: now.toISOString(),
        endDate: endDate.toISOString(),
        autoRenew: false,
        paymentMethod: paymentMethod || 'manual',
        transactionId: transactionId || null,
        price,
        createdAt: now.toISOString(),
        updatedAt: now.toISOString()
      };

      subscriptions.push(newSubscription);
      fs.writeFileSync("attached_assets/subscriptions.json", JSON.stringify(subscriptions, null, 2));

      res.status(201).json(newSubscription);
    } catch (error) {
      console.error("Error creating subscription:", error);
      res.status(500).json({ message: "Error creating subscription" });
    }
  });

  let paperModelCatalogCache: any[] | null = null;
  let paperModelCatalogLoad: Promise<any[]> | null = null;
  let paperModelAssignmentsCache: any[] | null = null;
  const getPaperModelAssignments = async (): Promise<any[]> => {
    if (paperModelAssignmentsCache) return paperModelAssignmentsCache;
    const assignmentCandidates = [
      path.join(process.cwd(), "artifacts", "api-server", "src", "data", "paper-model-assignments.json"),
      path.join(process.cwd(), "src", "data", "paper-model-assignments.json"),
      path.join(process.cwd(), "artifacts", "api-server", "server", "data", "paper-model-assignments.json"),
      path.join(process.cwd(), "server", "data", "paper-model-assignments.json"),
    ];
    const assignmentFile = assignmentCandidates.find(candidate => fs.existsSync(candidate));
    if (!assignmentFile) {
      paperModelAssignmentsCache = [];
      return [];
    }
    const manifest = JSON.parse(fs.readFileSync(assignmentFile, "utf-8"));
    if (manifest.version !== 1 || !Array.isArray(manifest.models)) {
      throw new Error("Paper model assignment manifest has an unsupported format");
    }
    paperModelAssignmentsCache = manifest.models;
    return manifest.models;
  };

  const getPaperModelCatalog = async (): Promise<any[]> => {
    if (paperModelCatalogCache) return paperModelCatalogCache;
    if (paperModelCatalogLoad) return paperModelCatalogLoad;

    paperModelCatalogLoad = (async () => {
      await storage.seedPaperModels();
      const existingModels = await storage.getAllPaperModels();
      const assignments = await getPaperModelAssignments();
      const generatedModels = assignments.map((assignment: any) => {
        return {
          id: Number(assignment.modelNumber),
          modelNumber: Number(assignment.modelNumber),
          name: String(assignment.name),
          totalQuestions: Number(assignment.totalQuestions) || 0,
          verbalCount: Number(assignment.verbalCount) || 0,
          quantitativeCount: Number(assignment.quantitativeCount) || 0,
          trialVerbalCount: 0,
          trialQuantCount: 0,
          timeLimitMinutes: Number(assignment.timeLimitMinutes) || 120,
        };
      });
      paperModelCatalogCache = [...existingModels, ...generatedModels];
      return paperModelCatalogCache;
    })();

    try {
      return await paperModelCatalogLoad;
    } finally {
      paperModelCatalogLoad = null;
    }
  };

  const loadPaperModelWithQuestionsFromSource = async (modelNumber: number): Promise<any | null> => {
    const catalogModel = (await getPaperModelCatalog()).find(item => item.modelNumber === modelNumber);
    if (!catalogModel) return null;
    if (Array.isArray(catalogModel.allQuestions)) {
      const modelQuestions = catalogModel.allQuestions as Array<Record<string, unknown>>;
      const questionIds = [...new Set(modelQuestions
        .map((question) => Number(question.id))
        .filter((id) => Number.isSafeInteger(id) && id > 0))];
      const questionsNeedingImages = modelQuestions.some((question) =>
        !question.imageUrl &&
        !(Array.isArray(question.imageUrls) && question.imageUrls.length > 0) &&
        Number.isSafeInteger(Number(question.id)),
      );
      if (!questionsNeedingImages || questionIds.length === 0) return catalogModel;

      const sourceQuestions = await Question.find({
        questionId: { $in: questionIds },
        answerStatus: "approved",
      }).select({
        questionId: 1,
        category: 1,
        text: 1,
        imageUrl: 1,
        imageUrls: 1,
      }).lean();
      return {
        ...catalogModel,
        allQuestions: attachPaperModelSourceImages(modelQuestions as any[], sourceQuestions as any[]),
      };
    }

    const assignment = (await getPaperModelAssignments())
      .find(item => Number(item.modelNumber) === modelNumber);
    if (!assignment || !Array.isArray(assignment.questionIds)) return null;
    if (assignment.questionIds.length !== Number(assignment.totalQuestions)) {
      throw new Error(`Paper model ${modelNumber} has an invalid question count`);
    }

    const questionIds = assignment.questionIds.map((rawId: unknown) => {
      const id = String(rawId);
      if (!mongoose.isValidObjectId(id)) throw new Error(`Paper model ${modelNumber} contains an invalid question ID`);
      return { id, objectId: new mongoose.Types.ObjectId(id) };
    });
    const sourceQuestions = await Question.find({
      _id: { $in: questionIds.map((item: { objectId: mongoose.Types.ObjectId }) => item.objectId) },
      answerStatus: "approved",
    }).select({
      _id: 1,
      questionId: 1,
      category: 1,
      text: 1,
      options: 1,
      correctOptionIndex: 1,
      explanation: 1,
      imageUrl: 1,
      imageUrls: 1,
    }).lean();
    const questionsById = new Map(sourceQuestions.map((question: any) => [String(question._id), question]));
    const missingQuestionIds = questionIds.filter((item: { id: string }) => !questionsById.has(item.id));
    if (missingQuestionIds.length) {
      throw new Error(`Paper model ${modelNumber} has ${missingQuestionIds.length} missing or unapproved questions`);
    }

    const allQuestions = questionIds.map((item: { id: string }, index: number) => {
      const question = questionsById.get(item.id) as any;
      return {
        id: Number(question.questionId ?? index + 1),
        category: String(question.category),
        questionType: String(question.category),
        text: String(question.text || ""),
        options: Array.isArray(question.options) ? question.options.map(String) : [],
        correctOptionIndex: Number(question.correctOptionIndex),
        explanation: question.explanation ? String(question.explanation) : undefined,
        imageUrl: question.imageUrl ? String(question.imageUrl) : undefined,
        imageUrls: Array.isArray(question.imageUrls) ? question.imageUrls.map(String) : undefined,
        isTrial: false,
        position: index + 1,
        sourceQuestionId: item.id,
      };
    });
    return { ...catalogModel, allQuestions };
  };
  const paperModelPreparationCache = createPaperModelPreparationCache(loadPaperModelWithQuestionsFromSource);
  const loadPaperModelWithQuestions = paperModelPreparationCache.load;

  const paperExamService = new PaperExamService(paperExamMongoRepository);
  registerPaperExamRoutes(app, {
    requireAuth,
    requireStudent: requireRole('student'),
    service: paperExamService,
    loadFixedModel: async (modelNumber: number) => {
      const model = await loadPaperModelWithQuestions(modelNumber);
      if (!model || !Array.isArray(model.allQuestions)) return null;
      return {
        modelNumber,
        title: String(model.name),
        timeLimitMinutes: Number(model.timeLimitMinutes) || 120,
        questions: model.allQuestions.map((question: any, index: number) => ({
          sourceQuestionId: String(question.sourceQuestionId || `fixed-model-${modelNumber}-question-${index + 1}`),
          sourceQuestionNumber: Number(question.id) || index + 1,
          category: String(question.questionType || question.category || ""),
          text: String(question.text || ""),
          options: Array.isArray(question.options) ? question.options.map(String) : [],
          correctOptionIndex: Number(question.correctOptionIndex),
          quality: "approved" as const,
          isTrial: question.isTrial === true,
          explanation: question.explanation ? String(question.explanation) : undefined,
          imageUrl: question.imageUrl ? String(question.imageUrl) : undefined,
          imageUrls: Array.isArray(question.imageUrls) ? question.imageUrls.map(String) : undefined,
        })),
      };
    },
    saveResultToHistory: savePaperExamResultToHistory,
    loadCandidates: async (config: PaperExamConfig): Promise<PaperExamQuestionCandidate[][]> => {
      const buckets = paperExamQuestionPlan(config);
      return Promise.all(buckets.map(async (bucket) => {
        if (config.program === "qudrat") {
          const rows = await Question.aggregate([
            { $match: { answerStatus: "approved", category: bucket.category } },
            { $sample: { size: bucket.count } },
            { $project: {
              _id: 1,
              questionId: 1,
              category: 1,
              text: 1,
              options: 1,
              correctOptionIndex: 1,
              explanation: 1,
              imageUrl: 1,
              imageUrls: 1,
              answerStatus: 1,
            } },
          ]);
          return rows.map((question: any) => ({
            sourceQuestionId: String(question._id),
            sourceQuestionNumber: Number(question.questionId),
            category: String(question.category),
            text: String(question.text || ""),
            options: Array.isArray(question.options) ? question.options : [],
            correctOptionIndex: Number(question.correctOptionIndex),
            quality: question.answerStatus === "approved" ? "approved" as const : "verified" as const,
            explanation: question.explanation ? String(question.explanation) : undefined,
            imageUrl: question.imageUrl ? String(question.imageUrl) : undefined,
            imageUrls: Array.isArray(question.imageUrls) ? question.imageUrls.map(String) : undefined,
          }));
        }

        const rows = await TahsiliQuestion.aggregate([
          { $match: { answerConfidence: "verified", subject: bucket.subjectId } },
          { $sample: { size: bucket.count } },
          { $project: {
            _id: 1,
            questionId: 1,
            subject: 1,
            text: 1,
            options: 1,
            correctOptionIndex: 1,
            explanation: 1,
            sourceImageObjectKey: 1,
            answerConfidence: 1,
          } },
        ]);
        return rows.map((question: any) => ({
          sourceQuestionId: String(question._id),
          sourceQuestionNumber: Number(question.questionId),
          category: String(question.subject),
          text: String(question.text || ""),
          options: Array.isArray(question.options) ? question.options : [],
          correctOptionIndex: Number(question.correctOptionIndex),
          quality: question.answerConfidence === "verified" ? "verified" as const : "approved" as const,
          explanation: question.explanation ? String(question.explanation) : undefined,
          imageUrl: question.sourceImageObjectKey
            ? `/api/tahsili/question-bank/${Number(question.questionId)}/source-image`
            : undefined,
        }));
      }));
    },
  });

  // Submit paper model result
  app.post("/api/paper-model-result", requireAuth, async (req: Request, res: Response) => {
    try {
      console.log('📝 Paper model result submission received');

      const { modelId, modelNumber, verbalCorrect, quantCorrect } = req.body;

      const userId = (req.session as any).userId;

      if (!userId) {
        return res.status(401).json({ message: "يجب تسجيل الدخول أولاً" });
      }

      const numericModelId = Number(modelId);
      const numericModelNumber = Number(modelNumber);
      const verbalScore = Number(verbalCorrect);
      const quantitativeScore = Number(quantCorrect);
      if (
        !Number.isSafeInteger(numericModelId) || numericModelId < 1 ||
        !Number.isSafeInteger(numericModelNumber) || numericModelNumber < 1 ||
        (typeof verbalCorrect === "string" && verbalCorrect.trim() === "") ||
        (typeof quantCorrect === "string" && quantCorrect.trim() === "") ||
        !Number.isSafeInteger(verbalScore) || verbalScore < 0 ||
        !Number.isSafeInteger(quantitativeScore) || quantitativeScore < 0
      ) {
        return res.status(400).json({ message: "بيانات غير مكتملة" });
      }

      try {
        console.log(`📝 Attempting to save result: userId=${userId}, modelId=${modelId}`);
        const paperModel = (await getPaperModelCatalog()).find(
          (item) => Number(item.modelNumber) === numericModelNumber && Number(item.id) === numericModelId,
        );
        if (!paperModel) {
          return res.status(404).json({ message: "النموذج الورقي غير موجود" });
        }

        let calculatedScore: ReturnType<typeof calculatePaperModelScore>;
        try {
          calculatedScore = calculatePaperModelScore(paperModel, verbalScore, quantitativeScore);
        } catch (error) {
          if (error instanceof PaperModelScoreError) {
            return res.status(error.statusCode).json({ message: error.message });
          }
          throw error;
        }
        const {
          verbalTotal,
          quantitativeTotal,
          totalQuestions,
          totalCorrect,
          totalPercentage,
          verbalPercentage,
          quantitativePercentage,
        } = calculatedScore;

        const useMongoStorage =
          mongoose.connection.readyState === 1 &&
          mongoose.Types.ObjectId.isValid(String(userId));
        let existingResult: any;
        if (useMongoStorage) {
          const { PaperModelResult } = await import('./mongodb/models');
          existingResult = await PaperModelResult.findOne({
            userId: String(userId),
            modelId: Number(modelId),
          }).lean();
        } else {
          existingResult = await storage.getPaperModelResultsByModel(
            Number(userId),
            Number(modelId),
          );
        }

        if (existingResult) {
          console.log(`⚠️ Result already exists for user ${userId}, model ${modelId}`);
          return res.status(400).json({
            message: "تم تسجيل نتيجة لهذا النموذج من قبل",
            existing: true
          });
        }

        // Create new result with all required fields
        const resultData = {
          userId: userId,
          modelId: numericModelId,
          modelNumber: numericModelNumber,
          verbalCorrect: calculatedScore.verbalCorrect,
          verbalTotal: verbalTotal,
          quantitativeCorrect: calculatedScore.quantitativeCorrect,
          quantitativeTotal: quantitativeTotal,
          verbalPercentage: verbalPercentage,
          quantitativePercentage: quantitativePercentage,
          totalPercentage: totalPercentage
        };

        console.log(`📊 Result data to save:`, resultData);

        let newResult: any;
        if (useMongoStorage) {
          const { PaperModelResult, TestResult, User } = await import('./mongodb/models');
          newResult = await PaperModelResult.create(resultData);
          await TestResult.create({
            userId: String(userId),
            program: 'qudrat',
            testId: `paper-${modelId}`,
            resultNotificationKey: `paper-model-result:${String(userId)}:${numericModelNumber}`,
            testName: `النموذج الورقي ${modelNumber}`,
            testType: 'paper_model',
            difficulty: 'mixed',
            score: totalCorrect,
            totalQuestions,
            correctAnswers: totalCorrect,
            wrongAnswers: totalQuestions - totalCorrect,
            skippedQuestions: 0,
            percentage: totalPercentage,
            timeTaken: 0,
            pointsEarned: 0,
            isOfficial: false,
            completedAt: new Date(),
          });
          await User.findByIdAndUpdate(String(userId), {
            $inc: { totalTestsTaken: 1 },
          });
        } else {
          newResult = await storage.createPaperModelResult(resultData);
        }

        console.log(`✅ Successfully saved result for user ${userId}, model ${modelNumber}`);
        const parentNotification = await notifyLinkedParentsOfResult(String(userId), {
          testName: `النموذج الورقي ${modelNumber}`,
          testType: 'paper_model',
          score: totalCorrect,
          totalQuestions,
          percentage: totalPercentage,
        });

        return res.status(201).json({
          message: "تم حفظ النتيجة بنجاح",
          result: newResult,
          parentNotification,
        });
      } catch (storageError) {
        console.error('❌ Error saving paper model result:', storageError);
        console.error('Stack trace:', storageError instanceof Error ? storageError.stack : 'No stack trace');
        return res.status(500).json({
          message: "خطأ في حفظ النتيجة",
          error: storageError instanceof Error ? storageError.message : "Unknown error"
        });
      }
    } catch (error) {
      console.error('❌ Error in paper model result endpoint:', error);
      return res.status(500).json({ message: "خطأ في معالجة النتيجة" });
    }
  });

  // Get paper model results
  app.get("/api/paper-model-results", async (req: Request, res: Response) => {
    try {
      if (!(req.session as any).userId) {
        return res.status(401).json({ message: "غير مصرح" });
      }

      const userId = (req.session as any).userId;
      if (mongoose.connection.readyState === 1 && mongoose.Types.ObjectId.isValid(String(userId))) {
        const { PaperModelResult } = await import('./mongodb/models');
        const results = await PaperModelResult.find({ userId: String(userId) })
          .sort({ completedAt: -1 })
          .lean();
        const averages = results.length
          ? {
              totalExams: results.length,
              verbalAverage: results.reduce((sum, item) => sum + item.verbalPercentage, 0) / results.length,
              quantitativeAverage: results.reduce((sum, item) => sum + item.quantitativePercentage, 0) / results.length,
              totalAverage: results.reduce((sum, item) => sum + item.totalPercentage, 0) / results.length,
            }
          : { totalExams: 0, verbalAverage: 0, quantitativeAverage: 0, totalAverage: 0 };
        return res.json({ results, averages });
      }
      const results = await storage.getPaperModelResults(Number(userId));
      const averages = await storage.getPaperModelAverages(Number(userId));

      res.json({ results, averages });
    } catch (error) {
      console.error("Error fetching paper model results:", error);
      res.status(500).json({ error: "Failed to fetch results" });
    }
  });

  // Leaderboard and Badges Routes

  // Get all badges
  app.get("/api/badges", async (req: Request, res: Response) => {
    try {
      const badges = await storage.getAllBadges();
      res.json(badges);
    } catch (error) {
      console.error("Error getting badges:", error);
      res.status(500).json({ error: "Failed to get badges" });
    }
  });

  // Get user badges
  app.get("/api/users/:userId/badges", async (req: Request, res: Response) => {
    try {
      const userId = parseInt(req.params.userId);
      const badges = await storage.getUserBadges(userId);
      res.json(badges);
    } catch (error) {
      console.error("Error getting user badges:", error);
      res.status(500).json({ error: "Failed to get user badges" });
    }
  });

  // دالة helper لتوليد منافسين وهميين ذكيين
  const generateSmartCompetitors = (userPoints: number, userRank: number): any[] => {
    const arabicNames = [
      'محمد العتيبي', 'عبدالله القحطاني', 'أحمد الغامدي', 'خالد الشمري', 'فهد الدوسري',
      'سارة المطيري', 'نورة الحربي', 'فاطمة السهلي', 'مريم الزهراني', 'عائشة العنزي',
      'علي الشهري', 'عمر الثبيتي', 'يوسف البقمي', 'إبراهيم المالكي', 'سعد الأحمدي',
      'ريم الجهني', 'دانة السبيعي', 'لينا القرني', 'هند العمري', 'منى الحكمي',
      'عبدالرحمن الفهد', 'سلطان العصيمي', 'ناصر الشريف', 'طلال البيشي', 'ماجد الرشيدي',
      'جواهر الخالدي', 'شهد الناصر', 'غادة المنيف', 'أمل الفوزان', 'بشرى السديري'
    ];

    const competitors: any[] = [];
    let competitorId = 10000; // معرفات وهمية عالية لتجنب التضارب

    // الثلاثة الأوائل - دائماً أفضل من المستخدم (إلا إذا كان المستخدم ممتازاً جداً)
    const topThreeBasePoints = userPoints >= 5000 ? userPoints - 200 : Math.max(userPoints + 300, 3000);

    for (let i = 1; i <= 3; i++) {
      const points = topThreeBasePoints + (4 - i) * 150 + Math.floor(Math.random() * 100);
      competitors.push({
        id: competitorId++,
        userId: competitorId,
        username: arabicNames[i - 1],
        name: arabicNames[i - 1],
        totalPoints: points,
        currentRank: i,
        previousRank: i <= 2 ? i + 1 : i,
        rankChange: i === 1 ? 'up' : (i === 3 ? 'down' : 'stable'),
        totalTests: Math.floor(points / 50) + Math.floor(Math.random() * 20),
        lastUpdated: new Date(),
        isBot: true
      });
    }

    // توليد منافسين حول المستخدم
    const targetRank = userPoints === 0 ? 1000 :
                       userPoints < 500 ? 800 :
                       userPoints < 1000 ? 600 :
                       userPoints < 2000 ? 400 :
                       userPoints < 3000 ? 200 :
                       userPoints < 5000 ? 100 : 50;

    // منافسون فوق المستخدم
    const aboveCount = Math.min(targetRank - 3, 50);
    for (let i = 0; i < aboveCount; i++) {
      const rank = 4 + i;
      const pointsRange = topThreeBasePoints - (i * 30) - Math.floor(Math.random() * 50);
      const points = Math.max(pointsRange, userPoints + 10);

      competitors.push({
        id: competitorId++,
        userId: competitorId,
        username: arabicNames[Math.floor(Math.random() * arabicNames.length)],
        name: arabicNames[Math.floor(Math.random() * arabicNames.length)],
        totalPoints: points,
        currentRank: rank,
        previousRank: rank + (Math.random() > 0.5 ? 1 : -1),
        rankChange: Math.random() > 0.5 ? 'up' : 'down',
        totalTests: Math.floor(points / 50) + Math.floor(Math.random() * 15),
        lastUpdated: new Date(),
        isBot: true
      });
    }

    // منافسون تحت المستخدم
    const belowCount = 50;
    for (let i = 0; i < belowCount; i++) {
      const rank = targetRank + i + 1;
      const points = Math.max(userPoints - (i * 20) - Math.floor(Math.random() *30), 50);

      competitors.push({
        id: competitorId++,
        userId: competitorId,
        username: arabicNames[Math.floor(Math.random() * arabicNames.length)],
        name: arabicNames[Math.floor(Math.random() * arabicNames.length)],
        totalPoints: points,
        currentRank: rank,
        previousRank: rank + (Math.random() > 0.3 ? 1 : -1),
        rankChange: Math.random() > 0.6 ? 'up' : (Math.random() > 0.5 ? 'down' : 'stable'),
        totalTests: Math.floor(points / 50) + Math.floor(Math.random() * 10),
        lastUpdated: new Date(),
        isBot: true
      });
    }

    return competitors;
  };

  // Get leaderboard (NEW: returns top 10 + user context)
  app.get("/api/leaderboard", async (req: Request, res: Response) => {
    try {
      const userId = String((req as any).session?.userId || '');
      const month = currentRiyadhMonth();
      const leaderboard = await getMonthlyLeaderboardEntries(month.year, month.month);
      const top10 = leaderboard.slice(0, 10);
      let userContext: any[] = [];
      if (userId) {
        const userIndex = leaderboard.findIndex((entry) => entry.userId === userId);
        if (userIndex !== -1) {
          const contextStart = Math.max(0, userIndex - 2);
          const contextEnd = Math.min(leaderboard.length, userIndex + 3);
          userContext = leaderboard.slice(contextStart, contextEnd);
        }
      }

      res.json({
        top10,
        userContext,
        totalRealUsers: leaderboard.length,
        month: { ...month, label: `${month.month}/${month.year}` },
        userRank: userId ? leaderboard.find((entry) => entry.userId === userId) || null : null,
      });
    } catch (error) {
      console.error("Error getting leaderboard:", error);
      res.status(500).json({ error: "Failed to get leaderboard" });
    }
  });

  // ── Monthly top 3 (for admin rewards) ──
  app.get("/api/admin/leaderboard/monthly-top3", requireAdmin, async (req: Request, res: Response) => {
    try {
      const current = currentRiyadhMonth();
      const monthValue = req.query.month === undefined ? current.month : Number(req.query.month);
      const yearValue = req.query.year === undefined ? current.year : Number(req.query.year);
      if (!Number.isInteger(monthValue) || monthValue < 1 || monthValue > 12
        || !Number.isInteger(yearValue) || yearValue < 2000 || yearValue > 2200) {
        res.status(400).json({ error: "الشهر أو السنة غير صالحين" });
        return;
      }
      const snapshot = await getMonthlyLeaderboardSnapshot(yearValue, monthValue);
      res.json({
        month: monthValue,
        year: yearValue,
        monthLabel: snapshot.monthLabel,
        isClosed: snapshot.isClosed,
        totalEligibleStudents: snapshot.totalEligibleStudents,
        winners: snapshot.winners,
        awards: snapshot.awards,
      });
    } catch (error) {
      console.error("Error getting monthly top3:", error);
      res.status(500).json({ error: "Failed" });
    }
  });

  app.post("/api/admin/leaderboard/award", requireAdmin, async (req: Request, res: Response) => {
    try {
      const month = Number(req.body?.month);
      const year = Number(req.body?.year);
      const awards = req.body?.awards;
      if (!Number.isInteger(month) || month < 1 || month > 12
        || !Number.isInteger(year) || year < 2000 || year > 2200
        || !Array.isArray(awards) || awards.length < 1 || awards.length > 3) {
        res.status(400).json({ error: "بيانات اعتماد الجوائز غير صحيحة" });
        return;
      }

      const seenUsers = new Set<string>();
      for (const award of awards) {
        const userId = String(award?.userId || "");
        if (!userId || seenUsers.has(userId) || !Number.isInteger(Number(award?.rank))
          || Number(award.rank) < 1 || Number(award.rank) > 3) {
          res.status(400).json({ error: "تأكد من اختيار كل متصدر مرة واحدة وبترتيبه الصحيح" });
          return;
        }
        seenUsers.add(userId);
        if (award.rewardType === "wallet") {
          const amount = Number(award.amount);
          if (!Number.isFinite(amount) || amount <= 0 || amount > 10_000) {
            res.status(400).json({ error: "مبلغ مكافأة المحفظة يجب أن يكون بين 0 و10,000 ريال" });
            return;
          }
        } else if (award.rewardType === "subscription") {
          const months = Number(award.months);
          if (!Number.isInteger(months) || months < 1 || months > 12) {
            res.status(400).json({ error: "عدد أشهر الاشتراك المجاني يجب أن يكون بين 1 و12" });
            return;
          }
        } else {
          res.status(400).json({ error: "نوع المكافأة غير مدعوم" });
          return;
        }
      }

      const snapshot = await getMonthlyLeaderboardSnapshot(year, month);
      if (!snapshot.isClosed) {
        res.status(409).json({ error: "اعتماد الجوائز متاح بعد إغلاق الشهر فقط" });
        return;
      }

      const adminId = String((req as any).session?.adminId || (req as any).session?.adminUsername || "admin");
      const results = [];
      for (const award of awards) {
        try {
          const result = await applyMonthlyLeaderboardAward({
            year,
            month,
            userId: String(award.userId),
            rank: Number(award.rank),
            rewardType: award.rewardType,
            amount: award.rewardType === "wallet" ? Number(award.amount) : undefined,
            months: award.rewardType === "subscription" ? Number(award.months) : undefined,
            adminId,
          });
          results.push({
            userId: String(award.userId),
            success: true,
            alreadyApplied: result.alreadyApplied,
            alreadyInProgress: result.alreadyInProgress || false,
            award: result.award,
          });
        } catch (error: any) {
          results.push({ userId: String(award.userId), success: false, error: error?.message || "تعذر اعتماد المكافأة" });
        }
      }
      res.json({
        success: results.length > 0
          && results.every((result) => result.success && !result.alreadyInProgress),
        results,
      });
    } catch (error) {
      console.error("Error applying monthly leaderboard awards:", error);
      res.status(500).json({ error: "تعذر اعتماد جوائز المتصدرين" });
    }
  });

  // ADMIN: Bulk import users (for testing/setup only)
  app.post("/api/admin/import-users", requireAdmin, async (req: Request, res: Response) => {
    try {
      const result = await mongoStorage.bulkCreateUsers(req.body);
      res.json({
        success: true,
        message: `تم إنشاء ${result.created} مستخدم، فشل ${result.failed}`,
        ...result
      });
    } catch (error) {
      console.error('Error importing users:', error);
      res.status(500).json({ error: 'فشل في استيراد المستخدمين' });
    }
  });

  // Get user rank
  app.get("/api/users/:userId/rank", async (req: Request, res: Response) => {
    try {
      const userId = String(req.params.userId || "");
      const month = currentRiyadhMonth();
      const rank = (await getMonthlyLeaderboardEntries(month.year, month.month))
        .find((entry) => entry.userId === userId);

      if (!rank) {
        return res.json({
          userId,
          currentRank: 0,
          totalPoints: 0,
          averageScore: 0,
          totalTests: 0,
          month: { ...month, label: `${month.month}/${month.year}` },
          rankChange: 'stable'
        });
      }

      res.json({
        ...rank,
        totalPoints: rank.averageScore,
        totalTests: rank.testCount,
        month: { ...month, label: `${month.month}/${month.year}` },
        rankChange: "stable",
      });
    } catch (error) {
      console.error("Error getting user rank:", error);
      res.status(500).json({ error: "Failed to get user rank" });
    }
  });

  // Get monthly winners - أخذ أفضل 3 من التصنيف الحقيقي
  app.get("/api/monthly-winners", async (req: Request, res: Response) => {
    try {
      const month = currentRiyadhMonth();
      const snapshot = await getMonthlyLeaderboardSnapshot(month.year, month.month);
      const winners = snapshot.winners.map((entry) => ({
        id: entry.userId,
        userId: entry.userId,
        rank: entry.currentRank,
        displayName: entry.username,
        averageScore: entry.averageScore,
        testCount: entry.testCount,
        month: month.month,
        year: month.year,
        monthLabel: snapshot.monthLabel,
      }));
      res.json(winners);
    } catch (error) {
      console.error("Error getting monthly winners:", error);
      res.status(500).json({ error: "Failed to get monthly winners" });
    }
  });

  // Update leaderboard entry (called after completing a test) - PROTECTED
  app.post("/api/leaderboard/update", async (req: Request, res: Response) => {
    try {
      // Get userId from session (authenticated user)
      const sessionUserId = (req as any).session?.userId;

      if (!sessionUserId) {
        return res.status(401).json({ error: "Authentication required" });
      }

      const { testResult } = req.body;

      // نظام النقاط الموحد: حساب النقاط من testResult
      let calculatedPoints = 0;
      if (testResult?.correctAnswers !== undefined && testResult?.totalQuestions !== undefined) {
        const correctAnswers = testResult.correctAnswers;
        const skipped = testResult.skippedQuestions || 0;
        const wrongAnswers = testResult.totalQuestions - correctAnswers - skipped;
        const correctPoints = correctAnswers * 10;
        const wrongPenalty = wrongAnswers * 1;
        const skippedPenalty = skipped * 0.5;
        calculatedPoints = Math.max(0, correctPoints - wrongPenalty - skippedPenalty);
      } else if (testResult?.score !== undefined && testResult?.totalQuestions !== undefined) {
        // Fallback for legacy format
        const correctAnswers = testResult.score;
        const skipped = testResult.skippedQuestions || 0;
        const wrongAnswers = testResult.totalQuestions - correctAnswers - skipped;
        const correctPoints = correctAnswers * 10;
        const wrongPenalty = wrongAnswers * 1;
        const skippedPenalty = skipped * 0.5;
        calculatedPoints = Math.max(0, correctPoints - wrongPenalty - skippedPenalty);
      } else {
        return res.status(400).json({ error: "testResult with correctAnswers/score and totalQuestions is required" });
      }

      // Use the authenticated userId, not from request body
      const entry = await storage.updateLeaderboardEntry(sessionUserId, calculatedPoints);

      // Check and award badges if testResult is provided
      let awardedBadges: any[] = [];
      if (testResult) {
        awardedBadges = await storage.checkAndAwardBadges(sessionUserId, testResult);
      }

      res.json({ entry, awardedBadges });
    } catch (error) {
      console.error("Error updating leaderboard:", error);
      res.status(500).json({ error: "Failed to update leaderboard" });
    }
  });

  // Get detailed points history for the authenticated user - NEW
  app.get("/api/points-history/:userId", async (req: Request, res: Response) => {
    try {
      // Get userId from session (authenticated user) - ignore path parameter
      const sessionUserId = (req as any).session?.userId;

      if (!sessionUserId) {
        return res.status(401).json({ error: "Authentication required" });
      }

      // SECURITY: Always use session userId, never trust path parameter
      const userId = sessionUserId;

      // Get all test results for this user
      const allResults = await (storage as any).getAllTestResults();
      const userResults = allResults.filter((result: any) => result.userId.toString() === userId.toString());

      if (userResults.length === 0) {
        return res.json({
          statistics: {
            totalTests: 0,
            averagePoints: 0,
            highestPoints: 0,
            positiveTestsCount: 0
          },
          topPerformances: [],
          pointsByType: {},
          recentTests: []
        });
      }

      // Calculate points for each test using the unified points system
      const testsWithPoints = userResults.map((result: any) => {
        const correctAnswers = result.correctAnswers || result.score || 0;
        const skipped = result.skippedQuestions || 0;
        const wrongAnswers = result.totalQuestions - correctAnswers - skipped;
        const correctPoints = correctAnswers * 10;
        const wrongPenalty = wrongAnswers * 1;
        const skippedPenalty = skipped * 0.5;
        const points = correctPoints - wrongPenalty - skippedPenalty;

        return {
          id: result.id,
          testType: result.testType || 'mixed',
          difficulty: result.difficulty || 'intermediate',
          score: correctAnswers,
          totalQuestions: result.totalQuestions,
          percentage: (correctAnswers / result.totalQuestions) * 100,
          points: points,
          completedAt: result.completedAt || new Date()
        };
      });

      // Statistics
      const totalTests = testsWithPoints.length;
      const totalPoints = testsWithPoints.reduce((sum: number, test: any) => sum + test.points, 0);
      const averagePoints = Math.round(totalPoints / totalTests);
      const highestPoints = Math.max(...testsWithPoints.map((test: any) => test.points));
      const positiveTestsCount = testsWithPoints.filter((test: any) => test.points > 0).length;

      // Top 5 performances
      const topPerformances = [...testsWithPoints]
        .sort((a: any, b: any) => b.points - a.points)
        .slice(0, 5);

      // Points by test type
      const pointsByType: any = {};
      testsWithPoints.forEach((test: any) => {
        if (!pointsByType[test.testType]) {
          pointsByType[test.testType] = { total: 0, count: 0 };
        }
        pointsByType[test.testType].total += test.points;
        pointsByType[test.testType].count += 1;
      });

      // Recent tests (last 10)
      const recentTests = [...testsWithPoints]
        .sort((a: any, b: any) => new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime())
        .slice(0, 10);

      res.json({
        statistics: {
          totalTests,
          averagePoints,
          highestPoints,
          positiveTestsCount
        },
        topPerformances,
        pointsByType,
        recentTests
      });
    } catch (error) {
      console.error("Error getting points history:", error);
      res.status(500).json({ error: "Failed to get points history" });
    }
  });

  // Get all global paper models (same for everyone)
  app.get("/api/paper-models", async (req: Request, res: Response) => {
    try {
      if (!(req.session as any).userId) {
        return res.status(401).json({
          message: "يجب تسجيل الدخول للوصول إلى النماذج الورقية",
          error: "UNAUTHORIZED"
        });
      }

      const models = await getPaperModelCatalog();
      res.json({
        exams: models.map(m => ({
          id: m.id,
          name: m.name,
          modelNumber: m.modelNumber,
          totalQuestions: m.totalQuestions,
          verbalCount: m.verbalCount,
          quantitativeCount: m.quantitativeCount,
          trialVerbalCount: m.trialVerbalCount,
          trialQuantCount: m.trialQuantCount,
          timeLimitMinutes: Number(m.timeLimitMinutes) || 120,
        }))
      });
    } catch (error) {
      console.error("Error fetching paper models:", error);
      res.status(500).json({
        error: "Failed to fetch paper models",
        message: "تعذر تحميل النماذج الورقية المعتمدة"
      });
    }
  });

  app.get("/api/paper-models/:modelNumber/print", async (req: Request, res: Response) => {
    try {
      if (!(req.session as any).userId) {
        return res.status(401).json({ message: "يجب تسجيل الدخول للوصول إلى النماذج الورقية", error: "UNAUTHORIZED" });
      }
      const rawModelNumber = Array.isArray(req.params.modelNumber) ? req.params.modelNumber[0] : req.params.modelNumber;
      const modelNumber = Number(rawModelNumber);
      if (!Number.isSafeInteger(modelNumber) || modelNumber < 1) {
        return res.status(400).json({ error: "رقم النموذج غير صالح" });
      }

      const model = await loadPaperModelWithQuestions(modelNumber);
      if (!model || !Array.isArray(model.allQuestions)) {
        return res.status(404).json({ error: "النموذج الورقي غير موجود" });
      }
      const includeAnswers = req.query.includeAnswers === "true";

      return res.json({
        modelNumber,
        name: String(model.name),
        totalQuestions: model.totalQuestions,
        sections: 5,
        questions: model.allQuestions.map((question: any, index: number) => {
          const category = String(question.questionType || question.category || "");
          const imageUrls = getQuestionImageUrls(question);
          const imageUrl = question.imageUrl ? String(question.imageUrl) : imageUrls[0];
          const hideQuestionText =
            /quantitative|كمي|رياضيات|math/i.test(category) && imageUrls.length > 0;
          return {
            id: index + 1,
            category,
            text: hideQuestionText ? "" : String(question.text || ""),
            options: Array.isArray(question.options) ? question.options.map(String) : [],
            imageUrl,
            imageUrls,
            isTrial: question.isTrial === true,
            ...(includeAnswers ? {
              correctOptionIndex: question.correctOptionIndex ?? question.correctOption,
              explanation: String(question.explanation || ""),
            } : {}),
          };
        }),
      });
    } catch (error) {
      console.error("Error loading a paper model for printing:", error);
      return res.status(500).json({ error: "تعذر تجهيز نسخة الطباعة" });
    }
  });
  // ============================================
  // Admin Routes using MongoDB
  // ============================================

  // Configure multer for file uploads
  const uploadsDir = path.join(process.cwd(), 'uploads', 'receipts');
  if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
  }

  const uploadReceipt = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 10 * 1024 * 1024 }, // 10MB limit
    fileFilter: (req, file, cb) => {
      const allowedTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'application/pdf'];
      if (allowedTypes.includes(file.mimetype)) {
        cb(null, true);
      } else {
        cb(new Error('نوع الملف غير مدعوم. يرجى رفع صورة أو ملف PDF'));
      }
    }
  });

  // Serve uploaded files
  const express = await import('express');
  app.use('/uploads', (req, res, next) => {
    res.header('Access-Control-Allow-Origin', '*');
    next();
  }, express.default.static(path.join(process.cwd(), 'uploads')));

  // ── Avatar Upload ──
  const avatarsDir = path.join(process.cwd(), 'uploads', 'avatars');
  if (!fs.existsSync(avatarsDir)) fs.mkdirSync(avatarsDir, { recursive: true });

  const uploadAvatar = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
      if (file.mimetype.startsWith('image/')) cb(null, true);
      else cb(new Error('يُسمح فقط برفع الصور'));
    }
  });

  app.post('/api/user/upload-avatar', uploadAvatar.single('avatar'), async (req: Request, res: Response) => {
    try {
      const sessionUserId = (req.session as any)?.userId;
      if (!sessionUserId) return res.status(401).json({ error: 'يجب تسجيل الدخول أولاً' });
      if (!req.file) return res.status(400).json({ error: 'لم يتم رفع أي صورة' });

      const avatar = await storeMediaBuffer(req.file.buffer, {
        folder: 'qodratak/avatars',
        originalName: req.file.originalname,
        contentType: req.file.mimetype,
        legacyDirectory: avatarsDir,
        legacyUrlPrefix: '/api/uploads/avatars',
      });
      const avatarUrl = avatar.url;

      // Update MongoDB
      const { User: MongoUser } = await import('./mongodb/models');
      const mongoId = mongoose.Types.ObjectId.isValid(String(sessionUserId))
        ? String(sessionUserId)
        : null;
      if (mongoId) {
        await MongoUser.updateOne({ _id: mongoId }, { $set: { avatar: avatarUrl, avatarMetadata: avatar } });
      } else {
        await MongoUser.updateOne({ pgUserId: Number(sessionUserId) }, { $set: { avatar: avatarUrl, avatarMetadata: avatar } });
      }

      res.json({ success: true, avatarUrl, avatarMetadata: avatar });
    } catch (err: any) {
      const status = err instanceof PersistentMediaStorageUnavailableError ? 503 : 500;
      res.status(status).json({ error: err.message || 'فشل رفع الصورة' });
    }
  });

  // ── Update Profile Bio ──
  app.patch('/api/user/profile', async (req: Request, res: Response) => {
    try {
      const sessionUserId = (req.session as any)?.userId;
      if (!sessionUserId) return res.status(401).json({ error: 'يجب تسجيل الدخول أولاً' });

      const { bio, displayName, academicTrack, gradeLevel, studyGoal } = req.body;
      const allowedFields: Record<string, any> = {};
      if (bio !== undefined) allowedFields.bio = String(bio).slice(0, 300);
      if (displayName !== undefined && String(displayName).trim()) allowedFields.displayName = String(displayName).trim().slice(0, 60);
      if (academicTrack !== undefined) allowedFields.academicTrack = academicTrack;
      if (gradeLevel !== undefined) allowedFields.gradeLevel = gradeLevel;
      if (studyGoal !== undefined) allowedFields.studyGoal = studyGoal;

      if (Object.keys(allowedFields).length === 0) return res.status(400).json({ error: 'لا توجد بيانات للتحديث' });

      try {
        const users = JSON.parse(fs.readFileSync('attached_assets/user.json', 'utf-8'));
        const idx = users.findIndex((u: any) => String(u.id) === String(sessionUserId));
        if (idx !== -1) {
          Object.assign(users[idx], allowedFields);
          fs.writeFileSync('attached_assets/user.json', JSON.stringify(users, null, 2));
        }
      } catch {}

      res.json({ success: true, updated: allowedFields });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'فشل تحديث الملف الشخصي' });
    }
  });

  // Admin Login
  app.post("/api/admin/login", async (req: Request, res: Response) => {
    try {
      const { username, password } = req.body;

      if (!username || !password) {
        return res.status(400).json({ error: 'اسم المستخدم وكلمة المرور مطلوبان' });
      }

      const admin = await mongoStorage.getAdminByUsername(username);
      if (!admin) {
        return res.status(401).json({ error: 'بيانات الدخول غير صحيحة' });
      }

      const isValid = await mongoStorage.validateAdminPassword(admin, password);
      if (!isValid) {
        return res.status(401).json({ error: 'بيانات الدخول غير صحيحة' });
      }

      await mongoStorage.updateAdminLogin(admin._id.toString());

      const adminIdentity = {
        adminId: admin._id.toString(),
        username: admin.username,
        fullName: admin.fullName,
        role: admin.role,
        permissions: admin.permissions || ['all'],
      };

      (req.session as any).adminId = adminIdentity.adminId;
      (req.session as any).isAdmin = true;
      (req.session as any).admin = adminIdentity;
      (req.session as any).adminRole = adminIdentity.role;
      (req.session as any).adminUsername = adminIdentity.username;
      (req.session as any).adminPermissions = adminIdentity.permissions;

      req.session.save((error) => {
        if (error) {
          console.error('Admin session save error:', error);
          return res.status(500).json({ error: 'تعذر حفظ جلسة الإدارة' });
        }
        return res.json({
          success: true,
          admin: {
            id: admin._id,
            username: admin.username,
            fullName: admin.fullName,
            role: admin.role,
          },
          // The browser preview requires this short-lived token when its
          // embedded iframe cannot retain the session cookie.
          adminAccessToken: createAdminAccessToken(adminIdentity),
        });
      });
    } catch (error) {
      console.error('Admin login error:', error);
      res.status(500).json({ error: 'خطأ في تسجيل الدخول' });
    }
  });

  // Admin Logout
  app.post("/api/admin/logout", (req: Request, res: Response) => {
    req.session.destroy((error) => {
      if (error) {
        console.error('[Admin] legacy logout error:', error);
        return res.status(500).json({ error: 'تعذر تسجيل الخروج' });
      }
      res.clearCookie('__Host-qodratak.sid', { path: '/' });
      res.clearCookie('qodratak.sid', { path: '/' });
      return res.json({ success: true });
    });
  });

  // Admin Session Check - Validates admin exists in database
  app.get("/api/admin/session", async (req: Request, res: Response) => {
    try {
      if ((req.session as any).isAdmin && (req.session as any).adminId) {
        const admin = await mongoStorage.getAdminById((req.session as any).adminId);
        if (admin && admin.isActive !== false) {
          res.json({
            authenticated: true,
            admin: {
              id: admin._id,
              username: admin.username,
              fullName: admin.fullName,
              role: admin.role
            }
          });
        } else {
          (req.session as any).isAdmin = false;
          (req.session as any).adminId = null;
          res.json({ authenticated: false });
        }
      } else {
        res.json({ authenticated: false });
      }
    } catch (error) {
      console.error('Session check error:', error);
      res.json({ authenticated: false });
    }
  });

  // Dashboard Stats
  app.get("/api/admin/dashboard/stats", requireAdmin, async (req: Request, res: Response) => {
    try {
      const stats = await mongoStorage.getDashboardStats();
      res.json(stats);
    } catch (error) {
      console.error('Error getting dashboard stats:', error);
      res.status(500).json({ error: 'فشل في جلب الإحصائيات' });
    }
  });

  // Get All Users with Pagination
  app.get("/api/admin/users", requireAdmin, async (req: Request, res: Response) => {
    try {
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 20;
      const search = (req.query.search as string || '').trim().toLowerCase();

      // Load file-based users from user.json
      let fileUsers: any[] = [];
      try {
        fileUsers = JSON.parse(fs.readFileSync("attached_assets/user.json", "utf-8"));
      } catch {}

      // Filter file users by search term
      const filteredFileUsers = search
        ? fileUsers.filter((u: any) =>
            u.name?.toLowerCase().includes(search) ||
            u.email?.toLowerCase().includes(search) ||
            u.username?.toLowerCase().includes(search) ||
            String(u.id).includes(search)
          )
        : fileUsers;

      // Normalize file users to match admin display shape
      const normalizedFileUsers = filteredFileUsers.map((u: any) => ({
        _id: String(u.id),
        id: u.id,
        username: u.username || u.name || u.email,
        fullName: u.name || u.email,
        email: u.email,
        phone: u.phone || '',
        subscriptionType: u.subscription?.type || u.subscriptionType || 'free',
        subscriptionExpiry: u.subscription?.endDate || u.subscriptionExpiry || null,
        createdAt: u.createdAt || null,
        role: u.role || 'student',
        _source: 'file',
      }));

      // Also get MongoDB users (they may overlap — deduplicate by email)
      const { users: mongoUsers } = await mongoStorage.getAllUsers(1, 1000, search || undefined);
      const fileEmails = new Set(normalizedFileUsers.map((u: any) => u.email?.toLowerCase()));
      const uniqueMongoUsers = mongoUsers.filter((u: any) => !fileEmails.has(u.email?.toLowerCase()));

      // Merge: file users first, then unique Mongo users
      const allUsers = [...normalizedFileUsers, ...uniqueMongoUsers];
      const total = allUsers.length;
      const paginated = allUsers.slice((page - 1) * limit, page * limit);

      res.json({
        users: paginated,
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit)
      });
    } catch (error) {
      console.error('Error getting users:', error);
      res.status(500).json({ error: 'فشل في جلب الطلاب' });
    }
  });

  // Get User Details
  app.get("/api/admin/users/:id", requireAdmin, async (req: Request, res: Response) => {
    try {
      const user = await mongoStorage.getUserById(req.params.id);
      if (!user) {
        return res.status(404).json({ error: 'المستخدم غير موجود' });
      }
      res.json(user);
    } catch (error) {
      console.error('Error getting user:', error);
      res.status(500).json({ error: 'فشل في جلب بيانات المستخدم' });
    }
  });

  // Update User
  app.put("/api/admin/users/:id", requireAdmin, async (req: Request, res: Response) => {
    try {
      const updates = req.body;
      const user = await mongoStorage.updateUser(req.params.id, updates);
      if (!user) {
        return res.status(404).json({ error: 'المستخدم غير موجود' });
      }
      res.json(user);
    } catch (error) {
      console.error('Error updating user:', error);
      res.status(500).json({ error: 'فشل في تحديث بيانات المستخدم' });
    }
  });

  // Get User Test Results
  app.get("/api/admin/users/:id/tests", requireAdmin, async (req: Request, res: Response) => {
    try {
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 20;

      const { results, total } = await mongoStorage.getUserTestResults(req.params.id, page, limit);

      res.json({
        results,
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit)
      });
    } catch (error) {
      console.error('Error getting user tests:', error);
      res.status(500).json({ error: 'فشل في جلب نتائج الاختبارات' });
    }
  });

  // Get User Activities
  app.get("/api/admin/users/:id/activities", requireAdmin, async (req: Request, res: Response) => {
    try {
      const activities = await mongoStorage.getUserActivities(req.params.id, 50);
      res.json(activities);
    } catch (error) {
      console.error('Error getting user activities:', error);
      res.status(500).json({ error: 'فشل في جلب سجل النشاط' });
    }
  });

  // Get All Subscriptions with Pagination
  app.get("/api/admin/subscriptions", requireAdmin, async (req: Request, res: Response) => {
    try {
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 20;
      const status = req.query.status as string;

      const { subscriptions, total } = await mongoStorage.getAllSubscriptions(page, limit, status);

      res.json({
        subscriptions,
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit)
      });
    } catch (error) {
      console.error('Error getting subscriptions:', error);
      res.status(500).json({ error: 'فشل في جلب الاشتراكات' });
    }
  });

  // Get Pending Subscriptions
  app.get("/api/admin/subscriptions/pending", requireAdmin, async (req: Request, res: Response) => {
    try {
      const subscriptions = await mongoStorage.getPendingSubscriptions();
      res.json(subscriptions);
    } catch (error) {
      console.error('Error getting pending subscriptions:', error);
      res.status(500).json({ error: 'فشل في جلب الاشتراكات المعلقة' });
    }
  });

  // Approve Subscription
  app.post("/api/admin/subscriptions/:id/approve", requireAdmin, async (req: Request, res: Response) => {
    try {
      const { Subscription } = await import('./mongodb/models');
      if (await Subscription.exists({ _id: req.params.id, paymentGateway: 'geidea' })) {
        return res.status(409).json({ error: 'اشتراكات Geidea تُفعّل فقط بعد تأكيد الدفع من البوابة' });
      }
      const adminId = (req.session as any).adminId;
      const subscription = await mongoStorage.approveSubscription(req.params.id, adminId);

      if (!subscription) {
        return res.status(404).json({ error: 'الاشتراك غير موجود' });
      }

      // Email notification to student on approval is disabled per user preference
      // Admin still gets notified via the admin dashboard

      res.json({ success: true, subscription });
    } catch (error) {
      console.error('Error approving subscription:', error);
      res.status(500).json({ error: 'فشل في الموافقة على الاشتراك' });
    }
  });

  // Reject Subscription
  app.post("/api/admin/subscriptions/:id/reject", requireAdmin, async (req: Request, res: Response) => {
    try {
      const { Subscription } = await import('./mongodb/models');
      if (await Subscription.exists({ _id: req.params.id, paymentGateway: 'geidea' })) {
        return res.status(409).json({ error: 'حالة دفع Geidea تُحسم تلقائيًا بعد التحقق من البوابة' });
      }
      const { reason } = req.body;
      const subscription = await mongoStorage.rejectSubscription(req.params.id, reason || 'رفض من المدير');

      if (!subscription) {
        return res.status(404).json({ error: 'الاشتراك غير موجود' });
      }

      res.json({ success: true, subscription });
    } catch (error) {
      console.error('Error rejecting subscription:', error);
      res.status(500).json({ error: 'فشل في رفض الاشتراك' });
    }
  });

  // Get All Test Results
  app.get("/api/admin/tests", requireAdmin, async (req: Request, res: Response) => {
    try {
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 20;

      const { results, total } = await mongoStorage.getAllTestResults(page, limit);

      res.json({
        results,
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit)
      });
    } catch (error) {
      console.error('Error getting test results:', error);
      res.status(500).json({ error: 'فشل في جلب نتائج الاختبارات' });
    }
  });

  // Get Recent Activities
  app.get("/api/admin/activities", requireAdmin, async (req: Request, res: Response) => {
    try {
      const activities = await mongoStorage.getRecentActivities(100);
      res.json(activities);
    } catch (error) {
      console.error('Error getting activities:', error);
      res.status(500).json({ error: 'فشل في جلب سجل النشاط' });
    }
  });

  // ============================================
  // Admin Questions Management Routes
  // ============================================

  const questionImagesDir = path.join(process.cwd(), 'uploads', 'question-images');
  if (!fs.existsSync(questionImagesDir)) fs.mkdirSync(questionImagesDir, { recursive: true });

  const uploadQuestionImage = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
      if (file.mimetype.startsWith('image/')) cb(null, true);
      else cb(new Error('يجب أن يكون الملف صورة'));
    },
  });

  app.use('/uploads/question-images', express.default.static(questionImagesDir));

  app.get("/api/admin/questions", requireAdmin, async (req: Request, res: Response) => {
    try {
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 50;
      const search = req.query.search as string;
      const category = req.query.category as string;
      const difficulty = req.query.difficulty as string;

      const result = await mongoStorage.getPaginatedQuestions({ page, limit, search, category, difficulty });
      res.json(result);
    } catch (error) {
      console.error('Error getting admin questions:', error);
      res.status(500).json({ error: 'فشل في جلب الأسئلة' });
    }
  });

  app.post("/api/admin/questions/seed-from-json", requireAdmin, async (req: Request, res: Response) => {
    res.status(410).json({ error: 'تم إيقاف استيراد بنك الأسئلة القديم. استخدم استيراد المحتوى المراجع الجديد.' });
  });

  app.post("/api/admin/questions", requireAdmin, async (req: Request, res: Response) => {
    try {
      const { text, category, subcategory, options, correctOptionIndex, difficulty, explanation, imageUrl } = req.body;
      if (!text || !category || !options || options.length < 2) {
        return res.status(400).json({ error: 'بيانات ناقصة' });
      }
      const count = await mongoStorage.getQuestionCount();
      const question = await mongoStorage.createQuestion({
        text, category, subcategory: subcategory || 'عام',
        options, correctOptionIndex: correctOptionIndex ?? 0,
        difficulty: difficulty || 'intermediate',
        explanation, imageUrl,
        questionId: count.total + 1,
      });
      res.json(question);
    } catch (error) {
      console.error('Error creating question:', error);
      res.status(500).json({ error: 'فشل في إنشاء السؤال' });
    }
  });

  app.put("/api/admin/questions/:id", requireAdmin, async (req: Request, res: Response) => {
    try {
      const { text, category, subcategory, options, correctOptionIndex, difficulty, explanation, imageUrl } = req.body;
      const updated = await mongoStorage.updateQuestion(req.params.id, {
        text, category, subcategory, options, correctOptionIndex, difficulty, explanation, imageUrl,
      });
      if (!updated) return res.status(404).json({ error: 'السؤال غير موجود' });
      res.json(updated);
    } catch (error) {
      console.error('Error updating question:', error);
      res.status(500).json({ error: 'فشل في تحديث السؤال' });
    }
  });

  app.delete("/api/admin/questions/:id", requireAdmin, async (req: Request, res: Response) => {
    try {
      const deleted = await mongoStorage.deleteQuestion(req.params.id);
      if (!deleted) return res.status(404).json({ error: 'السؤال غير موجود' });
      res.json({ success: true });
    } catch (error) {
      console.error('Error deleting question:', error);
      res.status(500).json({ error: 'فشل في حذف السؤال' });
    }
  });

  app.post("/api/admin/questions/:id/image", requireAdmin, uploadQuestionImage.single('image'), async (req: Request, res: Response) => {
    try {
      if (!req.file) return res.status(400).json({ error: 'لم يتم رفع أي صورة' });
      const image = await storeMediaBuffer(req.file.buffer, {
        folder: 'qodratak/questions/legacy-admin',
        originalName: req.file.originalname,
        contentType: req.file.mimetype,
        legacyDirectory: questionImagesDir,
        legacyUrlPrefix: '/api/uploads/question-images',
      });
      const updated = await mongoStorage.updateQuestion(req.params.id, {
        imageUrl: image.url,
        imageUrls: [image.url],
        imageMetadata: image,
      } as any);
      if (!updated) return res.status(404).json({ error: 'السؤال غير موجود' });
      res.json({ imageUrl: image.url, imageMetadata: image });
    } catch (error) {
      console.error('Error uploading question image:', error);
      const status = error instanceof PersistentMediaStorageUnavailableError ? 503 : 500;
      res.status(status).json({ error: error instanceof Error ? error.message : 'فشل في رفع الصورة' });
    }
  });

  app.post("/api/admin/questions/upload-image-standalone", requireAdmin, uploadQuestionImage.single('image'), async (req: Request, res: Response) => {
    try {
      if (!req.file) return res.status(400).json({ error: 'لم يتم رفع أي صورة' });
      const image = await storeMediaBuffer(req.file.buffer, {
        folder: 'qodratak/questions/legacy-admin',
        originalName: req.file.originalname,
        contentType: req.file.mimetype,
        legacyDirectory: questionImagesDir,
        legacyUrlPrefix: '/api/uploads/question-images',
      });
      res.json({ imageUrl: image.url, imageMetadata: image });
    } catch (error) {
      console.error('Error uploading standalone image:', error);
      const status = error instanceof PersistentMediaStorageUnavailableError ? 503 : 500;
      res.status(status).json({ error: error instanceof Error ? error.message : 'فشل في رفع الصورة' });
    }
  });

  // ============================================
  // Admin Scheduled Exams Route
  // ============================================

  app.get("/api/admin/scheduled-exams", requireAdmin, async (req: Request, res: Response) => {
    try {
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 20;
      const status = req.query.status as string;

      const { ExamBooking } = await import('./mongodb/models');
      const query: any = {};
      if (status && status !== 'all') query.status = status;

      const total = await ExamBooking.countDocuments(query);
      const exams = await ExamBooking.find(query)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit);

      res.json({ exams, total, page, limit, totalPages: Math.ceil(total / limit) });
    } catch (error) {
      console.error('Error getting scheduled exams:', error);
      res.status(500).json({ error: 'فشل في جلب الاختبارات' });
    }
  });

  // ============================================
  // Admin Broadcast Email Route
  // ============================================

  app.post("/api/admin/broadcast-email", requireAdmin, async (req: Request, res: Response) => {
    try {
      const { subject, body, targetGroup = 'all' } = req.body;
      if (!subject || !body) {
        return res.status(400).json({ error: 'الموضوع والمحتوى مطلوبان' });
      }

      const mongoEmails = await mongoStorage.getUserEmails(targetGroup);

      let fileEmails: string[] = [];
      const userFilePath = path.resolve(process.cwd(), 'server/user.json');
      if (fs.existsSync(userFilePath)) {
        const fileUsers: any[] = JSON.parse(fs.readFileSync(userFilePath, 'utf-8'));
        fileEmails = fileUsers
          .filter((u: any) => u.email && (targetGroup === 'all' || (targetGroup === 'subscribed' && ['Pro', 'Pro Life', 'Pro Life Plus', 'Pro Live', 'pro', 'pro_life', 'pro_life_plus'].includes(u.subscriptionType || ''))))
          .map((u: any) => u.email);
      }

      const allEmails = Array.from(new Set([...mongoEmails, ...fileEmails])).filter(Boolean);

      if (allEmails.length === 0) {
        return res.json({ sent: 0, failed: 0, message: 'لا يوجد مستخدمون لديهم بريد إلكتروني' });
      }

      const htmlBody = `
        <div dir="rtl" style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;">
          <div style="background:linear-gradient(135deg,#4f46e5,#7c3aed);padding:24px;border-radius:12px 12px 0 0;text-align:center;">
            <h1 style="color:#fff;margin:0;font-size:22px;">منصة قدراتك</h1>
          </div>
          <div style="background:#fff;padding:24px;border:1px solid #e5e7eb;border-radius:0 0 12px 12px;">
            <h2 style="color:#1f2937;margin:0 0 16px;">${subject}</h2>
            <div style="color:#374151;line-height:1.7;white-space:pre-wrap;">${body}</div>
            <div style="margin-top:24px;padding-top:16px;border-top:1px solid #f3f4f6;text-align:center;">
              <p style="color:#9ca3af;font-size:12px;">qodratak.sa</p>
            </div>
          </div>
        </div>`;

      let sent = 0, failed = 0;
      for (const email of allEmails) {
        try {
          if (await sendCustomEmail(email, subject, htmlBody, body)) sent++;
          else failed++;
        } catch {
          failed++;
        }
      }

      res.json({ sent, failed, total: allEmails.length });
    } catch (error) {
      console.error('Error broadcasting email:', error);
      res.status(500).json({ error: 'فشل في إرسال البريد الجماعي' });
    }
  });

  // ============================================
  // User Subscription Routes (with file upload)
  // ============================================

  // Public subscription request - creates user account + pending subscription
  app.post("/api/subscription/subscribe-request", uploadReceipt.single('receipt'), async (req: Request, res: Response) => {
    try {
      const { name, email, password, phone, planKey, paymentMethod } = req.body;
      const sessionUserId = (req.session as any).userId;

      if (!planKey) {
        return res.status(400).json({ message: "نوع الخطة مطلوب" });
      }

      // Logged-in user: no need for password
      if (sessionUserId && !email && !name) {
        return res.status(400).json({ message: "بيانات غير مكتملة" });
      }

      if (!sessionUserId && (!name || !email || !password)) {
        return res.status(400).json({ message: "يرجى إدخال جميع البيانات المطلوبة" });
      }

      if (!['pro', 'proLifePlus'].includes(planKey)) {
        return res.status(400).json({ message: "الخطة المطلوبة غير متاحة" });
      }
      const selectedPlan = await getSubscriptionPlanByKey(planKey);
      if (!selectedPlan) return res.status(400).json({ message: "الخطة المطلوبة غير متاحة" });
      const planType = selectedPlan.type;
      const planPrice = selectedPlan.priceSar;
      const planDuration = selectedPlan.durationDays;

      // Create or find user
      let users: any[] = [];
      try {
        const data = fs.readFileSync("attached_assets/user.json", "utf-8");
        users = JSON.parse(data);
      } catch {
        fs.writeFileSync("attached_assets/user.json", "[]");
      }

      let user: any = null;

      // If logged in, find user by session ID first (avoids duplicates)
      if (sessionUserId) {
        try {
          const { User } = await import('../mongodb/models');
          const mongoUser = await User.findById(sessionUserId) ||
            await User.findOne({ email: String((req.session as any).userEmail || '').toLowerCase() });
          if (mongoUser) {
            user = {
              id: mongoUser._id.toString(),
              name: mongoUser.fullName || mongoUser.username,
              email: mongoUser.email,
              phone: mongoUser.phone,
            };
          }
        } catch (error) {
          console.error('MongoDB subscription account lookup failed:', error);
        }
        if (!user) {
          user = users.find((u: any) => String(u.id) === String(sessionUserId));
        }
      }

      // Fallback to email lookup for guest users
      if (!user && email) {
        const normalizedEmail = email.trim().toLowerCase();
        user = users.find((u: any) => u.email && u.email.trim().toLowerCase() === normalizedEmail);
      }

      if (!user) {
        // Only create new account for guest users (not logged-in users)
        if (sessionUserId) {
          return res.status(400).json({ message: "لم يتم العثور على حساب المستخدم. حاول تسجيل الدخول مجدداً" });
        }
        if (!name || !email || !password || password === '__session__') {
          return res.status(400).json({ message: "يرجى إدخال جميع البيانات المطلوبة" });
        }
        const normalizedEmail = email.trim().toLowerCase();
        const today = new Date();
        const trialEnd = new Date(
          today.getTime() + TRIAL_CONFIG.TRIAL_DURATION_DAYS * 24 * 60 * 60 * 1000,
        );
        user = {
          id: users.length > 0 ? Math.max(...users.map((u: any) => u.id || 0)) + 1 : 1,
          name,
          email: normalizedEmail,
          password,
          phone: phone || '',
          subscription: {
            type: "free_trial",
            status: "active",
            startDate: today.toISOString(),
            endDate: trialEnd.toISOString(),
            trialDays: TRIAL_CONFIG.TRIAL_DURATION_DAYS,
          },
          role: "student",
          trialUsed: true,
          trialStartDate: today.toISOString(),
          trialEndDate: trialEnd.toISOString(),
          points: 100,
          level: 1,
          testsTaken: 0,
          averageScore: 0,
          folders: [],
          achievements: [],
          pointsHistory: [{ points: 100, reason: "مكافأة الترحيب", date: today.toISOString() }],
          testHistory: [],
          savedQuestions: []
        };
        users.push(user);
        fs.writeFileSync("attached_assets/user.json", JSON.stringify(users, null, 2));
        try { await storage.updateLeaderboardEntry(user.id, 0, user.name); } catch {}
      }

      // Create pending subscription in MongoDB
      const now = new Date();
      const activeSubscription = sessionUserId
        ? await mongoStorage.getActiveSubscription(String(sessionUserId))
        : null;
      const baseDate = activeSubscription?.endDate && activeSubscription.endDate > now
        ? new Date(activeSubscription.endDate)
        : now;
      const endDate = new Date(baseDate);
      endDate.setDate(endDate.getDate() + planDuration);

      let receiptUrl = null;
      let receiptFilename = null;
      let receiptMetadata: Record<string, unknown> | undefined;
      if (req.file) {
        const receipt = await storeMediaBuffer(req.file.buffer, {
          folder: 'qodratak/subscription-receipts',
          originalName: req.file.originalname,
          contentType: req.file.mimetype,
          legacyDirectory: uploadsDir,
          legacyUrlPrefix: '/api/uploads/receipts',
        });
        receiptFilename = receipt.publicId || receipt.originalName || receipt.url;
        receiptUrl = receipt.url;
        receiptMetadata = receipt;
      }

      const subscription = await mongoStorage.createSubscription({
        userId: user.id,
        type: planType as 'free' | 'Pro' | 'Pro Life' | 'Pro Life Plus',
        status: 'pending',
        startDate: now,
        endDate: endDate,
        autoRenew: false,
        paymentMethod: paymentMethod || 'bank',
        transferReceiptUrl: receiptUrl || undefined,
        transferReceiptFilename: receiptFilename || undefined,
        transferReceiptMetadata: receiptMetadata,
        price: planPrice,
      });
      void notifyAdminSubscription({
        studentName: name,
        plan: planType,
        price: planPrice,
        paymentMethod: paymentMethod || 'bank',
        status: 'pending',
      }).catch((error) =>
        console.error('Admin subscription WhatsApp notification failed:', error),
      );

      try {
        notifyAdminNewSubscription(name, (email || '').trim().toLowerCase(), planType, paymentMethod || 'bank', !!receiptUrl).catch(() => {});
      } catch {}

      res.json({
        success: true,
        subscription,
        user: { id: user.id, name: user.name, email: user.email },
        message: "تم تسجيل طلب الاشتراك بنجاح"
      });
    } catch (error) {
      console.error("Error in subscribe-request:", error);
      return res.status(500).json({ message: "خطأ في تسجيل طلب الاشتراك" });
    }
  });

  // Pay for subscription using wallet balance
  app.post("/api/subscription/pay-with-wallet", requireAuth, async (req: Request, res: Response) => {
    try {
      const sessionUserId = (req.session as any).userId;
      if (!sessionUserId) {
        return res.status(401).json({ message: "يجب تسجيل الدخول أولاً" });
      }

      const { planKey } = req.body;
      if (!planKey) {
        return res.status(400).json({ message: "نوع الخطة مطلوب" });
      }

      if (!['pro', 'proLifePlus'].includes(planKey)) {
        return res.status(400).json({ message: "نوع خطة غير صالح" });
      }
      const selectedPlan = await getSubscriptionPlanByKey(planKey);
      if (!selectedPlan) return res.status(400).json({ message: "نوع خطة غير صالح" });
      const planType = selectedPlan.type;
      const price = selectedPlan.priceSar;

      const now = new Date();
      const mongoSession = await mongoose.startSession();
      let subscription: any;
      let endDate = new Date(now);
      try {
        await mongoSession.withTransaction(async () => {
          const { Subscription, Wallet, WalletTransaction, User } = await import('../mongodb/models');
          const debitedWallet = await Wallet.findOneAndUpdate(
            {
              userId: String(sessionUserId),
              balance: { $gte: price },
            },
            {
              $inc: { balance: -price },
              $set: { updatedAt: now },
            },
            { new: true, session: mongoSession },
          );

          if (!debitedWallet) {
            const currentWallet = await Wallet.findOne({ userId: String(sessionUserId) })
              .session(mongoSession)
              .lean();
            const error: any = new Error('INSUFFICIENT_WALLET_BALANCE');
            error.balance = currentWallet?.balance ?? 0;
            throw error;
          }

          const activeSubscription = await Subscription.findOne({
            userId: { $in: subscriptionIdentityCandidates(sessionUserId, (req.session as any).userEmail) },
            status: 'active',
            endDate: { $gt: now },
          }).sort({ endDate: -1 }).session(mongoSession);
          const renewalUser = mongoose.Types.ObjectId.isValid(String(sessionUserId))
            ? await User.findById(sessionUserId).session(mongoSession).lean()
            : null;
          const currentEndDate = activeSubscription?.endDate || latestFutureSubscriptionEnd(
            now, renewalUser?.subscription?.endDate, (renewalUser as any)?.subscriptionExpiry,
          );
          const period = subscriptionPeriod(now, selectedPlan.durationDays, currentEndDate);
          endDate = period.endDate;

          const canonicalUserId = mongoose.Types.ObjectId.isValid(String(sessionUserId))
            ? new mongoose.Types.ObjectId(String(sessionUserId))
            : String(sessionUserId);
          [subscription] = await Subscription.create([{
            userId: canonicalUserId,
            type: planType as ISubscription["type"],
            status: 'active',
            startDate: now,
            endDate,
            autoRenew: false,
            paymentMethod: 'wallet',
            price,
          }], { session: mongoSession });

          await WalletTransaction.create([{
            userId: String(sessionUserId),
            type: 'debit',
            amount: price,
            description: `اشتراك ${planType} عبر المحفظة`,
          }], { session: mongoSession });
        });
      } catch (error: any) {
        if (error?.message === 'INSUFFICIENT_WALLET_BALANCE') {
          return res.status(400).json({
            message: `رصيد المحفظة غير كافٍ. الرصيد الحالي: ${error.balance} ريال، مطلوب: ${price} ريال`,
            balance: error.balance,
            required: price,
          });
        }
        throw error;
      } finally {
        await mongoSession.endSession();
      }

      await mongoStorage.syncUserSubscription(
        sessionUserId,
        planType as 'free' | 'Pro' | 'Pro Life' | 'Pro Life Plus',
        now,
        endDate,
      );
      void notifyAdminSubscription({
        studentName: String((req.session as any).userEmail || sessionUserId),
        plan: planType,
        price,
        paymentMethod: 'wallet',
        status: 'active',
      }).catch((error) =>
        console.error('Admin wallet subscription WhatsApp notification failed:', error),
      );

      // Also update the user's subscription in file-based storage
      try {
        const users = JSON.parse(fs.readFileSync("attached_assets/user.json", "utf-8"));
        const userIndex = users.findIndex((u: any) => String(u.id) === String(sessionUserId));
        if (userIndex !== -1) {
          users[userIndex].subscription = {
            type: planType,
            startDate: now.toISOString().split('T')[0],
            endDate: endDate.toISOString().split('T')[0]
          };
          fs.writeFileSync("attached_assets/user.json", JSON.stringify(users, null, 2));
        }
      } catch {}

      res.json({
        success: true,
        subscription,
        message: `تم تفعيل اشتراك ${planType} بنجاح عبر المحفظة`
      });
    } catch (error) {
      console.error("Error in pay-with-wallet:", error);
      return res.status(500).json({ message: "خطأ في عملية الدفع بالمحفظة" });
    }
  });

  // Create subscription with receipt upload - Protected by RBAC
  app.post("/api/subscriptions/create", requireAuth, uploadReceipt.single('receipt'), async (req: Request, res: Response) => {
    try {
      const userId = (req.session as any).userId;
      const { planType, paymentMethod, transactionId } = req.body;

      if (!userId || !planType) {
        return res.status(400).json({ error: 'بيانات غير مكتملة' });
      }

      if (!['Pro', 'Pro Life', 'Pro Life Plus'].includes(planType)) {
        return res.status(400).json({ error: 'نوع الخطة غير صالح' });
      }
      const primaryPlan = await getPrimarySubscriptionPlan();

      const now = new Date();
      const endDate = new Date(now);
      endDate.setDate(endDate.getDate() + primaryPlan.durationDays);

      let receiptUrl = null;
      let receiptFilename = null;
      let receiptMetadata: Record<string, unknown> | undefined;

      if (req.file) {
        const receipt = await storeMediaBuffer(req.file.buffer, {
          folder: 'qodratak/subscription-receipts',
          originalName: req.file.originalname,
          contentType: req.file.mimetype,
          legacyDirectory: uploadsDir,
          legacyUrlPrefix: '/api/uploads/receipts',
        });
        receiptFilename = receipt.publicId || receipt.originalName || receipt.url;
        receiptUrl = receipt.url;
        receiptMetadata = receipt;
      }

      const subscription = await mongoStorage.createSubscription({
        userId,
        type: primaryPlan.type as ISubscription["type"],
        status: 'pending',
        startDate: now,
        endDate: endDate,
        autoRenew: false,
        paymentMethod: paymentMethod || 'manual',
        transactionId: transactionId || undefined,
        transferReceiptUrl: receiptUrl || undefined,
        transferReceiptFilename: receiptFilename || undefined,
        transferReceiptMetadata: receiptMetadata,
        price: primaryPlan.priceSar,
      });
      void notifyAdminSubscription({
        studentName: String((req.session as any)?.userEmail || userId),
        plan: primaryPlan.type,
        price: primaryPlan.priceSar,
        paymentMethod: paymentMethod || 'manual',
        status: 'pending',
      }).catch((error) =>
        console.error('Admin subscription WhatsApp notification failed:', error),
      );

      // إرسال إشعار للأدمن
      try {
        const sessionEmail = (req.session as any)?.userEmail || '';
        let studentName = sessionEmail;
        try {
          const allUsers = JSON.parse(fs.readFileSync("attached_assets/user.json", "utf-8"));
          const u = allUsers.find((x: any) => String(x.id) === String(userId) || x.email === sessionEmail);
          if (u) studentName = u.fullName || u.name || u.username || sessionEmail;
        } catch {}
        notifyAdminNewSubscription(studentName, sessionEmail, planType, paymentMethod || 'manual', !!receiptUrl).catch(() => {});
      } catch {}

      res.json({ success: true, subscription });
    } catch (error) {
      console.error('Error creating subscription:', error);
      const status = error instanceof PersistentMediaStorageUnavailableError ? 503 : 500;
      res.status(status).json({ error: error instanceof Error ? error.message : 'فشل في إنشاء الاشتراك' });
    }
  });

  // Upload receipt for existing subscription - Protected by RBAC
  app.post("/api/subscriptions/:id/upload-receipt", requireAuth, uploadReceipt.single('receipt'), async (req: Request, res: Response) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'لم يتم رفع أي ملف' });
      }

      const receipt = await storeMediaBuffer(req.file.buffer, {
        folder: 'qodratak/subscription-receipts',
        originalName: req.file.originalname,
        contentType: req.file.mimetype,
        legacyDirectory: uploadsDir,
        legacyUrlPrefix: '/api/uploads/receipts',
      });
      const receiptUrl = receipt.url;
      const receiptFilename = receipt.publicId || receipt.originalName || receipt.url;

      const subscription = await mongoStorage.updateSubscription(req.params.id, {
        transferReceiptUrl: receiptUrl,
        transferReceiptFilename: receiptFilename,
        transferReceiptMetadata: receipt,
      });

      if (!subscription) {
        return res.status(404).json({ error: 'الاشتراك غير موجود' });
      }

      // إرسال إشعار للأدمن عند رفع سند جديد
      try {
        const sessionEmail = (req.session as any)?.userEmail || '';
        let studentName = sessionEmail;
        let planName = (subscription as any)?.type || 'غير محدد';
        try {
          const allUsers = JSON.parse(fs.readFileSync("attached_assets/user.json", "utf-8"));
          const u = allUsers.find((x: any) => x.email === sessionEmail);
          if (u) studentName = u.fullName || u.name || u.username || sessionEmail;
        } catch {}
        notifyAdminReceiptUploaded(studentName, sessionEmail, planName).catch(() => {});
      } catch {}

      res.json({ success: true, subscription });
    } catch (error) {
      console.error('Error uploading receipt:', error);
      const status = error instanceof PersistentMediaStorageUnavailableError ? 503 : 500;
      res.status(status).json({ error: error instanceof Error ? error.message : 'فشل في رفع سند التحويل' });
    }
  });

  // Get user's subscriptions
  app.get("/api/subscriptions/user/:userId", async (req: Request, res: Response) => {
    try {
      const subscriptions = await mongoStorage.getUserSubscriptions(req.params.userId);
      res.json(subscriptions);
    } catch (error) {
      console.error('Error getting user subscriptions:', error);
      res.status(500).json({ error: 'فشل في جلب الاشتراكات' });
    }
  });

  // Check active subscription
  app.get("/api/subscriptions/active/:userId", async (req: Request, res: Response) => {
    try {
      const subscription = await mongoStorage.getActiveSubscription(req.params.userId);
      res.json({ hasActiveSubscription: !!subscription, subscription });
    } catch (error) {
      console.error('Error checking subscription:', error);
      res.status(500).json({ error: 'فشل في التحقق من الاشتراك' });
    }
  });

  // ── OTP & EMAIL VERIFICATION ──────────────────────────────────

  app.post('/api/auth/send-otp', async (req: Request, res: Response) => {
    try {
      const { email, fullName } = req.body;
      if (!email) {
        return res.status(400).json({ error: 'البريد الإلكتروني مطلوب' });
      }

      const otp = generateFourDigitOtp();
      const otpExpiry = new Date(Date.now() + 10 * 60 * 1000);

      await mongoStorage.setUserOTP(email, otp, otpExpiry);

      const { sendOTPEmail } = await import('./services/emailService');
      const sent = await sendOTPEmail(email, fullName || '', otp);

      if (!sent) {
        return res.status(500).json({ error: 'فشل في إرسال البريد الإلكتروني. تحقق من صحة البريد.' });
      }

      res.json({ success: true, message: 'تم إرسال رمز التحقق إلى بريدك الإلكتروني' });
    } catch (error) {
      console.error('Send OTP error:', error);
      res.status(500).json({ error: 'حدث خطأ أثناء إرسال رمز التحقق' });
    }
  });

  app.post('/api/auth/verify-otp', async (req: Request, res: Response) => {
    try {
      const { email, otp } = req.body;
      if (!email || !otp) {
        return res.status(400).json({ error: 'البريد الإلكتروني ورمز التحقق مطلوبان' });
      }

      const result = await mongoStorage.verifyUserOTP(email, otp);
      if (!result.success) {
        return res.status(400).json({ error: result.error });
      }

      const { sendWelcomeEmail } = await import('./services/emailService');
      try {
        const user = await mongoStorage.getUserByEmail(email);
        if (user) {
          await sendWelcomeEmail(email, user.fullName || user.username);
        }
      } catch (e) {}

      res.json({ success: true, message: 'تم التحقق من بريدك الإلكتروني بنجاح' });
    } catch (error) {
      console.error('Verify OTP error:', error);
      res.status(500).json({ error: 'حدث خطأ أثناء التحقق من الرمز' });
    }
  });

  app.post('/api/auth/activate-free-trial', async (req: Request, res: Response) => {
    try {
      const { userId, email } = req.body;
      if (!userId || !email) {
        return res.status(400).json({ error: 'معرف المستخدم والبريد مطلوبان' });
      }

      const alreadyUsed = await mongoStorage.checkFreeTrialUsed(email);
      if (alreadyUsed) {
        return res.status(400).json({ error: 'تم استخدام التجربة المجانية لهذا البريد الإلكتروني من قبل' });
      }

      const trialEndDate = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);

      await mongoStorage.activateFreeTrial(userId, email, trialEndDate);

      await mongoStorage.createSubscription({
        userId: userId,
        type: 'Pro',
        status: 'active',
        startDate: new Date(),
        endDate: trialEndDate,
        autoRenew: false,
        paymentMethod: 'manual',
        price: 0,
        notes: 'تجربة مجانية - مرتبطة ببريد: ' + email,
      });

      res.json({
        success: true,
        message: 'تم تفعيل التجربة المجانية لمدة 3 أيام',
        trialEndDate,
      });
    } catch (error) {
      console.error('Activate free trial error:', error);
      res.status(500).json({ error: 'فشل في تفعيل التجربة المجانية' });
    }
  });

  // ── STUDENT CHAT ──────────────────────────────────────────────

  app.get('/api/chat/messages', async (req: Request, res: Response) => {
    try {
      const { userId } = req.query;
      if (!userId) return res.status(400).json({ error: 'userId مطلوب' });

      const { getConnectionStatus } = await import('./mongodb/connection');
      if (!getConnectionStatus()) return res.json({ messages: [] });

      const { ChatMessage } = await import('./mongodb/models');
      const messages = await ChatMessage.find({
        $or: [
          { fromUserId: String(userId) },
          { toUserId: String(userId) }
        ]
      }).sort({ createdAt: 1 }).limit(100);

      await ChatMessage.updateMany(
        { toUserId: String(userId), isRead: false },
        { isRead: true }
      );

      res.json({ messages });
    } catch (error) {
      res.status(500).json({ error: 'فشل في جلب الرسائل' });
    }
  });

  app.post('/api/chat/send', async (req: Request, res: Response) => {
    try {
      const { fromUserId, fromUserName, content } = req.body;
      if (!fromUserId || !content?.trim()) {
        return res.status(400).json({ error: 'البيانات مطلوبة' });
      }

      const { getConnectionStatus } = await import('./mongodb/connection');
      if (!getConnectionStatus()) {
        return res.status(503).json({ error: 'خدمة الشات غير متاحة حالياً' });
      }

      const { ChatMessage } = await import('./mongodb/models');
      const message = await ChatMessage.create({
        fromUserId,
        fromUserName: fromUserName || 'طالب',
        fromUserRole: 'student',
        toUserId: 'admin',
        content: content.trim(),
        isRead: false,
      });

      const { wss } = await import('./websocket');
      wss.broadcastToAdmins({ type: 'new_message', message });

      res.status(201).json({ success: true, message });
    } catch (error) {
      res.status(500).json({ error: 'فشل في إرسال الرسالة' });
    }
  });

  app.get('/api/chat/unread-count', async (req: Request, res: Response) => {
    try {
      const { userId } = req.query;
      if (!userId) return res.status(400).json({ error: 'userId مطلوب' });

      const { getConnectionStatus } = await import('./mongodb/connection');
      if (!getConnectionStatus()) {
        return res.json({ count: 0 });
      }

      const { ChatMessage } = await import('./mongodb/models');
      const count = await ChatMessage.countDocuments({
        toUserId: String(userId),
        isRead: false,
      });

      res.json({ count });
    } catch (error) {
      res.json({ count: 0 });
    }
  });

  // ── WEBAUTHN ──────────────────────────────────────────────────

  app.post('/api/auth/webauthn/register-options', async (req: Request, res: Response) => {
    try {
      const { userId, username } = req.body;
      if (!userId || !username) {
        return res.status(400).json({ error: 'userId و username مطلوبان' });
      }

      const sessionEmail = (req.session as any)?.userEmail;
      let existingIds: string[] = [];
      if (sessionEmail) {
        const mongoUser = await mongoStorage.getUserByEmail(sessionEmail);
        existingIds = (mongoUser as any)?.webauthnCredentials?.map((c: any) => c.credentialID) || [];
      }

      const { getRegistrationOptions } = await import('./services/webauthnService');
      const requestOrigin = req.headers.origin || req.headers.referer?.replace(/\/$/, '').split('/').slice(0,3).join('/');
      const options = await getRegistrationOptions(String(userId), username, existingIds, requestOrigin);

      res.json(options);
    } catch (error: any) {
      console.error('WebAuthn register-options error:', error);
      res.status(500).json({ error: 'فشل في إنشاء خيارات التسجيل' });
    }
  });

  app.post('/api/auth/webauthn/register-verify', async (req: Request, res: Response) => {
    try {
      const { userId, response, deviceName } = req.body;
      if (!userId || !response) {
        return res.status(400).json({ error: 'البيانات مطلوبة' });
      }

      const { verifyRegistration } = await import('./services/webauthnService');
      const requestOrigin = req.headers.origin || req.headers.referer?.replace(/\/$/, '').split('/').slice(0,3).join('/');
      const result = await verifyRegistration(String(userId), response, requestOrigin);

      if (!result.verified) {
        return res.status(400).json({ error: 'فشل التحقق من البصمة' });
      }

      const { User } = await import('./mongodb/models');
      const sessionEmail = (req.session as any)?.userEmail;
      const bodyUserId = req.body.userId;

      if (!sessionEmail && !bodyUserId) {
        return res.status(401).json({ error: 'يجب تسجيل الدخول أولاً' });
      }

      const userQuery = sessionEmail
        ? { email: sessionEmail }
        : { $or: [{ _id: bodyUserId }, { id: bodyUserId }] };

      await User.findOneAndUpdate(
        userQuery,
        {
          $push: {
            webauthnCredentials: {
              credentialID: result.credentialID,
              credentialPublicKey: result.credentialPublicKey,
              counter: result.counter,
              deviceName: deviceName || 'جهازي',
              createdAt: new Date(),
            }
          },
          $setOnInsert: { username: sessionEmail, password: 'external-auth', email: sessionEmail, role: 'student' }
        },
        { upsert: true, new: true }
      );

      res.json({ success: true, message: 'تم تسجيل البصمة بنجاح' });
    } catch (error: any) {
      console.error('WebAuthn register-verify error:', error);
      res.status(500).json({ error: error.message || 'فشل التحقق من البصمة' });
    }
  });

  app.post('/api/auth/webauthn/login-options', async (req: Request, res: Response) => {
    try {
      const { email } = req.body;

      let credentialIds: string[] = [];
      if (email) {
        const { User } = await import('./mongodb/models');
        const user = await User.findOne({ email });
        credentialIds = user?.webauthnCredentials?.map((c: any) => c.credentialID) || [];
      }

      const { getAuthenticationOptions } = await import('./services/webauthnService');
      const requestOrigin = req.headers.origin || req.headers.referer?.replace(/\/$/, '').split('/').slice(0,3).join('/');
      const options = await getAuthenticationOptions(credentialIds, requestOrigin);

      res.json(options);
    } catch (error: any) {
      console.error('WebAuthn login-options error:', error);
      res.status(500).json({ error: 'فشل في إنشاء خيارات تسجيل الدخول' });
    }
  });

  app.post('/api/auth/webauthn/login-verify', async (req: Request, res: Response) => {
    try {
      const { email, response } = req.body;
      if (!email || !response) {
        return res.status(400).json({ error: 'البيانات مطلوبة' });
      }

      const { User } = await import('./mongodb/models');
      const user = await User.findOne({ email });
      if (!user) {
        return res.status(404).json({ error: 'البريد الإلكتروني غير موجود' });
      }

      const credentialID = response.id;
      const credential = user.webauthnCredentials?.find((c: any) => c.credentialID === credentialID);

      if (!credential) {
        return res.status(400).json({ error: 'البصمة غير مسجلة لهذا الحساب' });
      }

      const { verifyAuthentication } = await import('./services/webauthnService');
      const requestOrigin = req.headers.origin || req.headers.referer?.replace(/\/$/, '').split('/').slice(0,3).join('/');
      const result = await verifyAuthentication(response, {
        credentialID: credential.credentialID,
        credentialPublicKey: credential.credentialPublicKey,
        counter: credential.counter,
      }, requestOrigin);

      if (!result.verified) {
        return res.status(400).json({ error: 'فشل التحقق من البصمة' });
      }

      await User.findByIdAndUpdate(user._id, {
        'webauthnCredentials.$[elem].counter': result.newCounter,
        lastLogin: new Date(),
      }, {
        arrayFilters: [{ 'elem.credentialID': credentialID }]
      });

      // Look up the PostgreSQL user ID by email (for session compatibility)
      let pgUserId: number | string = user._id.toString();
      try {
        const pgUsers: any[] = JSON.parse(fs.readFileSync('attached_assets/user.json', 'utf8'));
        const pgUser = pgUsers.find((u: any) => u.email === user.email);
        if (pgUser) pgUserId = pgUser.id;
      } catch (_) {}

      const userData = {
        id: pgUserId,
        username: user.username || user.email,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        points: user.points,
        level: user.level,
      };

      (req.session as any).userId = pgUserId;
      (req.session as any).userEmail = user.email;
      (req.session as any).userRole = user.role;

      res.json({ success: true, user: userData });
    } catch (error: any) {
      console.error('WebAuthn login-verify error:', error);
      res.status(500).json({ error: error.message || 'فشل تسجيل الدخول بالبصمة' });
    }
  });

  app.get('/api/auth/webauthn/credentials', async (req: Request, res: Response) => {
    try {
      const sessionEmail = (req.session as any)?.userEmail;
      if (!sessionEmail) return res.status(401).json({ error: 'يجب تسجيل الدخول أولاً' });

      const { User } = await import('./mongodb/models');
      const user = await User.findOne({ email: sessionEmail });
      if (!user) return res.json({ credentials: [], hasCredentials: false });

      const credentials = (user.webauthnCredentials || []).map((c: any) => ({
        credentialID: c.credentialID,
        deviceName: c.deviceName || 'جهاز',
        createdAt: c.createdAt,
      }));

      res.json({ credentials, hasCredentials: credentials.length > 0 });
    } catch (error) {
      res.status(500).json({ error: 'فشل في جلب بيانات البصمة' });
    }
  });

  app.delete('/api/auth/webauthn/credentials/:credentialId', async (req: Request, res: Response) => {
    try {
      const sessionEmail = (req.session as any)?.userEmail;
      const { credentialId } = req.params;

      if (!sessionEmail) return res.status(401).json({ error: 'يجب تسجيل الدخول أولاً' });

      const { User } = await import('./mongodb/models');
      await User.findOneAndUpdate({ email: sessionEmail }, {
        $pull: { webauthnCredentials: { credentialID: credentialId } }
      });

      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: 'فشل في حذف البصمة' });
    }
  });

  // ========== PIN Endpoints ==========
  app.post('/api/auth/set-pin', async (req: Request, res: Response) => {
    try {
      const sessionEmail = (req.session as any)?.userEmail;
      if (!sessionEmail) return res.status(401).json({ error: 'يجب تسجيل الدخول أولاً' });
      const { pin } = req.body;
      if (!pin || !/^\d{6}$/.test(pin)) return res.status(400).json({ error: 'الرمز يجب أن يكون 6 أرقام' });
      const bcrypt = await import('bcryptjs');
      const pinHash = await bcrypt.default.hash(pin, 10);
      const { User } = await import('./mongodb/models');
      await User.findOneAndUpdate(
        { email: sessionEmail },
        { $set: { pinHash }, $setOnInsert: { username: sessionEmail, password: 'external-auth', email: sessionEmail, role: 'student' } },
        { upsert: true, new: true }
      );
      res.json({ success: true, message: 'تم تعيين الرمز السري بنجاح' });
    } catch (error) {
      console.error('set-pin error:', error);
      res.status(500).json({ error: 'فشل في تعيين الرمز السري' });
    }
  });

  app.post('/api/auth/verify-pin', async (req: Request, res: Response) => {
    try {
      const { pin } = req.body;
      if (!pin) return res.status(400).json({ error: 'بيانات ناقصة' });
      const sessionEmail = (req.session as any)?.userEmail;
      if (!sessionEmail) return res.status(401).json({ error: 'يجب تسجيل الدخول أولاً' });
      const { User } = await import('./mongodb/models');
      const user = await User.findOne({ email: sessionEmail }, { pinHash: 1 });
      if (!user?.pinHash) return res.status(404).json({ error: 'لم يتم تعيين رمز سري لهذا الحساب' });
      const bcrypt = await import('bcryptjs');
      const valid = await bcrypt.default.compare(pin, user.pinHash);
      if (!valid) return res.status(401).json({ error: 'رمز سري غير صحيح' });
      res.json({ success: true });
    } catch (error) {
      console.error('verify-pin error:', error);
      res.status(500).json({ error: 'فشل في التحقق من الرمز السري' });
    }
  });

  app.post('/api/auth/login-pin', async (req: Request, res: Response) => {
    try {
      const { email, pin } = req.body;
      if (!email || !pin) return res.status(400).json({ error: 'البريد والرمز مطلوبان' });
      if (!/^\d{6}$/.test(pin)) return res.status(400).json({ error: 'الرمز يجب أن يكون 6 أرقام' });
      const { User } = await import('./mongodb/models');
      const user = await User.findOne({ email: email.trim().toLowerCase() });
      if (!user) return res.status(404).json({ error: 'لا يوجد حساب بهذا البريد' });
      if (!user.pinHash) return res.status(404).json({ error: 'لم يتم تعيين رمز سري لهذا الحساب' });
      const bcrypt = await import('bcryptjs');
      const valid = await bcrypt.default.compare(pin, user.pinHash);
      if (!valid) return res.status(401).json({ error: 'رمز سري غير صحيح' });
      (req.session as any).userEmail = user.email;
      (req.session as any).userRole = user.role || 'student';
      const { password: _p, pinHash: _ph, ...safeUser } = user.toObject() as any;
      res.json({ success: true, user: safeUser });
    } catch (error) {
      console.error('login-pin error:', error);
      res.status(500).json({ error: 'فشل في تسجيل الدخول بالرمز السري' });
    }
  });

  // ========== 2FA Routes (TOTP / Email OTP / Push / Recovery) ==========

  // GET /api/auth/2fa/status  — current 2FA config for the logged-in user
  app.get('/api/auth/2fa/status', async (req: Request, res: Response) => {
    try {
      const sessionEmail = (req.session as any)?.userEmail;
      if (!sessionEmail) return res.status(401).json({ error: 'غير مصرح' });
      const { User } = await import('./mongodb/models');
      const user = await User.findOne({ email: sessionEmail }, {
        twoFactorEnabled: 1, twoFactorMethods: 1, totpSecret: 1, pinHash: 1,
        webauthnCredentials: 1, recoveryPassphrase: 1
      });
      if (!user) return res.status(404).json({ error: 'المستخدم غير موجود' });
      res.json({
        twoFactorEnabled: user.twoFactorEnabled || false,
        twoFactorMethods: user.twoFactorMethods || [],
        hasTOTP: !!user.totpSecret,
        hasPIN: !!user.pinHash,
        hasPasskey: (user.webauthnCredentials || []).length > 0,
        hasRecovery: !!user.recoveryPassphrase,
      });
    } catch (e) {
      console.error('2fa-status error:', e);
      res.status(500).json({ error: 'خطأ في السيرفر' });
    }
  });

  // GET /api/auth/security-status — check if user has any security method set up
  app.get('/api/auth/security-status', async (req: Request, res: Response) => {
    try {
      const sessionUserId = (req.session as any)?.userId;
      const sessionEmail = (req.session as any)?.userEmail;
      if (!sessionUserId && !sessionEmail) return res.status(401).json({ error: 'غير مصرح' });
      const { User } = await import('./mongodb/models');
      const isMongoId = sessionUserId && mongoose.Types.ObjectId.isValid(String(sessionUserId)) && String(sessionUserId).length === 24;
      const query = isMongoId ? { _id: sessionUserId } : { email: sessionEmail };
      const user = await User.findOne(query, { pinHash: 1, webauthnCredentials: 1, securitySetupDone: 1 });
      if (!user) return res.json({ hasPIN: false, hasBiometric: false, securitySetupDone: true, needsSetup: false });
      const hasPIN = !!user.pinHash;
      const hasBiometric = (user.webauthnCredentials || []).length > 0;
      res.json({
        hasPIN,
        hasBiometric,
        securitySetupDone: user.securitySetupDone || hasPIN || hasBiometric,
        needsSetup: !hasPIN && !hasBiometric && !user.securitySetupDone,
      });
    } catch (e) {
      console.error('security-status error:', e);
      res.status(500).json({ error: 'خطأ في السيرفر' });
    }
  });

  // POST /api/auth/security-setup/set-pin — set a PIN for security gate
  app.post('/api/auth/security-setup/set-pin', async (req: Request, res: Response) => {
    try {
      const sessionUserId = (req.session as any)?.userId;
      const sessionEmail = (req.session as any)?.userEmail;
      if (!sessionUserId && !sessionEmail) return res.status(401).json({ error: 'غير مصرح' });
      const { pin } = req.body;
      if (!pin || pin.length < 4) return res.status(400).json({ error: 'الرمز يجب أن يكون 4 أرقام على الأقل' });
      const bcrypt = await import('bcryptjs');
      const pinHash = await bcrypt.hash(pin, 10);
      const { User } = await import('./mongodb/models');
      const isMongoId2 = sessionUserId && mongoose.Types.ObjectId.isValid(String(sessionUserId)) && String(sessionUserId).length === 24;
      const query = isMongoId2 ? { _id: sessionUserId } : { email: sessionEmail };
      if (query.email || isMongoId2) await User.findOneAndUpdate(query, { pinHash, securitySetupDone: true });
      res.json({ success: true });
    } catch (e) {
      console.error('set-pin error:', e);
      res.status(500).json({ error: 'خطأ في السيرفر' });
    }
  });

  // POST /api/auth/security-setup/skip — user chooses to skip for now
  app.post('/api/auth/security-setup/skip', async (req: Request, res: Response) => {
    try {
      const sessionUserId = (req.session as any)?.userId;
      const sessionEmail = (req.session as any)?.userEmail;
      if (!sessionUserId && !sessionEmail) return res.status(401).json({ error: 'غير مصرح' });
      const { User } = await import('./mongodb/models');
      const isMongoId3 = sessionUserId && mongoose.Types.ObjectId.isValid(String(sessionUserId)) && String(sessionUserId).length === 24;
      const query = isMongoId3 ? { _id: sessionUserId } : { email: sessionEmail };
      if (query.email || isMongoId3) await User.findOneAndUpdate(query, { securitySetupDone: true });
      res.json({ success: true });
    } catch (e) {
      res.status(500).json({ error: 'خطأ في السيرفر' });
    }
  });

  // POST /api/auth/2fa/setup-totp  — generate secret + QR URI
  app.post('/api/auth/2fa/setup-totp', async (req: Request, res: Response) => {
    try {
      const sessionEmail = (req.session as any)?.userEmail;
      if (!sessionEmail) return res.status(401).json({ error: 'غير مصرح' });
      const otplib = await import('otplib/functional') as any;
      const secret: string = otplib.generateSecret({});
      const appName = 'قدراتك';
      const otpAuthUrl: string = otplib.generateURI({ label: sessionEmail, issuer: appName, secret });
      const QRCode = await import('qrcode');
      const qrDataUrl = await QRCode.default.toDataURL(otpAuthUrl);
      (req.session as any).pendingTotpSecret = secret;
      await new Promise<void>((resolve, reject) =>
        req.session.save((err) => err ? reject(err) : resolve())
      );
      res.json({ secret, qrDataUrl, otpAuthUrl });
    } catch (e) {
      console.error('setup-totp error:', e);
      res.status(500).json({ error: 'فشل إنشاء رمز TOTP' });
    }
  });

  // POST /api/auth/2fa/verify-totp-setup  — confirm first TOTP code
  app.post('/api/auth/2fa/verify-totp-setup', async (req: Request, res: Response) => {
    try {
      const sessionEmail = (req.session as any)?.userEmail;
      const pendingSecret = (req.session as any)?.pendingTotpSecret;
      if (!sessionEmail || !pendingSecret) return res.status(401).json({ error: 'جلسة منتهية' });
      const { code } = req.body;
      if (!code) return res.status(400).json({ error: 'الرمز مطلوب' });
      const otplib = await import('otplib/functional') as any;
      const result = otplib.verifySync({ token: String(code), secret: pendingSecret, epochTolerance: 90 });
      if (!result?.valid) return res.status(400).json({ error: 'رمز غير صحيح، تأكد من الوقت وأعد المحاولة' });
      const { User } = await import('./mongodb/models');
      await User.findOneAndUpdate(
        { email: sessionEmail },
        { $addToSet: { twoFactorMethods: 'totp' }, $set: { totpSecret: pendingSecret, twoFactorEnabled: true } }
      );
      delete (req.session as any).pendingTotpSecret;
      req.session.save(() => {});
      res.json({ success: true, message: 'تم تفعيل التحقق الثنائي بنجاح!' });
    } catch (e) {
      console.error('verify-totp-setup error:', e);
      res.status(500).json({ error: 'فشل تفعيل TOTP' });
    }
  });

  // POST /api/auth/2fa/disable-totp
  app.post('/api/auth/2fa/disable-totp', async (req: Request, res: Response) => {
    try {
      const sessionEmail = (req.session as any)?.userEmail;
      if (!sessionEmail) return res.status(401).json({ error: 'غير مصرح' });
      const { User } = await import('./mongodb/models');
      await User.findOneAndUpdate(
        { email: sessionEmail },
        { $unset: { totpSecret: '' }, $pull: { twoFactorMethods: 'totp' as any } }
      );
      const user = await User.findOne({ email: sessionEmail }, { twoFactorMethods: 1 });
      const methods = user?.twoFactorMethods || [];
      if (methods.length === 0) {
        await User.findOneAndUpdate({ email: sessionEmail }, { $set: { twoFactorEnabled: false } });
      }
      res.json({ success: true });
    } catch (e) {
      console.error('disable-totp error:', e);
      res.status(500).json({ error: 'فشل تعطيل TOTP' });
    }
  });

  // POST /api/auth/2fa/set-recovery  — set recovery passphrase
  app.post('/api/auth/2fa/set-recovery', async (req: Request, res: Response) => {
    try {
      const sessionEmail = (req.session as any)?.userEmail;
      if (!sessionEmail) return res.status(401).json({ error: 'غير مصرح' });
      const { passphrase } = req.body;
      if (!passphrase || passphrase.trim().length < 8) return res.status(400).json({ error: 'العبارة يجب أن تكون 8 أحرف على الأقل' });
      const bcrypt = await import('bcryptjs');
      const hash = await bcrypt.default.hash(passphrase.trim(), 10);
      const { User } = await import('./mongodb/models');
      await User.findOneAndUpdate({ email: sessionEmail }, {
        $set: { recoveryPassphrase: hash },
        $addToSet: { twoFactorMethods: 'recovery' }
      });
      res.json({ success: true, message: 'تم حفظ عبارة الاسترداد' });
    } catch (e) {
      console.error('set-recovery error:', e);
      res.status(500).json({ error: 'فشل حفظ عبارة الاسترداد' });
    }
  });

  // POST /api/auth/2fa/send-email-otp  — send Email OTP for 2FA login
  app.post('/api/auth/2fa/send-email-otp', async (req: Request, res: Response) => {
    try {
      const pending = (req.session as any)?.pending2FA;
      if (!pending?.userId) return res.status(401).json({ error: 'لا توجد جلسة تحقق نشطة' });
      const { User } = await import('./mongodb/models');
      const user = await User.findById(pending.userId);
      if (!user?.email) return res.status(404).json({ error: 'لا يوجد بريد إلكتروني مسجل' });
      const code = generateFourDigitOtp();
      const expiry = new Date(Date.now() + 10 * 60 * 1000);
      await User.findByIdAndUpdate(pending.userId, { $set: { otpCode: code, otpExpiry: expiry } });
      const sent = await sendOTPEmail(user.email, user.fullName || '', code);
      if (!sent) return res.status(500).json({ error: 'فشل إرسال الرمز' });
      res.json({ success: true, message: `تم إرسال الرمز إلى ${user.email.replace(/(.{2}).+(@.+)/, '$1***$2')}` });
    } catch (e) {
      console.error('send-email-otp error:', e);
      res.status(500).json({ error: 'فشل إرسال الرمز' });
    }
  });

  // POST /api/auth/2fa/push-challenge  — generate push challenge (3 choices)
  app.post('/api/auth/2fa/push-challenge', async (req: Request, res: Response) => {
    try {
      const pending = (req.session as any)?.pending2FA;
      if (!pending?.userId) return res.status(401).json({ error: 'لا توجد جلسة تحقق نشطة' });
      const correctCode = Math.floor(10 + Math.random() * 90);
      const decoys = new Set<number>([correctCode]);
      while (decoys.size < 3) decoys.add(Math.floor(10 + Math.random() * 90));
      const choices = Array.from(decoys).sort(() => Math.random() - 0.5);
      const { User } = await import('./mongodb/models');
      await User.findByIdAndUpdate(pending.userId, {
        $set: { pushChallenge: { code: correctCode, expiresAt: new Date(Date.now() + 5 * 60 * 1000) } }
      });
      (req.session as any).pending2FA = { ...pending, pushCode: correctCode };
      req.session.save(() => {});
      res.json({ choices });
    } catch (e) {
      console.error('push-challenge error:', e);
      res.status(500).json({ error: 'فشل إنشاء تحدي الموافقة' });
    }
  });

  // POST /api/auth/verify-2fa  — verify any 2FA method and complete login
  app.post('/api/auth/verify-2fa', async (req: Request, res: Response) => {
    try {
      const pending = (req.session as any)?.pending2FA;
      if (!pending?.userId) return res.status(401).json({ error: 'لا توجد جلسة تحقق نشطة' });
      const { method, code } = req.body;
      if (!method) return res.status(400).json({ error: 'طريقة التحقق مطلوبة' });
      const { User } = await import('./mongodb/models');
      const user = await User.findById(pending.userId);
      if (!user) return res.status(404).json({ error: 'المستخدم غير موجود' });
      let verified = false;

      if (method === 'totp') {
        if (!user.totpSecret) return res.status(400).json({ error: 'TOTP غير مفعّل' });
        const otplib = await import('otplib/functional') as any;
        const result = otplib.verifySync({ token: String(code), secret: user.totpSecret, epochTolerance: 90 });
        verified = result?.valid === true;
      } else if (method === 'email') {
        if (!user.otpCode || !user.otpExpiry) return res.status(400).json({ error: 'لم يتم إرسال رمز بعد' });
        if (new Date() > new Date(user.otpExpiry)) return res.status(400).json({ error: 'انتهت صلاحية الرمز' });
        verified = String(code) === String(user.otpCode);
        if (verified) await User.findByIdAndUpdate(user._id, { $unset: { otpCode: '', otpExpiry: '' } });
      } else if (method === 'push') {
        const pushCode = pending.pushCode ?? user.pushChallenge?.code;
        if (!pushCode) return res.status(400).json({ error: 'لا يوجد تحدي نشط' });
        if (user.pushChallenge?.expiresAt && new Date() > new Date(user.pushChallenge.expiresAt)) {
          return res.status(400).json({ error: 'انتهت صلاحية التحدي' });
        }
        verified = Number(code) === Number(pushCode);
        if (verified) await User.findByIdAndUpdate(user._id, { $unset: { pushChallenge: '' } });
      } else if (method === 'recovery') {
        if (!user.recoveryPassphrase) return res.status(400).json({ error: 'عبارة الاسترداد غير مضبوطة' });
        const bcrypt = await import('bcryptjs');
        verified = await bcrypt.default.compare(String(code), user.recoveryPassphrase);
      } else {
        return res.status(400).json({ error: 'طريقة تحقق غير معروفة' });
      }

      if (!verified) return res.status(401).json({ error: 'الرمز غير صحيح، حاول مجدداً' });

      // 2FA passed — complete login
      delete (req.session as any).pending2FA;
      (req.session as any).userId = String(user._id);
      (req.session as any).userEmail = user.email;
      (req.session as any).userRole = user.role || 'student';
      (req.session as any).clientIp = getClientIp(req);
      await new Promise<void>((resolve, reject) =>
        req.session.save((err) => err ? reject(err) : resolve())
      );
      const { password: _p, pinHash: _ph, totpSecret: _ts, recoveryPassphrase: _rp, otpCode: _oc, ...safeUser } = user.toObject() as any;
      res.json({ success: true, user: { ...safeUser, id: String(user._id) } });
    } catch (e) {
      console.error('verify-2fa error:', e);
      res.status(500).json({ error: 'فشل التحقق' });
    }
  });

  // ========== Password Reset ==========
  app.post('/api/auth/forgot-password', async (req: Request, res: Response) => {
    try {
      const { email } = req.body;
      if (!email) return res.status(400).json({ error: 'البريد الإلكتروني مطلوب' });
      const emailLower = email.trim().toLowerCase();

      const token = crypto.randomBytes(32).toString('hex');
      const expiry = new Date(Date.now() + 60 * 60 * 1000).toISOString();
      const appUrl = (process.env.APP_URL || 'http://localhost:5000').replace(/\/$/, '');
      const resetUrl = `${appUrl}/reset-password?token=${token}`;

      // Check user.json first
      let users: any[] = [];
      try { users = JSON.parse(fs.readFileSync("attached_assets/user.json", "utf-8")); } catch {}
      const userIdx = users.findIndex((u: any) => u.email?.toLowerCase() === emailLower);

      if (userIdx !== -1) {
        users[userIdx].resetPasswordToken = token;
        users[userIdx].resetPasswordTokenExpiry = expiry;
        fs.writeFileSync("attached_assets/user.json", JSON.stringify(users, null, 2));
        const fullName = users[userIdx].name || users[userIdx].fullName || 'الطالب';
        await sendPasswordResetEmail(emailLower, fullName, resetUrl);
        return res.json({ success: true, message: 'إذا كان البريد مسجلاً سيصلك رابط إعادة التعيين' });
      }

      // Check MongoDB
      try {
        const { User } = await import('./mongodb/models');
        const mongoUser = await User.findOne({ email: emailLower });
        if (mongoUser) {
          await User.findOneAndUpdate({ email: emailLower }, {
            resetPasswordToken: token,
            resetPasswordTokenExpiry: expiry
          });
          const fullName = mongoUser.fullName || mongoUser.username || 'الطالب';
          await sendPasswordResetEmail(emailLower, fullName, resetUrl);
          return res.json({ success: true, message: 'إذا كان البريد مسجلاً سيصلك رابط إعادة التعيين' });
        }
      } catch (mongoErr) {
        console.error('MongoDB forgot-password error:', mongoErr);
      }

      // Not found in either - still return success (security best practice)
      res.json({ success: true, message: 'إذا كان البريد مسجلاً سيصلك رابط إعادة التعيين' });
    } catch (error) {
      console.error('forgot-password error:', error);
      res.status(500).json({ error: 'حدث خطأ، حاول مرة أخرى' });
    }
  });

  app.post('/api/auth/reset-password', async (req: Request, res: Response) => {
    try {
      const { token, password } = req.body;
      if (!token || !password) return res.status(400).json({ error: 'البيانات ناقصة' });
      if (password.length < 6) return res.status(400).json({ error: 'كلمة المرور يجب أن تكون 6 أحرف على الأقل' });
      const passwordHash = await bcrypt.hash(password, 12);

      // Check user.json first
      try {
        const users = JSON.parse(fs.readFileSync("attached_assets/user.json", "utf-8"));
        const userIdx = users.findIndex((u: any) => u.resetPasswordToken === token);
        if (userIdx !== -1) {
          const expiry = users[userIdx].resetPasswordTokenExpiry;
          if (!expiry || new Date(expiry) < new Date()) {
            return res.status(400).json({ error: 'انتهت صلاحية الرابط، اطلب رابطاً جديداً' });
          }
          users[userIdx].password = passwordHash;
          delete users[userIdx].resetPasswordToken;
          delete users[userIdx].resetPasswordTokenExpiry;
          fs.writeFileSync("attached_assets/user.json", JSON.stringify(users, null, 2));
          return res.json({ success: true, message: 'تم تغيير كلمة المرور بنجاح' });
        }
      } catch {}

      // Check MongoDB
      try {
        const { User } = await import('./mongodb/models');
        const mongoUser = await User.findOne({ resetPasswordToken: token });
        if (!mongoUser) return res.status(400).json({ error: 'رابط غير صالح أو منتهي الصلاحية' });
        if (!mongoUser.resetPasswordTokenExpiry || new Date(mongoUser.resetPasswordTokenExpiry) < new Date()) {
          return res.status(400).json({ error: 'انتهت صلاحية الرابط، اطلب رابطاً جديداً' });
        }
        await User.findOneAndUpdate({ resetPasswordToken: token }, {
          password: passwordHash,
          $unset: { resetPasswordToken: 1, resetPasswordTokenExpiry: 1 }
        });
        return res.json({ success: true, message: 'تم تغيير كلمة المرور بنجاح' });
      } catch (mongoErr) {
        console.error('MongoDB reset-password error:', mongoErr);
      }

      return res.status(400).json({ error: 'رابط غير صالح أو منتهي الصلاحية' });
    } catch (error) {
      console.error('reset-password error:', error);
      res.status(500).json({ error: 'حدث خطأ، حاول مرة أخرى' });
    }
  });

  // ========== Daily Study Goal ==========
  function getKsaDateStr(): string {
    return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Riyadh' });
  }

  async function calcStreak(userId: string): Promise<{ current: number; longest: number; weekDays: boolean[] }> {
    const { DailyProgress } = await import('./mongodb/models');
    const docs = await DailyProgress.find({ userId, verifiedGoalCompleted: true })
      .select('date verifiedGoalTarget')
      .sort({ date: -1 })
      .lean();
    const targetByDate = new Map<string, number>(
      docs.map((record: any) => [String(record.date), normalizeDailyGoalTarget(record.verifiedGoalTarget)]),
    );
    const completedActivity = docs.map((record: any) => ({
      date: String(record.date),
      questionsAnswered: normalizeDailyGoalTarget(record.verifiedGoalTarget),
    }));
    return calculateVerifiedStudyDayStreak(completedActivity, getKsaDateStr(), targetByDate);
  }

  app.get('/api/daily-goal', async (req: Request, res: Response) => {
    try {
      const sessionUserId = (req.session as any)?.userId;
      if (!sessionUserId) return res.status(401).json({ error: 'يجب تسجيل الدخول' });
      const userId = String(sessionUserId);
      const { DailyGoal, DailyProgress } = await import('./mongodb/models');
      const [goalDoc, todayDoc, verifiedStudyDays] = await Promise.all([
        DailyGoal.findOne({ userId }).lean(),
        DailyProgress.findOne({ userId, date: getKsaDateStr() }).lean(),
        DailyProgress.countDocuments({ userId, verifiedQuestionsAnswered: { $gt: 0 } }),
      ]);
      const target = normalizeDailyGoalTarget((goalDoc as any)?.targetQuestions);
      const answered = Number((todayDoc as any)?.verifiedQuestionsAnswered || 0);
      const streak = await calcStreak(userId);
      res.json({
        target,
        answered,
        verifiedAnswered: answered,
        legacyAnswered: (todayDoc as any)?.questionsAnswered ?? 0,
        date: getKsaDateStr(),
        verifiedStudyDays,
        streak,
      });
    } catch (err) {
      res.status(500).json({ error: 'خطأ في جلب الهدف اليومي' });
    }
  });

  app.post('/api/daily-goal/set', async (req: Request, res: Response) => {
    try {
      const sessionUserId = (req.session as any)?.userId;
      if (!sessionUserId) return res.status(401).json({ error: 'يجب تسجيل الدخول' });
      const { target } = req.body;
      if (![5, 10, 20, 30, 50].includes(Number(target))) return res.status(400).json({ error: 'هدف غير صحيح' });
      const { DailyGoal, DailyProgress } = await import('./mongodb/models');
      await DailyGoal.findOneAndUpdate(
        { userId: String(sessionUserId) },
        { targetQuestions: Number(target), updatedAt: new Date() },
        { upsert: true, new: true }
      );
      const date = getKsaDateStr();
      const today = await DailyProgress.findOne({ userId: String(sessionUserId), date })
        .select('verifiedQuestionsAnswered verifiedGoalCompleted')
        .lean() as any;
      if (today && !today.verifiedGoalCompleted) {
        await DailyProgress.updateOne(
          { userId: String(sessionUserId), date },
          {
            $set: {
              verifiedGoalTarget: Number(target),
              ...(Number(today.verifiedQuestionsAnswered || 0) >= Number(target)
                ? { verifiedGoalCompleted: true }
                : {}),
              updatedAt: new Date(),
            },
          },
        );
      }
      res.json({ success: true, target: Number(target) });
    } catch (err) {
      res.status(500).json({ error: 'فشل في حفظ الهدف' });
    }
  });

  app.post('/api/daily-goal/record', async (req: Request, res: Response) => {
    try {
      const sessionUserId = (req.session as any)?.userId;
      if (!sessionUserId) return res.status(401).json({ error: 'يجب تسجيل الدخول' });
      const userId = String(sessionUserId);
      const rawAttemptIds = Array.isArray(req.body?.attemptIds) ? req.body.attemptIds : [];
      const attemptIds = [...new Set<string>(rawAttemptIds.map((value: unknown) => String(value)))];
      if (!attemptIds.length || attemptIds.length > 100 ||
          attemptIds.some((id) => !mongoose.Types.ObjectId.isValid(id))) {
        return res.status(400).json({ error: 'أرسل معرّفات محاولات محفوظة وصالحة فقط.' });
      }
      const { LearningAttempt } = await import('../mongodb/learningProfileModels');
      const attempts = await LearningAttempt.find({
        _id: { $in: attemptIds },
        studentId: userId,
        isAnswered: true,
      }).select('questionId createdAt').lean() as any[];
      if (attempts.length !== attemptIds.length) {
        return res.status(403).json({ error: 'لا يمكن احتساب محاولات غير محفوظة لهذا الحساب.' });
      }
      await mapWithConcurrency(attempts, 8, (attempt) =>
        recordVerifiedDailyStudyQuestion(userId, String(attempt.questionId), new Date(attempt.createdAt)),
      );
      const { DailyGoal, DailyProgress } = await import('./mongodb/models');
      const [goalDoc, todayDoc] = await Promise.all([
        DailyGoal.findOne({ userId }).select('targetQuestions').lean() as any,
        DailyProgress.findOne({ userId, date: getKsaDateStr() })
          .select('verifiedQuestionsAnswered verifiedGoalCompleted')
          .lean() as any,
      ]);
      const target = normalizeDailyGoalTarget(goalDoc?.targetQuestions);
      const answered = Number(todayDoc?.verifiedQuestionsAnswered) || 0;
      return res.json({
        success: true,
        answered,
        verifiedAnswered: answered,
        target,
        completed: Boolean(todayDoc?.verifiedGoalCompleted),
      });
    } catch (err) {
      res.status(500).json({ error: 'فشل في تسجيل التقدم' });
    }
  });

  app.get('/api/daily-goal/history', async (req: Request, res: Response) => {
    try {
      const sessionUserId = (req.session as any)?.userId;
      if (!sessionUserId) return res.status(401).json({ error: 'يجب تسجيل الدخول' });
      const days = Math.min(400, Math.max(7, parseInt(String(req.query.days || '30'))));
      const { DailyProgress } = await import('./mongodb/models');
      const records = await DailyProgress.find({ userId: String(sessionUserId) })
        .sort({ date: -1 }).limit(days).lean() as any[];
      const history = records.map((record) => ({
        date: record.date,
        questionsAnswered: Number(record.verifiedQuestionsAnswered || 0),
        verifiedQuestionsAnswered: Number(record.verifiedQuestionsAnswered || 0),
        completedGoal: Boolean(record.verifiedGoalCompleted),
        verifiedGoalCompleted: Boolean(record.verifiedGoalCompleted),
        goalTarget: Number(record.verifiedGoalTarget || record.goalTarget || 20),
        legacyQuestionsAnswered: Number(record.questionsAnswered || 0),
      }));
      res.json({ history });
    } catch (err) {
      res.status(500).json({ error: 'خطأ' });
    }
  });

  // ========== Telegram Login ==========
  // Start Telegram Bot-based login (generates deep link, no domain whitelisting needed)
  app.post('/api/auth/telegram-start-login', async (req: Request, res: Response) => {
    try {
      const { randomBytes } = await import('crypto');
      const sessionId = randomBytes(16).toString('hex');
      const botUsername = process.env.TELEGRAM_BOT_USERNAME || 'qodrataksite_bot';
      const deepLink = `https://t.me/${botUsername}?start=login_${sessionId}`;
      res.json({ sessionId, deepLink });
    } catch (error) {
      res.status(500).json({ error: 'فشل في إنشاء رابط تسجيل الدخول' });
    }
  });

  // Poll for Telegram login completion
  app.get('/api/auth/telegram-poll/:sessionId', async (req: Request, res: Response) => {
    try {
      const { sessionId } = req.params;
      const session = telegramLoginSessions.get(sessionId);
      if (!session) {
        return res.json({ status: 'pending' });
      }
      // Session found — proceed with login
      telegramLoginSessions.delete(sessionId);
      const { telegramId, telegramUsername, fullName } = session;

      // Check existing users
      let users: any[] = [];
      try { users = JSON.parse(fs.readFileSync("attached_assets/user.json", "utf-8")); } catch {}
      let fileUser = users.find((u: any) =>
        u.telegramId === telegramId ||
        (telegramUsername && u.telegramUsername && u.telegramUsername.toLowerCase() === telegramUsername.toLowerCase())
      );
      let mongoUser: any = null;
      try {
        const { User } = await import('./mongodb/models');
        mongoUser = await User.findOne({ $or: [
          { telegramId },
          ...(telegramUsername ? [{ telegramUsername: telegramUsername.toLowerCase() }] : [])
        ]});
      } catch {}

      let loginUser: any = null;
      if (fileUser) {
        if (!fileUser.telegramId) { fileUser.telegramId = telegramId; fs.writeFileSync("attached_assets/user.json", JSON.stringify(users, null, 2)); }
        loginUser = fileUser;
      } else if (mongoUser) {
        loginUser = { id: mongoUser._id.toString(), name: mongoUser.fullName || mongoUser.username, email: mongoUser.email, role: mongoUser.role, subscription: (mongoUser as any).subscription };
      } else {
        return res.json({
          status: 'needs_profile',
          telegramData: { telegramId, telegramUsername: telegramUsername || '', firstName: session.firstName, lastName: session.lastName, fullName: fullName || '', photoUrl: '' }
        });
      }

      (req.session as any).userId = loginUser.id;
      (req.session as any).userEmail = loginUser.email;
      (req.session as any).userRole = loginUser.role || 'student';
      (req.session as any).clientIp = getClientIp(req);

      await new Promise<void>((resolve, reject) => {
        req.session.save((err) => { if (err) reject(err); else resolve(); });
      });

      const { password: _p, ...safe } = loginUser;
      return res.json({ status: 'success', user: safe });
    } catch (error) {
      console.error('telegram-poll error:', error);
      res.status(500).json({ error: 'خطأ في فحص حالة تسجيل الدخول' });
    }
  });

  app.post('/api/auth/telegram-login', async (req: Request, res: Response) => {
    try {
      const data = req.body;
      const botToken = process.env.TELEGRAM_BOT_TOKEN;
      if (!botToken) return res.status(500).json({ error: 'Telegram غير مهيأ' });

      // Verify hash
      const { hash, ...authData } = data;
      const checkString = Object.keys(authData)
        .sort()
        .map(k => `${k}=${authData[k]}`)
        .join('\n');
      const secretKey = crypto.createHash('sha256').update(botToken).digest();
      const computedHash = crypto.createHmac('sha256', secretKey).update(checkString).digest('hex');
      if (computedHash !== hash) {
        return res.status(401).json({ error: 'بيانات تيليجرام غير صالحة' });
      }

      // Check auth_date not older than 1 day
      const authDate = parseInt(authData.auth_date, 10);
      if (Date.now() / 1000 - authDate > 86400) {
        return res.status(401).json({ error: 'انتهت صلاحية جلسة تيليجرام' });
      }

      const telegramId = String(authData.id);
      const telegramUsername = authData.username || '';
      const fullName = [authData.first_name, authData.last_name].filter(Boolean).join(' ');

      // 1) Check file users by telegramId or telegramUsername
      let users: any[] = [];
      try { users = JSON.parse(fs.readFileSync("attached_assets/user.json", "utf-8")); } catch {}
      let fileUser = users.find((u: any) =>
        u.telegramId === telegramId ||
        (telegramUsername && u.telegramUsername && u.telegramUsername.toLowerCase() === telegramUsername.toLowerCase())
      );

      // 2) Check MongoDB
      let mongoUser: any = null;
      try {
        const { User } = await import('./mongodb/models');
        mongoUser = await User.findOne({ $or: [
          { telegramId },
          ...(telegramUsername ? [{ telegramUsername: telegramUsername.toLowerCase() }] : [])
        ]});
      } catch {}

      let loginUser: any = null;

      if (fileUser) {
        // Update telegramId if not set
        if (!fileUser.telegramId) {
          fileUser.telegramId = telegramId;
          fs.writeFileSync("attached_assets/user.json", JSON.stringify(users, null, 2));
        }
        loginUser = fileUser;
      } else if (mongoUser) {
        loginUser = { id: mongoUser._id.toString(), name: mongoUser.fullName || mongoUser.username, email: mongoUser.email, role: mongoUser.role, subscription: mongoUser.subscription };
      } else {
        // New user — require profile completion (email + OTP + password)
        return res.status(202).json({
          needsProfile: true,
          telegramData: {
            telegramId,
            telegramUsername: telegramUsername || '',
            firstName: authData.first_name || '',
            lastName: authData.last_name || '',
            fullName: fullName || '',
            photoUrl: authData.photo_url || ''
          }
        });
      }

      // Set session
      (req.session as any).userId = loginUser.id;
      (req.session as any).userEmail = loginUser.email;
      (req.session as any).userRole = loginUser.role || 'student';
      (req.session as any).clientIp = getClientIp(req);

      req.session.save((err) => {
        if (err) return res.status(500).json({ error: 'خطأ في حفظ الجلسة' });
        const { password: _p, ...safe } = loginUser;
        res.json(safe);
      });
    } catch (error) {
      console.error('telegram-login error:', error);
      res.status(500).json({ error: 'حدث خطأ في تسجيل الدخول عبر تيليجرام' });
    }
  });

  // ========== Telegram Complete Registration ==========
  app.post('/api/auth/telegram-complete', async (req: Request, res: Response) => {
    try {
      const { telegramId, telegramUsername, fullName, photoUrl, email, otp, password } = req.body;
      if (!telegramId || !email || !otp || !password) {
        return res.status(400).json({ error: 'جميع الحقول مطلوبة' });
      }
      if (password.length < 6) {
        return res.status(400).json({ error: 'كلمة المرور يجب أن تكون 6 أحرف على الأقل' });
      }
      const emailLower = email.trim().toLowerCase();

      // Verify OTP (using MongoDB-backed store)
      const record = await getSignupOTP(emailLower);
      if (!record) {
        return res.status(400).json({ error: 'لم يتم طلب رمز تحقق لهذا البريد. أرسل الرمز مجدداً.' });
      }
      if (new Date() > new Date(record.expiry)) {
        await deleteSignupOTP(emailLower);
        return res.status(400).json({ error: 'انتهت صلاحية الرمز. أعد الإرسال.' });
      }
      if (record.otp !== otp.trim()) {
        return res.status(400).json({ error: 'رمز التحقق غير صحيح' });
      }

      // Check email not already used
      let users: any[] = [];
      try { users = JSON.parse(fs.readFileSync("attached_assets/user.json", "utf-8")); } catch {}
      if (users.some((u: any) => u.email?.toLowerCase() === emailLower)) {
        return res.status(400).json({ error: 'البريد الإلكتروني مستخدم بالفعل' });
      }

      const hashedPassword = await bcrypt.hash(password, 10);
      const today = new Date();
      const trialEndDate = new Date(
        today.getTime() + TRIAL_CONFIG.TRIAL_DURATION_DAYS * 24 * 60 * 60 * 1000,
      );
      const newUserId = users.length + 1;

      const newUser: any = {
        id: newUserId,
        name: fullName || `مستخدم تيليجرام ${telegramId}`,
        fullName: fullName || `مستخدم تيليجرام ${telegramId}`,
        email: emailLower,
        telegramId: String(telegramId),
        telegramUsername: telegramUsername || undefined,
        telegramPhoto: photoUrl || undefined,
        role: 'student',
        password: hashedPassword,
        subscription: {
          type: 'trial',
          status: 'active',
          startDate: today.toISOString(),
          endDate: trialEndDate.toISOString(),
          trialDays: TRIAL_CONFIG.TRIAL_DURATION_DAYS,
        },
        trialUsed: true,
        trialStartDate: today.toISOString(),
        trialEndDate: trialEndDate.toISOString(),
        points: 100,
        level: 1,
        testsTaken: 0,
        averageScore: 0,
        folders: [],
        achievements: [],
        pointsHistory: [{ points: 100, reason: 'مكافأة الترحيب', date: today.toISOString() }],
        testHistory: [],
        savedQuestions: [],
        createdAt: today.toISOString()
      };
      users.push(newUser);
      fs.writeFileSync("attached_assets/user.json", JSON.stringify(users, null, 2));
      try { await storage.updateLeaderboardEntry(newUser.id, 0, newUser.name); } catch {}

      // Clear OTP
      await deleteSignupOTP(emailLower);

      (req.session as any).userId = newUser.id;
      (req.session as any).userEmail = newUser.email;
      (req.session as any).userRole = 'student';
      (req.session as any).clientIp = getClientIp(req);

      req.session.save((err) => {
        if (err) return res.status(500).json({ error: 'خطأ في حفظ الجلسة' });
        const { password: _p, ...safe } = newUser;
        res.status(201).json(safe);
      });
    } catch (error) {
      console.error('telegram-complete error:', error);
      res.status(500).json({ error: 'حدث خطأ في إكمال التسجيل' });
    }
  });

  // ========== Helper: Get user email by userId ==========
  async function getUserEmailById(userId: string, req: Request): Promise<{ userEmail: string | null; userFullName: string }> {
    const sessionEmail = (req.session as any)?.userEmail;
    try {
      // Try MongoDB first
      const { User } = await import('./mongodb/models');
      const isValidMongoId = mongoose.Types.ObjectId.isValid(String(userId)) && String(userId).length === 24;
      const mongoQuery = isValidMongoId
        ? { $or: [{ _id: userId }, ...(sessionEmail ? [{ email: sessionEmail }] : [])] }
        : (sessionEmail ? { email: sessionEmail } : null);
      const mongoUser = mongoQuery ? await User.findOne(mongoQuery) : null;
      if (mongoUser?.email) {
        return { userEmail: mongoUser.email, userFullName: mongoUser.fullName || mongoUser.username || 'الطالب' };
      }
    } catch {}
    // Fallback: user.json
    try {
      const usersData = JSON.parse(fs.readFileSync('attached_assets/user.json', 'utf8'));
      const fileUser = usersData.find((u: any) => String(u.id) === String(userId) || (sessionEmail && u.email === sessionEmail));
      if (fileUser?.email) {
        return { userEmail: fileUser.email, userFullName: fileUser.name || fileUser.username || 'الطالب' };
      }
    } catch {}
    return { userEmail: sessionEmail || null, userFullName: 'الطالب' };
  }

  // ========== Exam Booking Endpoints ==========
  app.post('/api/exam-bookings', async (req: Request, res: Response) => {
    try {
      const sessionUserId = (req.session as any)?.userId;
      if (!sessionUserId) return res.status(401).json({ error: 'يجب تسجيل الدخول أولاً' });
      const { scheduledAt, examType } = req.body;
      if (!scheduledAt) return res.status(400).json({ error: 'يرجى تحديد موعد الاختبار' });
      const date = new Date(scheduledAt);
      const now = new Date();
      const minBookingTime = new Date(now.getTime() + 10 * 60 * 1000);
      if (date < minBookingTime) {
        return res.status(400).json({ error: 'يجب الحجز قبل الاختبار بـ 10 دقائق على الأقل' });
      }
      const booking = await mongoStorage.createExamBooking(String(sessionUserId), date, examType);

      // Send booking confirmation email
      try {
        const { userEmail, userFullName } = await getUserEmailById(String(sessionUserId), req);
        if (userEmail) {
          const { sendExamBookingConfirmation } = await import('./services/emailService');
          const sent = await sendExamBookingConfirmation(userEmail, userFullName, date, String((booking as any)._id));
          if (sent) {
            await (booking as any).updateOne({ confirmationEmailSent: true });
            console.log(`📧 تأكيد الحجز أُرسل إلى ${userEmail}`);
          }
        }
      } catch (emailErr) {
        console.error('خطأ في إرسال بريد تأكيد الحجز:', emailErr);
      }

      // Send transactional WhatsApp confirmation through the central 3-second queue.
      try {
        const { sendStudentWhatsAppNotification } = await import('../services/studentWhatsAppNotifications');
        const formattedDate = date.toLocaleString('ar-SA', {
          timeZone: 'Asia/Riyadh',
          dateStyle: 'full',
          timeStyle: 'short',
        });
        const whatsappResult = await sendStudentWhatsAppNotification(String(sessionUserId), {
          title: 'تم تأكيد حجز الاختبار',
          body: [
            'تم تسجيل حجزك بنجاح في منصة قدراتك.',
            `موعد الاختبار: ${formattedDate}`,
            'سنرسل لك تذكيراً قبل الموعد بساعة.',
            'بالتوفيق 🌟',
          ].join('\n'),
          link: '/book-exam',
          type: 'exam',
          whatsappKind: 'customer_booking',
        });
        if (whatsappResult.sent) {
          await (booking as any).updateOne({ confirmationWhatsAppSent: true });
        }
      } catch (whatsappError) {
        console.error('خطأ في إرسال تأكيد الحجز عبر WhatsApp:', whatsappError);
      }

      res.json({ success: true, booking });
    } catch (error: any) {
      res.status(400).json({ error: error.message || 'فشل في إنشاء الحجز' });
    }
  });

  app.get('/api/exam-bookings/active', async (req: Request, res: Response) => {
    try {
      const sessionUserId = (req.session as any)?.userId;
      if (!sessionUserId) return res.status(401).json({ error: 'يجب تسجيل الدخول أولاً' });
      const booking = await mongoStorage.getUserActiveBooking(String(sessionUserId));
      res.json({ booking });
    } catch (error) {
      res.status(500).json({ error: 'فشل في جلب الحجز' });
    }
  });

  app.get('/api/exam-bookings/history', async (req: Request, res: Response) => {
    try {
      const sessionUserId = (req.session as any)?.userId;
      if (!sessionUserId) return res.status(401).json({ error: 'يجب تسجيل الدخول أولاً' });
      const bookings = await mongoStorage.getUserExamHistory(String(sessionUserId));
      res.json({ bookings });
    } catch (error) {
      res.status(500).json({ error: 'فشل في جلب السجل' });
    }
  });

  app.get('/api/exam-bookings/slots', async (req: Request, res: Response) => {
    try {
      const { date } = req.query;
      if (!date) return res.status(400).json({ error: 'يرجى تحديد التاريخ' });
      const from = new Date(`${date}T00:00:00+03:00`);
      const to = new Date(`${date}T23:59:59.999+03:00`);
      const booked = await mongoStorage.getAllExamBookingsForSlots(from, to);
      const bookedTimes = booked.map((b: any) => new Date(b.scheduledAt).toISOString());
      res.json({ bookedSlots: bookedTimes });
    } catch (error) {
      res.status(500).json({ error: 'فشل في جلب المواعيد' });
    }
  });

  app.get('/api/exam-bookings/:id', async (req: Request, res: Response) => {
    try {
      const sessionUserId = (req.session as any)?.userId;
      if (!sessionUserId) return res.status(401).json({ error: 'يجب تسجيل الدخول أولاً' });
      const booking = await mongoStorage.getExamBookingById(req.params.id);
      if (!booking) return res.status(404).json({ error: 'الحجز غير موجود' });
      if (String(booking.userId) !== String(sessionUserId)) return res.status(403).json({ error: 'غير مصرح' });
      const payload = typeof (booking as any).toObject === 'function' ? (booking as any).toObject() : booking;
      // Existing completed records keep their historical roster; new/live Namer runs use 5 × 25.
      res.json({ booking: ['pending', 'active', 'in_progress'].includes(booking.status)
        ? { ...payload, totalQuestions: 125 } : payload });
    } catch (error) {
      res.status(500).json({ error: 'فشل في جلب الحجز' });
    }
  });

  app.delete('/api/exam-bookings/:id', async (req: Request, res: Response) => {
    try {
      const sessionUserId = (req.session as any)?.userId;
      if (!sessionUserId) return res.status(401).json({ error: 'يجب تسجيل الدخول أولاً' });
      const cancelled = await mongoStorage.cancelExamBooking(req.params.id, String(sessionUserId));
      if (!cancelled) return res.status(400).json({ error: 'لا يمكن إلغاء هذا الحجز' });
      res.json({ success: true, message: 'تم إلغاء الحجز بنجاح' });
    } catch (error) {
      res.status(500).json({ error: 'فشل في إلغاء الحجز' });
    }
  });

  app.post('/api/exam-bookings/:id/object', async (req: Request, res: Response) => {
    try {
      const sessionUserId = (req.session as any)?.userId;
      if (!sessionUserId) return res.status(401).json({ error: 'يجب تسجيل الدخول أولاً' });
      const { reason } = req.body;
      if (!reason?.trim()) return res.status(400).json({ error: 'يرجى تقديم سبب الاعتراض' });
      const { ExamBooking } = await import('./mongodb/models');
      const booking = await ExamBooking.findById(req.params.id);
      if (!booking || String(booking.userId) !== String(sessionUserId)) {
        return res.status(403).json({ error: 'غير مصرح بتقديم اعتراض على هذا الحجز' });
      }
      if (booking.status !== 'completed') {
        return res.status(400).json({ error: 'يمكن الاعتراض فقط على الاختبارات المكتملة' });
      }
      if ((booking as any).hasObjection) {
        return res.status(400).json({ error: 'تم تقديم اعتراض مسبقاً على هذا الاختبار' });
      }
      await ExamBooking.findByIdAndUpdate(req.params.id, {
        $set: {
          hasObjection: true,
          objectionReason: reason.trim(),
          objectionAt: new Date(),
          aiReviewDone: false,
          resultVisibleAt: new Date(Date.now() + 15 * 60 * 1000),
        }
      });
      // Recheck the server-owned answer snapshot; AI cannot override grades.
      setTimeout(async () => {
        try {
          const { reviewExamBooking } = await import('./services/aiExamReview');
          const fresh = await ExamBooking.findById(req.params.id).lean() as any;
          if (fresh) {
            const result = await reviewExamBooking(fresh);
            await mongoStorage.updateExamBookingAfterAiReview(req.params.id, {
              sectionResults: result.correctedSectionResults,
              totalScore: result.correctedTotalScore,
              verbalScore: result.correctedVerbalScore,
              quantScore: result.correctedQuantScore,
              totalScoreOutOf100: result.correctedTotalScoreOutOf100,
              verbalPercent: result.correctedVerbalPercent,
              quantPercent: result.correctedQuantPercent,
              correctAnswers: result.correctedCorrectAnswers,
              wrongAnswers: result.correctedWrongAnswers,
              skippedAnswers: result.correctedSkippedAnswers,
            });
            await ExamBooking.findByIdAndUpdate(req.params.id, {
              $set: { aiReviewDone: true, resultVisibleAt: new Date() }
            });
            console.log(`✅ [Objection] Re-review completed for booking ${req.params.id}`);
          }
        } catch (err) {
          console.error('[Objection] Re-review error:', err);
        }
      }, 1000);
      res.json({ success: true, message: 'تم تقديم الاعتراض. سيتم إعادة التصحيح بمفاتيح الإجابات المحفوظة دون تغييرها تلقائيًا بالذكاء الاصطناعي.' });
    } catch (error) {
      console.error('objection error:', error);
      res.status(500).json({ error: 'فشل في تقديم الاعتراض' });
    }
  });

  app.post('/api/exam-bookings/:id/activate', async (req: Request, res: Response) => {
    try {
      const sessionUserId = (req.session as any)?.userId;
      if (!sessionUserId) return res.status(401).json({ error: 'يجب تسجيل الدخول أولاً' });
      const booking = await mongoStorage.getExamBookingById(req.params.id);
      if (!booking || String(booking.userId) !== String(sessionUserId)) return res.status(403).json({ error: 'غير مصرح' });
      const now = new Date();
      const scheduledAt = new Date(booking.scheduledAt);
      const diffMs = scheduledAt.getTime() - now.getTime();
      if (diffMs > 5 * 60 * 1000) {
        return res.status(400).json({ error: 'لم يحن موعد الاختبار بعد' });
      }
      await mongoStorage.activateExamBooking(req.params.id);

      // Send exam start email
      try {
        const { userEmail, userFullName } = await getUserEmailById(String(sessionUserId), req);
        if (userEmail) {
          const { sendExamStartEmail } = await import('./services/emailService');
          const sent = await sendExamStartEmail(userEmail, userFullName, new Date(booking.scheduledAt));
          if (sent) {
            await (booking as any).updateOne({ startEmailSent: true });
            console.log(`📧 بريد بدء الاختبار أُرسل إلى ${userEmail}`);
          }
        }
      } catch (emailErr) {
        console.error('خطأ في إرسال بريد بدء الاختبار:', emailErr);
      }

      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: 'فشل في تفعيل الحجز' });
    }
  });

  app.post('/api/exam-bookings/:id/submit', async (req: Request, res: Response) => {
    try {
      const sessionUserId = (req.session as any)?.userId;
      if (!sessionUserId) return res.status(401).json({ error: 'يجب تسجيل الدخول أولاً' });
      const {
        sectionResults, totalScore, verbalScore, quantScore,
        totalScoreOutOf100, verbalPercent, quantPercent,
        correctAnswers, wrongAnswers, skippedAnswers,
        cheatingFlag, cheatingViolations, questionIds
      } = req.body;

      const booking = await mongoStorage.submitExamBooking(req.params.id, String(sessionUserId), {
        sectionResults, totalScore, verbalScore, quantScore,
        totalScoreOutOf100, verbalPercent, quantPercent,
        correctAnswers, wrongAnswers, skippedAnswers,
        cheatingFlag: !!cheatingFlag, cheatingViolations: cheatingViolations || 0,
        questionIds: questionIds || [],
      });

      if (!booking) return res.status(404).json({ error: 'الحجز غير موجود' });

      if (questionIds?.length) {
        await mongoStorage.markQuestionsAsSeen(sessionUserId, questionIds);
      }

      const sessionEmail = (req.session as any)?.userEmail;
      const { User } = await import('./mongodb/models');

      if (sessionEmail) {
        await User.findOneAndUpdate(
          { email: sessionEmail },
          { $inc: { totalTestsTaken: 1, points: Math.max(0, (correctAnswers || 0) * 10 - (wrongAnswers || 0)) } }
        );
      }

      // Auto-save wrong questions to a folder
      try {
        const wrongQIds: number[] = [];
        if (sectionResults?.length) {
          sectionResults.forEach((sec: any) => {
            const questionsList = sec.questions || sec.questionDetails || [];
            if (questionsList.length) {
              questionsList.forEach((q: any) => {
                if (!q.isCorrect && q.questionId) wrongQIds.push(Number(q.questionId));
              });
            }
          });
        }
        if (wrongQIds.length > 0) {
          const examDate = new Date(booking.scheduledAt).toLocaleDateString('ar-SA', { year: 'numeric', month: 'short', day: 'numeric' });
          const examNumber = (booking as any).bookingNumber || req.params.id.slice(-6).toUpperCase();
          const folderName = `أخطاء اختبار ${examNumber} - ${examDate}`;
          const folder = await mongoStorage.createFolder({
            userId: String(sessionUserId),
            name: folderName,
            description: `أسئلة أخطأت فيها في الاختبار المجدول بتاريخ ${examDate}`,
            color: '#ef4444',
            icon: '📝',
          });
          await mongoStorage.addQuestionsToFolderBulk(String(folder._id), wrongQIds);
        }
      } catch (folderErr) {
        console.error('Auto-save mistakes folder error:', folderErr);
      }

      // جدولة مراجعة الذكاء الاصطناعي وإرسال البريد بعد 10-15 دقيقة
      if (!cheatingFlag) {
        const bookingId = req.params.id;
        const delayMs = (booking.resultVisibleAt
          ? new Date(booking.resultVisibleAt).getTime() - Date.now()
          : 12 * 60 * 1000);
        const safeDelay = Math.max(delayMs, 0);
        const userIdStr = String(sessionUserId);
        scheduleAiReviewAndEmail(bookingId, userIdStr).catch(e =>
          console.error('[AI Review Schedule] error:', e)
        );
        console.log(`🤖 مراجعة الذكاء الاصطناعي مجدولة بعد ${Math.round(safeDelay / 60000)} دقيقة للحجز ${bookingId}`);
      }

      res.json({ success: true, booking, emailSent: false });
    } catch (error) {
      console.error('Submit exam error:', error);
      res.status(500).json({ error: 'فشل في تسليم الاختبار' });
    }
  });

  // ========== AI Service Endpoints ==========

  app.post('/api/ai/chat', async (req: Request, res: Response) => {
    try {
      const sessionUserId = (req.session as any)?.userId;
      const { messages, systemContext } = req.body;
      if (!Array.isArray(messages)) return res.status(400).json({ error: 'messages required' });
      const { aiChat } = await import('./services/aiService');
      let context = systemContext || '';
      if (sessionUserId) {
        try {
          const { User } = await import('./mongodb/models');
          const sessionEmail = (req.session as any)?.userEmail;
          const isValidMongoId = mongoose.Types.ObjectId.isValid(String(sessionUserId)) && String(sessionUserId).length === 24;
          const chatUserQuery = isValidMongoId ? { _id: sessionUserId } : (sessionEmail ? { email: sessionEmail } : null);
          const user = chatUserQuery ? await User.findOne(chatUserQuery).lean() as any : null;
          if (user) {
            context += `\nالطالب: ${user.name || user.username}, المستوى: ${user.subscriptionType || 'مجاني'}, النقاط: ${user.points || 0}`;
          }
        } catch {}
      }
      const reply = await aiChat(messages, context || undefined);
      res.json({ reply });
    } catch (err) {
      console.error('/api/ai/chat error:', err);
      res.status(500).json({ error: 'فشل في الاتصال بالذكاء الاصطناعي' });
    }
  });

  app.post('/api/ai/explain-question', async (req: Request, res: Response) => {
    try {
      const { questionText, options, correctOptionIndex, studentOptionIndex, category, explanation, imageUrl } = req.body;
      const sourceId = req.body?.sourceQuestionId ?? req.body?.questionId ?? req.body?.id;
      const hasSourceId = sourceId !== null && sourceId !== undefined && Boolean(String(sourceId).trim());
      if ((!String(questionText || "").trim() && !hasSourceId) || !Array.isArray(options)) {
        return res.status(400).json({ error: 'معرّف السؤال وخياراته مطلوبة لشرح السؤال المصوّر.' });
      }
      if (!(req.session as any)?.userId) return res.status(401).json({ error: 'سجل الدخول أولًا.' });
      const { cachedQuestionExplanation } = await import('../services/cachedQuestionExplanation');
      const saved = await cachedQuestionExplanation(String((req.session as any).userId), req.body, false);
      res.json({ reply: saved.explanation || 'لا يوجد شرح موثق محفوظ لهذا السؤال بعد.', status: saved.status });
    } catch (err) {
      console.error('/api/ai/explain-question error:', err);
      res.status(500).json({ error: 'فشل في شرح السؤال' });
    }
  });

  app.post('/api/ai/analyze-performance', async (req: Request, res: Response) => {
    try {
      const { analyzePerformance } = await import('./services/aiService');
      const reply = await analyzePerformance(req.body);
      res.json({ reply });
    } catch (err) {
      console.error('/api/ai/analyze-performance error:', err);
      res.status(500).json({ error: 'فشل في تحليل الأداء' });
    }
  });

  app.post('/api/ai/study-plan', async (req: Request, res: Response) => {
    try {
      const { generateStudyPlan } = await import('./services/aiService');
      const reply = await generateStudyPlan(req.body);
      res.json({ reply });
    } catch (err) {
      console.error('/api/ai/study-plan error:', err);
      res.status(500).json({ error: 'فشل في إنشاء الخطة الدراسية' });
    }
  });

  app.post('/api/ai/send-results-email', async (req: Request, res: Response) => {
    try {
      const { userId, testType, score, totalQuestions, wrongQuestions } = req.body;
      if (!userId) return res.status(400).json({ error: 'userId required' });

      const user = await mongoStorage.getUserById(userId);
      if (!user?.email) return res.status(404).json({ error: 'User or email not found' });

      const pct = totalQuestions > 0 ? Math.round((score / totalQuestions) * 100) : 0;
      const wrongCount = Array.isArray(wrongQuestions) ? wrongQuestions.length : 0;

      // Build explanations for email
      let explanationHtml = '';
      if (wrongCount > 0) {
        const { cachedQuestionExplanation } = await import('../services/cachedQuestionExplanation');
        const studentId = String((req.session as any)?.userId || '');
        if (!studentId) return res.status(401).json({ error: 'يجب تسجيل الدخول' });
        const explanations = await Promise.all(wrongQuestions.slice(0, 250).map(async (question: any, questionIndex: number) => ({
          ...await cachedQuestionExplanation(studentId, question, false), questionIndex, conceptError: '',
        })));
        if (explanations.length > 0) {
          explanationHtml = `<h2 style="color:#6d28d9;margin-top:24px">🤖 شروحات الذكاء الاصطناعي لأخطائك</h2>`;
          explanations.forEach((exp: any, i: number) => {
            const wq = wrongQuestions[exp.questionIndex];
            if (!wq) return;
            explanationHtml += `
              <div style="border:1px solid #e9d5ff;border-radius:12px;padding:16px;margin-bottom:12px;background:#faf5ff;">
                <p style="font-weight:bold;color:#374151;margin:0 0 8px">${i + 1}. ${wq.questionText}</p>
                <p style="color:#dc2626;font-size:14px;margin:4px 0">✗ إجابتك: ${wq.studentAnswerIndex !== null ? (wq.options?.[wq.studentAnswerIndex] ?? 'لم تُجب') : 'لم تُجب'}</p>
                <p style="color:#16a34a;font-size:14px;margin:4px 0">✓ الصحيح: ${wq.options?.[wq.correctAnswerIndex] ?? ''}</p>
                ${exp.conceptError ? `<p style="color:#d97706;font-size:13px;margin:4px 0">📌 ${exp.conceptError}</p>` : ''}
                <div style="background:#ede9fe;border-radius:8px;padding:12px;margin-top:8px;">
                  <p style="color:#5b21b6;font-size:14px;margin:0">${exp.explanation}</p>
                  ${exp.tip ? `<p style="color:#4338ca;font-size:13px;margin:8px 0 0;font-weight:bold">💡 ${exp.tip}</p>` : ''}
                </div>
              </div>`;
          });
        }
      }

      const htmlBody = `
        <div dir="rtl" style="font-family:Tajawal,Arial,sans-serif;max-width:600px;margin:auto;padding:24px;">
          <div style="background:linear-gradient(135deg,#7c3aed,#4f46e5);border-radius:16px;padding:24px;text-align:center;margin-bottom:24px;">
            <h1 style="color:white;margin:0;font-size:24px">🤖 نتائج اختبارك مع مراجعة الذكاء الاصطناعي</h1>
            <p style="color:#e0d7ff;margin:8px 0 0">${testType}</p>
          </div>
          <div style="background:#f9fafb;border-radius:12px;padding:20px;text-align:center;margin-bottom:20px;">
            <div style="font-size:48px;font-weight:900;color:${pct >= 70 ? '#16a34a' : pct >= 50 ? '#d97706' : '#dc2626'}">${pct}%</div>
            <p style="color:#6b7280;margin:4px 0">${score} إجابة صحيحة من ${totalQuestions}</p>
            ${wrongCount > 0 ? `<p style="color:#dc2626;margin:4px 0">${wrongCount} سؤال خاطئ</p>` : '<p style="color:#16a34a">أحسنت! لا أخطاء</p>'}
          </div>
          ${explanationHtml}
          <p style="text-align:center;color:#9ca3af;font-size:12px;margin-top:24px">منصة قدراتك — qodratak.sa</p>
        </div>`;

      const { sendCustomEmail } = await import('./services/emailService');
      await sendCustomEmail(user.email, `نتائج ${testType} مع مراجعة الذكاء الاصطناعي`, htmlBody, `نتائجك: ${pct}%`);

      res.json({ success: true });
    } catch (err) {
      console.error('/api/ai/send-results-email error:', err);
      res.status(500).json({ error: 'فشل في إرسال البريد' });
    }
  });

  app.post('/api/ai/explain-mistakes', async (req: Request, res: Response) => {
    try {
      const { wrongQuestions, totalQuestions, score } = req.body;
      if (!Array.isArray(wrongQuestions)) return res.status(400).json({ error: 'wrongQuestions required' });
      if (!(req.session as any)?.userId) return res.status(401).json({ error: 'سجل الدخول أولًا.' });
      if (wrongQuestions.length > 250) return res.status(400).json({ error: 'عدد الأسئلة كبير.' });
      const { cachedQuestionExplanation } = await import('../services/cachedQuestionExplanation');
      const explanations = [];
      for (let questionIndex = 0; questionIndex < wrongQuestions.length; questionIndex++) {
        const saved = await cachedQuestionExplanation(String((req.session as any).userId), wrongQuestions[questionIndex], false);
        explanations.push({ questionIndex, explanation: saved.explanation, tip: saved.tip, conceptError: '', status: saved.status });
      }
      res.json({ explanations });
    } catch (err) {
      console.error('/api/ai/explain-mistakes error:', err);
      res.status(500).json({ error: 'فشل في شرح الأخطاء', explanations: [] });
    }
  });

  // ========== AI Score Prediction ==========
  app.get('/api/ai/score-prediction', async (req: Request, res: Response) => {
    try {
      const userId = (req.session as any)?.userId;
      if (!userId) return res.status(401).json({ error: 'يجب تسجيل الدخول' });

      const allResults = await storage.getTestResultsByUser(Number(userId));
      if (allResults.length === 0) return res.status(200).json(null);

      const sorted = [...allResults]
        .sort((a, b) => new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime())
        .map(r => ({ ...r, percentage: r.totalQuestions > 0 ? (r.score / r.totalQuestions) * 100 : 0 }));
      const recent10 = sorted.slice(0, 10);

      const avgScore = recent10.reduce((s, r) => s + r.percentage, 0) / recent10.length;

      // Trend: compare last 3 vs previous 3
      const last3Avg = sorted.slice(0, 3).reduce((s, r) => s + r.percentage, 0) / 3;
      const prev3Avg = sorted.slice(3, 6).length >= 3
        ? sorted.slice(3, 6).reduce((s, r) => s + r.percentage, 0) / 3
        : last3Avg;
      const trendDiff = last3Avg - prev3Avg;
      const recentTrend = trendDiff > 3 ? 'improving' : trendDiff < -3 ? 'declining' : 'stable';

      // Category analysis
      const catScores: Record<string, { total: number; count: number }> = {};
      for (const r of recent10) {
        const k = r.testType || 'عام';
        if (!catScores[k]) catScores[k] = { total: 0, count: 0 };
        catScores[k].total += r.percentage;
        catScores[k].count++;
      }
      const catAvgs = Object.entries(catScores).map(([k, v]) => ({ name: k, avg: v.total / v.count }));
      const strengths = catAvgs.filter(c => c.avg >= 70).map(c => c.name).slice(0, 3);
      const weaknesses = catAvgs.filter(c => c.avg < 55).map(c => c.name).slice(0, 3);

      const predicted = Math.round(Math.min(95, Math.max(20, avgScore)));
      const confidence: [number, number] = [Math.max(0, predicted - 8), Math.min(100, predicted + 8)];
      const targetScore = 75;
      const requiredImprovement = Math.max(0, targetScore - predicted);
      const estimatedDaysToTarget = recentTrend === 'improving'
        ? Math.ceil(requiredImprovement / 0.5)
        : Math.ceil(requiredImprovement / 0.3);

      return res.json({
        predictedScore: predicted,
        confidenceRange: confidence,
        targetScore,
        strengths,
        weaknesses,
        requiredImprovement,
        estimatedDaysToTarget: Math.min(estimatedDaysToTarget, 180),
        totalTests: allResults.length,
        averageScore: avgScore,
        recentTrend,
      });
    } catch (err) {
      console.error('/api/ai/score-prediction error:', err);
      res.status(500).json(null);
    }
  });

  // ========== AI Daily Plan ==========
  app.get('/api/ai/daily-plan', async (req: Request, res: Response) => {
    try {
      const userId = (req.session as any)?.userId;
      if (!userId) return res.status(401).json({ error: 'يجب تسجيل الدخول' });

      const allResults = await storage.getTestResultsByUser(Number(userId));
      const today = new Date().toISOString().split('T')[0];

      // For new users with no results, generate a default starter plan
      if (allResults.length === 0) {
        const starterTasks = [
          { id: 'task-1', title: 'أول اختبار لك — قدرات عامة', description: 'أجرِ أول اختبار قياس لقياس مستواك الأساسي', type: 'test' as const, durationMinutes: 20, href: '/qiyas', priority: 'high' as const },
          { id: 'task-2', title: 'تصفح بنك الأسئلة', description: 'شاهد ما يتضمنه البنك من أسئلة لفظية وكمية', type: 'study' as const, durationMinutes: 15, href: '/question-bank', priority: 'high' as const },
          { id: 'task-3', title: 'جرّب الاختبار اللفظي', description: 'ابدأ بالقسم اللفظي واكتشف مستواك فيه', type: 'test' as const, durationMinutes: 15, href: '/verbal-tests', priority: 'medium' as const },
          { id: 'task-4', title: 'اكتشف بطاقات المراجعة', description: 'أداة ممتازة لحفظ المفاهيم الأساسية بسرعة', type: 'study' as const, durationMinutes: 10, href: '/flashcards', priority: 'low' as const },
        ];
        return res.json({ date: today, totalMinutes: 60, tasks: starterTasks, motivation: 'مرحباً! ابدأ رحلتك اليوم — الخطوة الأولى هي الأهم', isNewUser: true });
      }

      const sorted = [...allResults]
        .sort((a, b) => new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime())
        .map(r => ({ ...r, percentage: r.totalQuestions > 0 ? (r.score / r.totalQuestions) * 100 : 0 }));
      const recent5 = sorted.slice(0, 5);
      const avgScore = recent5.reduce((s, r) => s + r.percentage, 0) / recent5.length;

      // Find weakest area from recent tests
      const catScores: Record<string, { total: number; count: number }> = {};
      for (const r of recent5) {
        const k = r.testType || 'verbal';
        if (!catScores[k]) catScores[k] = { total: 0, count: 0 };
        catScores[k].total += r.percentage;
        catScores[k].count++;
      }
      const catAvgs = Object.entries(catScores).map(([k, v]) => ({ name: k, avg: v.total / v.count }));
      catAvgs.sort((a, b) => a.avg - b.avg);
      const weakestArea = catAvgs[0]?.name || 'verbal';

      const isWeakVerbal = weakestArea.toLowerCase().includes('verbal') || weakestArea.includes('لفظي');
      const isWeakQuant = weakestArea.toLowerCase().includes('quant') || weakestArea.includes('كمي');

      const motivation = avgScore >= 70
        ? 'أداؤك ممتاز! واصل الزخم واستمر في التحدي'
        : avgScore >= 50
        ? 'أنت في المسار الصحيح — اليوم ركّز على نقاط الضعف'
        : 'كل خطوة تقربك من هدفك — ابدأ بخطوة واحدة الآن';

      const tasks = [
        {
          id: 'task-1',
          title: isWeakVerbal ? 'اختبار لفظي قصير' : isWeakQuant ? 'اختبار كمي قصير' : 'اختبار قياس مصغّر',
          description: 'جلسة تدريبية 15 دقيقة تركّز على نقطة ضعفك الحالية',
          type: 'test' as const,
          durationMinutes: 15,
          href: isWeakVerbal ? '/verbal-tests' : isWeakQuant ? '/quantitative-tests' : '/qiyas',
          priority: 'high' as const,
        },
        {
          id: 'task-2',
          title: 'مراجعة أخطاء الأمس',
          description: 'راجع الأسئلة التي أخطأت فيها آخر اختبار وافهم سببها',
          type: 'review' as const,
          durationMinutes: 10,
          href: '/mistake-challenge',
          priority: 'high' as const,
        },
        {
          id: 'task-3',
          title: 'بنك الأسئلة — جولة سريعة',
          description: '10 أسئلة متنوعة من بنك الأسئلة لتنشيط الذاكرة',
          type: 'study' as const,
          durationMinutes: 12,
          href: '/question-bank',
          priority: 'medium' as const,
        },
        {
          id: 'task-4',
          title: 'تحدي الإنجاز اليومي',
          description: 'اختبر مستواك في مسابقة سريعة مع الطلاب الآخرين',
          type: 'challenge' as const,
          durationMinutes: 8,
          href: '/multiplayer',
          priority: 'low' as const,
        },
      ];

      return res.json({
        date: today,
        totalMinutes: tasks.reduce((s, t) => s + t.durationMinutes, 0),
        tasks,
        motivation,
        daysToExam: undefined,
      });
    } catch (err) {
      console.error('/api/ai/daily-plan error:', err);
      res.status(500).json(null);
    }
  });

  // ========== Question History / Anti-Repeat ==========
  // Fast bulk questions fetch for scheduled exam — single DB round-trip
  app.get('/api/exam-bookings/:id/questions', async (req: Request, res: Response) => {
    try {
      const sessionUserId = (req.session as any)?.userId;
      if (!sessionUserId) return res.status(401).json({ error: 'يجب تسجيل الدخول أولاً' });

      const booking = await mongoStorage.getExamBookingById(req.params.id);
      if (!booking) return res.status(404).json({ error: 'الحجز غير موجود' });
      if (String(booking.userId) !== String(sessionUserId)) return res.status(403).json({ error: 'غير مصرح' });

      const SECTIONS = 5;
      const VERBAL_PER_SECTION = 13;
      const QUANT_PER_SECTION  = 12;
      const totalVerbal = SECTIONS * VERBAL_PER_SECTION;
      const totalQuant  = SECTIONS * QUANT_PER_SECTION;

      // Fetch all needed questions in 2 parallel calls instead of 10 sequential ones
      const [verbalUnseen, quantUnseen] = await Promise.all([
        mongoStorage.getUnseenQuestions(sessionUserId, 1000, { category: 'verbal' }),
        mongoStorage.getUnseenQuestions(sessionUserId, 1000,  { category: 'quantitative' }),
      ]);
      let verbalAll = dailyExamQuestions(verbalUnseen, totalVerbal);
      let quantAll = dailyExamQuestions(quantUnseen, totalQuant);
      if (verbalAll.length < totalVerbal) verbalAll = dailyExamQuestions(
        [...verbalAll, ...await mongoStorage.getQuestions('verbal', undefined, undefined, 5000)], totalVerbal);
      if (quantAll.length < totalQuant) quantAll = dailyExamQuestions(
        [...quantAll, ...await mongoStorage.getQuestions('quantitative', undefined, undefined, 5000)], totalQuant);
      if (verbalAll.length !== totalVerbal || quantAll.length !== totalQuant) {
        return res.status(409).json({ error: 'لا توجد أسئلة معتمدة كافية لإكمال أقسام المحاكاة. لم يبدأ اختبار ناقص.' });
      }

      // Distribute into sections (no duplicates across sections)
      const sections: any[][] = [];
      for (let s = 0; s < SECTIONS; s++) {
        const vStart = s * VERBAL_PER_SECTION;
        const qStart = s * QUANT_PER_SECTION;
        const verbalSlice = verbalAll.slice(vStart, vStart + VERBAL_PER_SECTION);
        const quantSlice  = quantAll.slice(qStart,  qStart  + QUANT_PER_SECTION);
        sections.push([...verbalSlice, ...quantSlice]);
      }

      res.json({ sections });
    } catch (error: any) {
      console.error('Exam questions bulk fetch error:', error);
      res.status(500).json({ error: 'فشل في جلب أسئلة الاختبار' });
    }
  });

  // ── PRE-EXAM DAY SESSION — 100 curated questions weighted by Qiyas distribution ──
  app.get('/api/pre-exam-session', async (req: Request, res: Response) => {
    try {
      // Weighted subcategory targets based on known Qiyas exam structure
      const VERBAL_TARGETS: Record<string, number> = {
        'التناظر اللفظي': 15,
        'إكمال الجمل': 15,
        'الاستيعاب والفهم': 10,
        'القراءة والفهم': 10,
      };
      const QUANT_TARGETS: Record<string, number> = {
        'الأعداد والعمليات': 10,
        'عمليات حسابية': 8,
        'الجبر والمعادلات': 8,
        'النسبة والتناسب': 7,
        'الهندسة': 10,
        'الإحصاء والبيانات': 7,
        'الاحتمالات': 5,
        'المنطق والاستدلال': 5,
      };

      const pickWeighted = (pool: any[], count: number): any[] => {
        const shuffled = [...pool].sort(() => Math.random() - 0.5);
        return shuffled.slice(0, count);
      };

      // Fetch all verbal and quantitative questions
      const [allVerbal, allQuant] = await Promise.all([
        mongoStorage.getQuestions('verbal', undefined, undefined, 2000),
        mongoStorage.getQuestions('quantitative', undefined, undefined, 2000),
      ]);

      const mapById = (arr: any[]) => {
        const bySubcat: Record<string, any[]> = {};
        arr.forEach((q: any) => {
          const sub = q.subcategory || 'عام';
          if (!bySubcat[sub]) bySubcat[sub] = [];
          bySubcat[sub].push(q);
        });
        return bySubcat;
      };

      const verbalBySubcat = mapById(allVerbal);
      const quantBySubcat = mapById(allQuant);

      const selected: any[] = [];

      // Helper: pick from target subcategories first, fallback to whole category pool
      const pickFromTargets = (
        bySubcat: Record<string, any[]>,
        targets: Record<string, number>,
        fallbackPool: any[],
        totalTarget: number
      ) => {
        const result: any[] = [];
        const usedIds = new Set<string>();

        for (const [subcat, count] of Object.entries(targets)) {
          const pool = bySubcat[subcat] || [];
          const picks = pickWeighted(pool, count).filter((q: any) => !usedIds.has(String(q._id)));
          picks.forEach((q: any) => usedIds.add(String(q._id)));
          result.push(...picks);
        }

        // Supplement with random from fallback if short
        if (result.length < totalTarget) {
          const remaining = fallbackPool
            .filter((q: any) => !usedIds.has(String(q._id)))
            .sort(() => Math.random() - 0.5);
          const need = totalTarget - result.length;
          result.push(...remaining.slice(0, need));
        }

        return result.slice(0, totalTarget);
      };

      const verbalSelected = pickFromTargets(verbalBySubcat, VERBAL_TARGETS, allVerbal, 50);
      const quantSelected = pickFromTargets(quantBySubcat, QUANT_TARGETS, allQuant, 50);

      const allSelected = [...verbalSelected, ...quantSelected];
      // Interleave (3 verbal, 2 quant pattern) for better exam flow
      const interleaved: any[] = [];
      let vi = 0, qi = 0;
      while (vi < verbalSelected.length || qi < quantSelected.length) {
        for (let i = 0; i < 3 && vi < verbalSelected.length; i++) interleaved.push(verbalSelected[vi++]);
        for (let i = 0; i < 2 && qi < quantSelected.length; i++) interleaved.push(quantSelected[qi++]);
      }

      const formatQ = (q: any) => ({
        _id: q._id,
        id: q.questionId || q._id,
        text: q.text,
        options: q.options,
        correctOptionIndex: q.correctOptionIndex ?? q.correctAnswer ?? 0,
        category: q.category,
        subcategory: q.subcategory || 'عام',
        difficulty: q.difficulty || 'intermediate',
        imageUrl: getQuestionImageUrls(q)[0] || null,
        imageUrls: getQuestionImageUrls(q),
        source: typeof q.source?.passageText === 'string' && q.source.passageText.trim()
          ? {
              passageText: q.source.passageText,
              ...(typeof q.source.passageLabel === 'string' && q.source.passageLabel.trim()
                ? { passageLabel: q.source.passageLabel }
                : {}),
            }
          : undefined,
      });

      const questions = interleaved.slice(0, 100).map(formatQ);

      const meta = {
        total: questions.length,
        verbal: questions.filter((q: any) => q.category === 'verbal').length,
        quantitative: questions.filter((q: any) => q.category === 'quantitative').length,
        timeLimitSeconds: 120 * 60, // 2 hours
        subcategoryDistribution: questions.reduce((acc: any, q: any) => {
          acc[q.subcategory] = (acc[q.subcategory] || 0) + 1;
          return acc;
        }, {}),
      };

      res.json({ questions, meta });
    } catch (error) {
      console.error('Pre-exam session error:', error);
      res.status(500).json({ error: 'فشل تحميل جلسة ما قبل الاختبار' });
    }
  });

  app.get('/api/questions/unseen', async (req: Request, res: Response) => {
    try {
      const sessionUserId = (req.session as any)?.userId;
      if (!sessionUserId) return res.status(401).json({ error: 'يجب تسجيل الدخول أولاً' });
      const count = parseInt(req.query.count as string) || 25;
      const category = req.query.category as string | undefined;
      const questions = await mongoStorage.getUnseenQuestions(sessionUserId, count, { category });
      res.json({ questions });
    } catch (error) {
      res.status(500).json({ error: 'فشل في جلب الأسئلة' });
    }
  });

  app.post('/api/questions/mark-seen', async (req: Request, res: Response) => {
    try {
      const sessionUserId = (req.session as any)?.userId;
      if (!sessionUserId) return res.status(401).json({ error: 'يجب تسجيل الدخول أولاً' });
      const { questionIds } = req.body;
      if (!Array.isArray(questionIds)) return res.status(400).json({ error: 'بيانات غير صحيحة' });
      await mongoStorage.markQuestionsAsSeen(sessionUserId, questionIds);
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: 'فشل في حفظ سجل الأسئلة' });
    }
  });

  // ========== Detailed Student Analytics ==========
  app.get('/api/stats/detailed', async (req: Request, res: Response) => {
    try {
      const sessionUserId = (req.session as any)?.userId;
      if (!sessionUserId) return res.status(401).json({ error: 'يجب تسجيل الدخول أولاً' });

      const { TestResult, ExamBooking } = await import('./mongodb/models');
      const [testResults, examBookings, seenIds] = await Promise.all([
        TestResult.find({ userId: sessionUserId }).sort({ completedAt: -1 }).limit(30),
        ExamBooking.find({ userId: String(sessionUserId), status: 'completed' }).sort({ completedAt: -1 }).limit(20),
        mongoStorage.getSeenQuestionIds(sessionUserId),
      ]);

      const byCategory: Record<string, { correct: number; total: number }> = {};
      for (const r of testResults) {
        const cat = r.subcategory || r.testType;
        if (!byCategory[cat]) byCategory[cat] = { correct: 0, total: 0 };
        byCategory[cat].correct += r.correctAnswers;
        byCategory[cat].total += r.totalQuestions;
      }

      const recentScores = testResults.slice(0, 10).map(r => ({
        date: r.completedAt,
        score: r.percentage,
        type: r.testType,
        name: r.testName || r.testType,
      }));

      const weakAreas = Object.entries(byCategory)
        .map(([name, data]) => ({ name, percent: data.total > 0 ? (data.correct / data.total) * 100 : 0 }))
        .filter(a => a.percent < 60)
        .sort((a, b) => a.percent - b.percent)
        .slice(0, 5);

      res.json({
        testResults: testResults.slice(0, 20),
        examBookings,
        byCategory,
        recentScores,
        weakAreas,
        totalSeenQuestions: seenIds.length,
        totalTests: testResults.length,
        averageScore: testResults.length > 0
          ? testResults.reduce((s, r) => s + r.percentage, 0) / testResults.length
          : 0,
      });
    } catch (error) {
      res.status(500).json({ error: 'فشل في جلب الإحصائيات' });
    }
  });

  // ========== Error Analysis API ==========

  // POST /api/questions/log-error — record a wrong answer with full detail
  app.post('/api/questions/log-error', async (req: Request, res: Response) => {
    try {
      const userId = (req.session as any)?.userId;
      if (!userId) return res.status(401).json({ error: 'غير مصرح' });
      const { questionId, questionText, subcategory, category, difficulty,
              selectedOptionIndex, selectedOptionText, correctOptionIndex,
              correctOptionText, source = 'adaptive' } = req.body;
      if (selectedOptionIndex === correctOptionIndex) return res.json({ skipped: true });
      const { ErrorLog } = await import('./mongodb/models');
      await ErrorLog.create({
        userId: String(userId), questionId, questionText: (questionText || '').slice(0, 150),
        subcategory, category, difficulty, selectedOptionIndex, selectedOptionText,
        correctOptionIndex, correctOptionText, source,
      });
      res.json({ success: true });
    } catch (e) {
      res.status(500).json({ error: 'فشل في تسجيل الخطأ' });
    }
  });

  // GET /api/error-analysis — return analyzed error patterns per subcategory
  app.get('/api/error-analysis', async (req: Request, res: Response) => {
    try {
      const userId = (req.session as any)?.userId;
      if (!userId) return res.status(401).json({ error: 'يجب تسجيل الدخول' });
      const { ErrorLog } = await import('./mongodb/models');
      const limit = Math.min(500, parseInt(String(req.query.limit || '500')));
      const errors = await ErrorLog.find({ userId: String(userId) })
        .sort({ timestamp: -1 }).limit(limit).lean();

      if (errors.length === 0) return res.json({ patterns: [], total: 0 });

      // Group by subcategory
      const bySubcat: Record<string, typeof errors> = {};
      for (const e of errors) {
        const k = e.subcategory || 'عام';
        if (!bySubcat[k]) bySubcat[k] = [];
        bySubcat[k].push(e);
      }

      // Subcategory-specific error insight templates
      const SUBCAT_TIPS: Record<string, string[]> = {
        'التناظر اللفظي':  ['لا تُركز على شكل الكلمة بل على العلاقة المنطقية بين الكلمتين', 'تحقق من اتجاه العلاقة (أ→ب أو ب→أ)'],
        'إكمال الجمل':     ['اقرأ الجملة كاملة قبل الاختيار', 'السياق العام هو مفتاح الاختيار الصحيح'],
        'استيعاب المقروء': ['ارجع للنص قبل الإجابة', 'الإجابات مباشرة من الفقرة وليس من تفسيرك'],
        'الخطأ السياقي':   ['ابحث عن الكلمة التي لا تنسجم مع باقي الجملة', 'المعنى العام هو المحكّم'],
        'المفردة الشاذة':  ['ابحث عن القاسم المشترك بين الخيارات الأخرى'],
        'المعادلات':       ['تحقق دائماً بتعويض إجابتك في المعادلة الأصلية', 'لا تقفز لحلول جاهزة'],
        'المقارنات':       ['لا تتسرع — قارن العمودين بدقة قبل الحكم'],
        'النسبة والتناسب': ['تذكر أن النسبة علاقة ضربية وليست جمعية'],
        'الهندسة':         ['ارسم الشكل إن استطعت، يساعدك على التخيل'],
        'الإحصاء':        ['الوسط الحسابي حساسٌ للقيم الشاذة، الوسيط أكثر استقراراً'],
        'النسبة المئوية':  ['حوّل النسبة لكسر أولاً ثم احسب'],
        'عمليات حسابية':  ['تحقق من الترتيب الصحيح للعمليات (ضرب قبل جمع)'],
        'العمليات الحسابية': ['تحقق من الترتيب الصحيح للعمليات'],
        'أفكار متنوعة':   ['افهم ما يطلبه السؤال تماماً قبل الحل'],
        'الحركة والأنماط': ['ابحث عن النمط قبل تطبيق أي قاعدة'],
      };

      const patterns = Object.entries(bySubcat).map(([subcategory, errs]) => {
        const total = errs.length;
        const category = errs[0]?.category || 'unknown';

        // Count how many times each wrong option was chosen
        const wrongOptionFreq: Record<string, number> = {};
        let beforeCorrect = 0, afterCorrect = 0;
        for (const e of errs) {
          const k = e.selectedOptionText?.slice(0, 30) || `خيار ${e.selectedOptionIndex + 1}`;
          wrongOptionFreq[k] = (wrongOptionFreq[k] || 0) + 1;
          if (e.selectedOptionIndex < e.correctOptionIndex) beforeCorrect++;
          else afterCorrect++;
        }

        // Most common wrong option
        const topWrong = Object.entries(wrongOptionFreq).sort((a, b) => b[1] - a[1])[0];
        const topWrongPct = topWrong ? Math.round((topWrong[1] / total) * 100) : 0;

        // Determine position pattern
        let positionPattern = '';
        if (total >= 3) {
          if (beforeCorrect >= total * 0.7) positionPattern = 'تميل لاختيار خيار أصغر/أسبق من الإجابة الصحيحة';
          else if (afterCorrect >= total * 0.7) positionPattern = 'تميل لاختيار خيار أكبر/لاحق للإجابة الصحيحة';
        }

        // Build insight sentence
        let insight = '';
        if (topWrongPct >= 50 && topWrong) {
          insight = `أخطأت ${total} ${total === 1 ? 'مرة' : 'مرات'} في "${subcategory}"`;
          if (topWrongPct >= 60) {
            insight += ` — في ${topWrongPct}% من الأحيان اخترت "${topWrong[0].slice(0, 25)}${topWrong[0].length > 25 ? '...' : ''}"`;
          }
        } else if (positionPattern) {
          insight = `أخطأت ${total} ${total === 1 ? 'مرة' : 'مرات'} في "${subcategory}" — ${positionPattern}`;
        } else {
          insight = `أخطأت ${total} ${total === 1 ? 'مرة' : 'مرات'} في "${subcategory}"`;
        }

        // Difficulty breakdown
        const byDiff: Record<string, number> = {};
        for (const e of errs) byDiff[e.difficulty] = (byDiff[e.difficulty] || 0) + 1;

        // Recent errors (last 3)
        const recentErrors = errs.slice(0, 3).map(e => ({
          questionText: e.questionText,
          selectedOptionText: e.selectedOptionText,
          correctOptionText: e.correctOptionText,
          date: e.timestamp,
        }));

        const tip = (SUBCAT_TIPS[subcategory] || [])[Math.floor(Math.random() * (SUBCAT_TIPS[subcategory]?.length || 1))];

        return { subcategory, category, total, insight, positionPattern, topWrong: topWrong ? { text: topWrong[0], count: topWrong[1], pct: topWrongPct } : null, byDiff, recentErrors, tip };
      }).sort((a, b) => b.total - a.total);

      res.json({ patterns, total: errors.length });
    } catch (e) {
      console.error('Error analysis error:', e);
      res.status(500).json({ error: 'فشل في تحليل الأخطاء' });
    }
  });

  // ========== Adaptive Testing API ==========

  // GET /api/adaptive/profile - return user's adaptive profile
  app.get('/api/adaptive/profile', async (req: Request, res: Response) => {
    try {
      const userId = (req.session as any)?.userId;
      if (!userId) return res.status(401).json({ error: 'يجب تسجيل الدخول' });
      const { AdaptiveProfile } = await import('./mongodb/models');
      let profile = await AdaptiveProfile.findOne({ userId: String(userId) });
      if (!profile) {
        profile = new AdaptiveProfile({ userId: String(userId), abilities: [] });
        await profile.save();
      }
      res.json(profile);
    } catch (e) {
      res.status(500).json({ error: 'فشل في جلب الملف التكيفي' });
    }
  });

  // POST /api/adaptive/next - pick next best question
  app.post('/api/adaptive/next', async (req: Request, res: Response) => {
    try {
      const userId = (req.session as any)?.userId;
      if (!userId) return res.status(401).json({ error: 'يجب تسجيل الدخول' });

      const { category = 'all', seenIds = [] } = req.body as { category: string; seenIds: number[] };

      const { AdaptiveProfile } = await import('./mongodb/models');
      let profile = await AdaptiveProfile.findOne({ userId: String(userId) });
      if (!profile) {
        profile = new AdaptiveProfile({ userId: String(userId), abilities: [] });
      }

      // Fetch questions pool
      let pool: any[] = [];
      if (category === 'verbal' || category === 'all') {
        const vq = await mongoStorage.getQuestions('verbal', undefined, undefined, 5000);
        pool.push(...vq.map(examQuestionPayload));
      }
      if (category === 'quantitative' || category === 'all') {
        const qq = await mongoStorage.getQuestions('quantitative', undefined, undefined, 5000);
        pool.push(...qq.map(examQuestionPayload));
      }

      // Filter out already-seen-this-session
      const seenSet = new Set(seenIds.map(Number));
      pool = dailyExamQuestions(pool, pool.length).filter((q: any) => !seenSet.has(Number(q.id)));

      if (pool.length === 0) return res.json(null);

      // Build ability map per subcategory
      const abilityMap: Record<string, number> = {};
      for (const ab of profile.abilities) {
        abilityMap[ab.subcategory] = ab.ability;
      }

      // Group pool by subcategory
      const bySub: Record<string, any[]> = {};
      for (const q of pool) {
        const sub = q.subcategory || 'عام';
        if (!bySub[sub]) bySub[sub] = [];
        bySub[sub].push(q);
      }
      const subcats = Object.keys(bySub);

      // Weight: lower ability → higher weight (focus on weaknesses)
      const weights = subcats.map(sub => {
        const ab = abilityMap[sub] ?? 0;
        // ability ranges -2 to +2; weight = 1 + (1 - ab/2) → 1..3
        return Math.max(0.2, 2 - ab);
      });
      const totalW = weights.reduce((a, b) => a + b, 0);
      const rand = Math.random() * totalW;
      let cumulative = 0;
      let chosenSub = subcats[0];
      for (let i = 0; i < subcats.length; i++) {
        cumulative += weights[i];
        if (rand <= cumulative) { chosenSub = subcats[i]; break; }
      }

      const currentAbility = abilityMap[chosenSub] ?? 0;
      // Pick target difficulty
      let targetDiff: string;
      if (currentAbility >= 0.8) targetDiff = 'advanced';
      else if (currentAbility <= -0.8) targetDiff = 'beginner';
      else targetDiff = 'intermediate';

      const subcatPool = bySub[chosenSub] || [];
      // Try matching difficulty, fall back to any
      let candidates = subcatPool.filter((q: any) => q.difficulty === targetDiff);
      if (candidates.length === 0) candidates = subcatPool;
      const picked = candidates[Math.floor(Math.random() * candidates.length)];

      res.json({
        question: picked,
        subcategory: chosenSub,
        currentAbility: Math.round((currentAbility + 2) * 25), // 0-100 for UI
        targetDifficulty: targetDiff,
      });
    } catch (e) {
      console.error('Adaptive next error:', e);
      res.status(500).json({ error: 'فشل في اختيار السؤال التكيفي' });
    }
  });

  // POST /api/adaptive/submit - record answer and update profile
  app.post('/api/adaptive/submit', async (req: Request, res: Response) => {
    try {
      const userId = (req.session as any)?.userId;
      if (!userId) return res.status(401).json({ error: 'يجب تسجيل الدخول' });

      const { questionId, selectedOptionIndex } = req.body;
      if (!Number.isSafeInteger(Number(questionId)) || !Number.isInteger(selectedOptionIndex)) {
        return res.status(400).json({ error: 'أرسل رقم السؤال والخيار المحدد للتصحيح.' });
      }
      const question = await Question.findOne({ questionId: Number(questionId), answerStatus: 'approved' })
        .select('options correctOptionIndex category subcategory answerStatus').lean();
      if (!question || selectedOptionIndex < 0 || selectedOptionIndex >= question.options.length ||
          dailyExamQuestions([{ ...question, id: Number(questionId) }], 1).length !== 1) {
        return res.status(400).json({ error: 'السؤال أو الإجابة غير صالحين للتصحيح.' });
      }
      const correct = selectedOptionIndex === question.correctOptionIndex;
      const category = question.category;
      const subcategory = question.subcategory || 'عام';

      const { AdaptiveProfile } = await import('./mongodb/models');
      let profile = await AdaptiveProfile.findOne({ userId: String(userId) });
      if (!profile) {
        profile = new AdaptiveProfile({ userId: String(userId), abilities: [] });
      }

      const idx = profile.abilities.findIndex((a: any) => a.subcategory === subcategory);
      const STEP = 0.3;
      const delta = correct ? STEP : -STEP;

      if (idx >= 0) {
        const ab = profile.abilities[idx];
        ab.ability = Math.max(-2, Math.min(2, ab.ability + delta));
        ab.totalSeen = (ab.totalSeen || 0) + 1;
        ab.correct = (ab.correct || 0) + (correct ? 1 : 0);
        profile.abilities[idx] = ab;
      } else {
        profile.abilities.push({ subcategory, category, ability: Math.max(-2, Math.min(2, delta)), totalSeen: 1, correct: correct ? 1 : 0 });
      }

      profile.updatedAt = new Date();
      profile.markModified('abilities');
      await profile.save();

      const newAbility = profile.abilities.find((a: any) => a.subcategory === subcategory)?.ability ?? 0;
      let newDiff = 'intermediate';
      if (newAbility >= 0.8) newDiff = 'advanced';
      else if (newAbility <= -0.8) newDiff = 'beginner';

      res.json({ correct, ability: newAbility, abilityPct: Math.round((newAbility + 2) * 25), difficulty: newDiff });
    } catch (e) {
      res.status(500).json({ error: 'فشل في تحديث الملف التكيفي' });
    }
  });

  // ========== Background Reminder Scheduler (every 60 seconds) ==========
  if (process.env.NODE_ENV !== 'test') setInterval(async () => {
    try {
      const { ExamBooking } = await import('./mongodb/models');
      const now = new Date();
      // Find bookings scheduled between 4.5 and 5.5 minutes from now (pending only, reminder not sent)
      const windowStart = new Date(now.getTime() + 4.5 * 60 * 1000);
      const windowEnd = new Date(now.getTime() + 5.5 * 60 * 1000);
      const upcomingBookings = await ExamBooking.find({
        status: 'pending',
        reminderEmailSent: { $ne: true },
        scheduledAt: { $gte: windowStart, $lte: windowEnd },
      });

      if (upcomingBookings.length > 0) {
        const { sendExamReminderEmail } = await import('./services/emailService');
        for (const booking of upcomingBookings) {
          try {
            // Get user email via user.json lookup (no req available here)
            let email: string | null = null;
            let name = 'الطالب';
            try {
              const { User } = await import('./mongodb/models');
              const mongoUser = await User.findOne({ _id: booking.userId });
              if (mongoUser?.email) { email = mongoUser.email; name = mongoUser.fullName || mongoUser.username || 'الطالب'; }
            } catch {}
            if (!email) {
              try {
                const usersData = JSON.parse(fs.readFileSync('attached_assets/user.json', 'utf8'));
                const fileUser = usersData.find((u: any) => String(u.id) === String(booking.userId));
                if (fileUser?.email) { email = fileUser.email; name = fileUser.name || fileUser.username || 'الطالب'; }
              } catch {}
            }
            if (email) {
              const sent = await sendExamReminderEmail(email, name, new Date(booking.scheduledAt));
              if (sent) {
                await ExamBooking.updateOne({ _id: booking._id }, { reminderEmailSent: true });
                console.log(`📧 تذكير 5 دقائق أُرسل إلى ${email} للحجز ${booking._id}`);
              }
            }
          } catch (err) {
            console.error(`خطأ في إرسال تذكير للحجز ${booking._id}:`, err);
          }
        }
      }
    } catch (err) {
      console.error('خطأ في scheduler التذكيرات:', err);
    }
  }, 60 * 1000);

  // ═══════════════════════════════════════════════════
  //                  WALLET ROUTES
  // ═══════════════════════════════════════════════════

  // Get my wallet
  app.get("/api/wallet", async (req: Request, res: Response) => {
    const userId = (req as any).session?.userId;
    if (!userId) return res.status(401).json({ error: 'غير مصرح' });
    try {
      let wallet = await mongoStorage.getWallet(String(userId));
      if (!wallet) {
        const user = await storage.getUser(userId);
        wallet = await mongoStorage.ensureWallet(String(userId), user?.username || '');
      }
      const transactions = await mongoStorage.getWalletTransactions(String(userId), 30);
      res.json({ wallet, transactions });
    } catch (error) {
      console.error('Error getting wallet:', error);
      res.status(500).json({ error: 'فشل في جلب المحفظة' });
    }
  });

  const walletTransferPendingStore = new Map<string, {
    recipientUserId: string;
    recipientPhone: string;
    senderPhone: string;
    amount: number;
    note?: string;
    requestRef: string;
    expiry: number;
  }>();

  // Step 1: Send OTP to sender before transfer
  app.post("/api/wallet/transfer/send-otp", async (req: Request, res: Response) => {
    const fromUserId = (req as any).session?.userId;
    if (!fromUserId) return res.status(401).json({ error: 'غير مصرح' });
    try {
      const recipientPhone = normalizeSaudiPhone(req.body?.toPhone);
      const amount = Number(req.body?.amount);
      const note = typeof req.body?.note === "string" ? req.body.note.trim().slice(0, 200) : "";
      if (!Number.isFinite(amount) || amount < 1 || amount > 10000 || Math.round(amount * 100) !== amount * 100) {
        return res.status(400).json({ error: 'أدخل مبلغًا صحيحًا من ريال واحد إلى 10000 ريال' });
      }
      const recipient: any = await findStudentAccountByPhone(req.body?.toPhone);
      const recipientId = String(recipient._id);
      if (recipientId === String(fromUserId)) {
        return res.status(400).json({ error: 'لا يمكن التحويل لنفسك' });
      }

      const sender: any = await mongoStorage.getUserById(String(fromUserId));
      if (!sender) return res.status(404).json({ error: 'المستخدم غير موجود' });
      const senderPhone = normalizeSaudiPhone(sender.whatsappPhone || sender.phone);

      // Check wallet balance
      const senderWallet = await mongoStorage.getWallet(String(fromUserId));
      if (!senderWallet || (senderWallet as any).balance < amount) {
        return res.status(400).json({ error: 'رصيدك غير كافٍ لإتمام التحويل' });
      }

      const otpRequest = await requestPhoneOtp(senderPhone, "wallet_transfer");
      if (!otpRequest.sent) {
        return res.status(429).json({
          error: "انتظر قليلًا قبل طلب رمز جديد.",
          retryAfter: otpRequest.retryAfter,
        });
      }
      walletTransferPendingStore.set(String(fromUserId), {
        recipientUserId: recipientId,
        recipientPhone,
        senderPhone,
        amount,
        note,
        requestRef: crypto.randomUUID(),
        expiry: Date.now() + 10 * 60 * 1000,
      });
      res.json({
        success: true,
        maskedPhone: `+${senderPhone.slice(0, 3)} ••• ••• ${senderPhone.slice(-3)}`,
      });
    } catch (error: any) {
      const invalidPhone = error?.message === "INVALID_PHONE";
      if (error instanceof WalletGiftError) {
        res.status(error.code === "RECIPIENT_NOT_FOUND" ? 404 : 400).json({ error: error.message });
        return;
      }
      res.status(invalidPhone ? 400 : 503).json({
        error: invalidPhone
          ? "أضف رقم جوال سعودي صالحًا إلى حسابك لاستقبال رمز التحويل."
          : "تعذر إرسال الرمز عبر واتساب الآن؛ حاول لاحقًا.",
      });
    }
  });

  // Transfer to a friend (Step 2: validate OTP then execute)
  app.post("/api/wallet/transfer", async (req: Request, res: Response) => {
    const fromUserId = (req as any).session?.userId;
    if (!fromUserId) return res.status(401).json({ error: 'غير مصرح' });
    try {
      const { otp } = req.body;
      if (!otp) return res.status(400).json({ error: 'رمز التحقق مطلوب' });

      const stored = walletTransferPendingStore.get(String(fromUserId));
      if (!stored) return res.status(400).json({ error: 'لم يتم إرسال رمز تحقق — ابدأ العملية من جديد' });
      if (Date.now() > stored.expiry) {
        walletTransferPendingStore.delete(String(fromUserId));
        return res.status(400).json({ error: 'انتهت صلاحية رمز التحقق — أعد إرسال الرمز' });
      }
      verifyPhoneOtp(stored.senderPhone, otp, "wallet_transfer", { consume: false });
      const toUser: any = await findStudentAccountByPhone(stored.recipientPhone);
      const toUserId = String(toUser._id);
      if (toUserId !== stored.recipientUserId) {
        walletTransferPendingStore.delete(String(fromUserId));
        return res.status(409).json({ error: 'تغير الحساب المرتبط بهذا الرقم؛ ابدأ التحويل من جديد.' });
      }
      if (toUserId === String(fromUserId)) {
        return res.status(400).json({ error: 'لا يمكن التحويل لنفسك' });
      }
      const recipientName = toUser.fullName || toUser.username || "صديقك";
      await mongoStorage.transferWallet(
        String(fromUserId),
        toUserId,
        recipientName,
        stored.amount,
        stored.note,
        stored.requestRef,
      );

      consumePhoneOtp(stored.senderPhone, "wallet_transfer");
      walletTransferPendingStore.delete(String(fromUserId));

      res.json({ success: true, message: `تم تحويل ${stored.amount} ريال إلى ${recipientName}` });
    } catch (error: any) {
      const code = error?.message;
      const message = code === "OTP_INVALID"
        ? "رمز التحقق غير صحيح."
        : code === "OTP_EXPIRED"
          ? "انتهت صلاحية الرمز؛ اطلب رمزًا جديدًا."
          : code === "OTP_ATTEMPTS_EXCEEDED"
            ? "تجاوزت عدد المحاولات؛ اطلب رمزًا جديدًا."
            : error.message || 'فشل في التحويل';
      res.status(400).json({ error: message });
    }
  });

  app.post("/api/wallet/gift-subscription", requireAuth, requireRole("student"), async (req: Request, res: Response) => {
    const buyerUserId = String((req.session as any).userId || "");
    if (!buyerUserId) return res.status(401).json({ error: "يجب تسجيل الدخول أولًا" });
    try {
      const planKey = String(req.body?.planKey || "");
      const plan = await getSubscriptionPlanByKey(planKey);
      if (!plan) return res.status(400).json({ error: "الخطة المختارة غير متاحة للإهداء" });
      const result = await createWalletSubscriptionGift({
        buyerUserId,
        recipientPhone: req.body?.toPhone,
        plan: {
          key: plan.key,
          type: plan.type,
          priceSar: plan.priceSar,
          durationDays: plan.durationDays,
        },
        requestKey: String(req.body?.requestKey || ""),
      });
      res.json({
        success: true,
        giftId: String(result.gift._id),
        plan: result.gift.planType,
        amount: result.gift.amount,
        recipientName: result.recipientName || null,
        startDate: result.startDate || null,
        endDate: result.endDate || null,
        alreadyCompleted: result.alreadyCompleted,
        message: result.alreadyCompleted
          ? "تم تسجيل هذا الإهداء من قبل."
          : "تم إهداء الاشتراك وتفعيله للمستلم.",
      });
    } catch (error: any) {
      if (error instanceof WalletGiftError) {
        const status = error.code === "RECIPIENT_NOT_FOUND" ? 404
          : error.code === "INSUFFICIENT_WALLET_BALANCE" ? 409
            : 400;
        res.status(status).json({
          error: error.message,
          code: error.code,
          balance: error.balance,
          required: error.required,
          shortfall: error.shortfall,
        });
        return;
      }
      console.error("Wallet subscription gift failed:", error);
      res.status(500).json({ error: "تعذر إتمام إهداء الاشتراك" });
    }
  });

  // ADMIN: Get all wallets
  app.get("/api/admin/wallets", requireAdmin, async (req: Request, res: Response) => {
    try {
      const wallets = await mongoStorage.getAllWallets(200);
      res.json(wallets);
    } catch (error) {
      res.status(500).json({ error: 'فشل في جلب المحافظ' });
    }
  });

  // ADMIN: Add money to user wallet
  app.post("/api/admin/wallet/add", requireAdmin, async (req: Request, res: Response) => {
    try {
      const { userId, username, amount, description } = req.body;
      if (!userId || !amount || amount <= 0) return res.status(400).json({ error: 'بيانات غير صحيحة' });
      const adminId = (req as any).session?.adminId || 'admin';
      const wallet = await mongoStorage.addToWallet(String(userId), username || '', Number(amount), description || 'إضافة رصيد من الإدارة', adminId);
      res.json({ success: true, wallet });
    } catch (error: any) {
      res.status(400).json({ error: error.message || 'فشل في إضافة الرصيد' });
    }
  });

  // ADMIN: Reward monthly top 3
  app.post("/api/admin/wallet/reward-top3", requireAdmin, async (req: Request, res: Response) => {
    try {
      const { rewards } = req.body;
      // rewards = [{ userId, username, amount, rank }]
      if (!Array.isArray(rewards)) return res.status(400).json({ error: 'بيانات غير صحيحة' });
      const adminId = (req as any).session?.adminId || 'admin';
      const results = [];
      for (const r of rewards) {
        if (!r.userId || !r.amount || r.amount <= 0) continue;
        const wallet = await mongoStorage.addToWallet(
          String(r.userId),
          r.username || '',
          Number(r.amount),
          `مكافأة المركز ${r.rank} في المتصدرين الشهريين`,
          adminId
        );
        results.push({ userId: r.userId, username: r.username, amount: r.amount, balance: wallet?.balance });
      }
      res.json({ success: true, results });
    } catch (error: any) {
      res.status(400).json({ error: error.message || 'فشل في توزيع المكافآت' });
    }
  });

  // ═══════════════════════════════════════════════════
  //         QODRATAK PAY CARD SYSTEM (قدراتك باي)
  // ═══════════════════════════════════════════════════

  function generateCardNumber(): string {
    const segments = Array.from({ length: 4 }, () =>
      Math.floor(1000 + Math.random() * 9000).toString()
    );
    return segments.join(' ');
  }

  async function getOrCreateCard(userId: string, cardholderName: string): Promise<any> {
    const { QodratakCard } = await import('./mongodb/models');
    let card = await QodratakCard.findOne({ userId: String(userId) });
    if (!card) {
      let cardNumber = generateCardNumber();
      let tries = 0;
      while (await QodratakCard.findOne({ cardNumber }) && tries < 5) {
        cardNumber = generateCardNumber();
        tries++;
      }
      card = await QodratakCard.create({ userId: String(userId), cardholderName, cardNumber, isActivated: false });
    }
    return card;
  }

  // GET my card info (auto-create if needed)
  app.get('/api/card/my-card', requireAuth, async (req: Request, res: Response) => {
    try {
      const userId = (req as any).session?.userId;
      const sessionEmail = (req as any).session?.userEmail;
      const { User } = await import('./mongodb/models');
      const isValidCardMongoId = mongoose.Types.ObjectId.isValid(String(userId)) && String(userId).length === 24;
      const cardUserQuery = isValidCardMongoId ? { _id: userId } : (sessionEmail ? { email: sessionEmail } : null);
      const user = cardUserQuery ? await User.findOne(cardUserQuery).lean() : null;
      if (!user) return res.status(404).json({ error: 'المستخدم غير موجود' });
      const name = (user as any).fullName || (user as any).username || 'طالب';
      const card = await getOrCreateCard(String(userId), name);
      res.json({
        cardNumber: card.cardNumber,
        cardholderName: card.cardholderName,
        isActivated: card.isActivated,
        createdAt: card.createdAt,
        activatedAt: card.activatedAt,
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'خطأ في جلب بيانات البطاقة' });
    }
  });

  // POST activate card with 4-digit PIN
  app.post('/api/card/activate', requireAuth, async (req: Request, res: Response) => {
    try {
      const userId = (req as any).session?.userId;
      const { pin } = req.body;
      if (!pin || !/^\d{4}$/.test(String(pin))) {
        return res.status(400).json({ error: 'الرمز السري يجب أن يكون 4 أرقام بالضبط' });
      }
      const { User } = await import('./mongodb/models');
      const activateSessionEmail = (req as any).session?.userEmail;
      const isValidActivateMongoId = mongoose.Types.ObjectId.isValid(String(userId)) && String(userId).length === 24;
      const activateQuery = isValidActivateMongoId ? { _id: userId } : (activateSessionEmail ? { email: activateSessionEmail } : null);
      const user = activateQuery ? await User.findOne(activateQuery).lean() : null;
      const name = (user as any)?.fullName || (user as any)?.username || 'طالب';
      const card = await getOrCreateCard(String(userId), name);
      if (card.isActivated) return res.status(400).json({ error: 'البطاقة مفعّلة مسبقاً' });
      const hashed = await bcrypt.hash(String(pin), 10);
      card.pin = hashed;
      card.isActivated = true;
      card.activatedAt = new Date();
      await card.save();
      res.json({ success: true, message: 'تم تفعيل البطاقة بنجاح' });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'خطأ في تفعيل البطاقة' });
    }
  });

  // POST change PIN (card must be activated)
  app.post('/api/card/change-pin', requireAuth, async (req: Request, res: Response) => {
    try {
      const userId = (req as any).session?.userId;
      const { oldPin, newPin } = req.body;
      if (!oldPin || !newPin || !/^\d{4}$/.test(String(newPin))) {
        return res.status(400).json({ error: 'يجب تقديم الرمز القديم والرمز الجديد (4 أرقام)' });
      }
      const { QodratakCard } = await import('./mongodb/models');
      const card = await QodratakCard.findOne({ userId: String(userId) });
      if (!card || !card.isActivated) return res.status(400).json({ error: 'البطاقة غير مفعّلة' });
      const match = await bcrypt.compare(String(oldPin), card.pin!);
      if (!match) return res.status(401).json({ error: 'الرمز السري القديم غير صحيح' });
      card.pin = await bcrypt.hash(String(newPin), 10);
      await card.save();
      res.json({ success: true, message: 'تم تغيير الرمز السري بنجاح' });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'خطأ في تغيير الرمز السري' });
    }
  });

  // POST initiate card payment (payer enters card number + PIN + amount)
  app.post('/api/card/pay/initiate', requireAuth, async (req: Request, res: Response) => {
    try {
      const payerUserId = (req as any).session?.userId;
      const { cardNumber, pin, amount, description } = req.body;
      if (!cardNumber || !pin || !amount || Number(amount) <= 0) {
        return res.status(400).json({ error: 'يرجى تعبئة جميع البيانات المطلوبة' });
      }
      const normalizedCard = String(cardNumber).replace(/\s/g, ' ').trim();
      const { QodratakCard, CardPayment, Wallet, User } = await import('./mongodb/models');
      const card = await QodratakCard.findOne({ cardNumber: normalizedCard });
      if (!card) return res.status(404).json({ error: 'رقم البطاقة غير صحيح' });
      if (!card.isActivated) return res.status(400).json({ error: 'هذه البطاقة غير مفعّلة' });
      const match = await bcrypt.compare(String(pin), card.pin!);
      if (!match) return res.status(401).json({ error: 'الرمز السري غير صحيح' });
      const ownerWallet = await Wallet.findOne({ userId: String(card.userId) });
      if (!ownerWallet || ownerWallet.balance < Number(amount)) {
        return res.status(400).json({ error: 'رصيد المحفظة غير كافٍ' });
      }
      const owner = await User.findById(card.userId).lean();
      if (!owner || !(owner as any).email) {
        return res.status(400).json({ error: 'لا يمكن التحقق من بيانات صاحب البطاقة' });
      }
      const ownerEmail = (owner as any).email as string;
      const otp = generateFourDigitOtp();
      const expiry = new Date(Date.now() + 10 * 60 * 1000);
      await CardPayment.deleteMany({ cardNumber: normalizedCard });
      await CardPayment.create({
        payerUserId: String(payerUserId),
        cardNumber: normalizedCard,
        cardOwnerUserId: String(card.userId),
        cardOwnerEmail: ownerEmail,
        amount: Number(amount),
        description: description || 'دفع عبر قدراتك باي',
        otp,
        expiry,
      });
      const maskedEmail = ownerEmail.replace(/(.{2}).+(@.+)/, '$1***$2');
      try {
        const { sendOTPEmail } = await import('./services/emailService');
        await sendOTPEmail(ownerEmail, otp, card.cardholderName || 'الطالب');
      } catch (emailErr) {
        console.error('Card pay OTP email error:', emailErr);
      }
      res.json({ success: true, maskedEmail, message: 'تم إرسال رمز التحقق إلى صاحب البطاقة' });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'خطأ في بدء عملية الدفع' });
    }
  });

  // POST confirm card payment with OTP
  app.post('/api/card/pay/confirm', requireAuth, async (req: Request, res: Response) => {
    try {
      const { cardNumber, otp } = req.body;
      if (!cardNumber || !otp) return res.status(400).json({ error: 'بيانات ناقصة' });
      const normalizedCard = String(cardNumber).replace(/\s/g, ' ').trim();
      const { CardPayment, Wallet, WalletTransaction } = await import('./mongodb/models');
      const pending = await CardPayment.findOne({ cardNumber: normalizedCard });
      if (!pending) return res.status(404).json({ error: 'لا توجد عملية دفع معلقة لهذه البطاقة' });
      if (new Date() > pending.expiry) {
        await CardPayment.deleteOne({ _id: pending._id });
        return res.status(400).json({ error: 'انتهت صلاحية رمز التحقق، يرجى إعادة المحاولة' });
      }
      if (pending.otp !== String(otp)) {
        return res.status(401).json({ error: 'رمز التحقق غير صحيح' });
      }
      const ownerWallet = await Wallet.findOne({ userId: String(pending.cardOwnerUserId) });
      if (!ownerWallet || ownerWallet.balance < pending.amount) {
        await CardPayment.deleteOne({ _id: pending._id });
        return res.status(400).json({ error: 'رصيد المحفظة غير كافٍ' });
      }
      ownerWallet.balance -= pending.amount;
      await ownerWallet.save();
      await WalletTransaction.create({
        userId: String(pending.cardOwnerUserId),
        type: 'debit',
        amount: pending.amount,
        balanceAfter: ownerWallet.balance,
        description: pending.description,
        ref: `card_pay_${Date.now()}`,
      });
      await CardPayment.deleteOne({ _id: pending._id });
      res.json({ success: true, message: 'تم الدفع بنجاح', amount: pending.amount });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'خطأ في تأكيد الدفع' });
    }
  });

  // ADMIN: Generate cards for all existing users who don't have one
  app.post('/api/admin/cards/generate-all', requireAdmin, async (req: Request, res: Response) => {
    try {
      const { User, QodratakCard } = await import('./mongodb/models');
      const users = await User.find({ role: 'student' }).lean();
      let created = 0;
      for (const user of users) {
        const uid = String((user as any)._id);
        const exists = await QodratakCard.findOne({ userId: uid });
        if (!exists) {
          let cardNumber = generateCardNumber();
          let tries = 0;
          while (await QodratakCard.findOne({ cardNumber }) && tries < 5) {
            cardNumber = generateCardNumber();
            tries++;
          }
          const name = (user as any).fullName || (user as any).username || 'طالب';
          await QodratakCard.create({ userId: uid, cardholderName: name, cardNumber, isActivated: false });
          created++;
        }
      }
      res.json({ success: true, created, message: `تم إنشاء ${created} بطاقة جديدة` });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'خطأ في توليد البطاقات' });
    }
  });

  // ADMIN: View all cards
  app.get('/api/admin/cards', requireAdmin, async (req: Request, res: Response) => {
    try {
      const { QodratakCard } = await import('./mongodb/models');
      const search = (req.query.search as string) || '';
      const query: any = {};
      if (search) {
        query.$or = [
          { cardholderName: { $regex: search, $options: 'i' } },
          { cardNumber: { $regex: search, $options: 'i' } },
        ];
      }
      const cards = await QodratakCard.find(query).sort({ createdAt: -1 }).limit(200).lean();
      res.json(cards);
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'خطأ في جلب البطاقات' });
    }
  });

  // ADMIN: Deduct from user wallet
  app.post('/api/admin/wallet/deduct', requireAdmin, async (req: Request, res: Response) => {
    try {
      const { userId, amount, description } = req.body;
      if (!userId || !amount || Number(amount) <= 0) {
        return res.status(400).json({ error: 'بيانات غير صحيحة' });
      }
      const { Wallet, WalletTransaction } = await import('./mongodb/models');
      let wallet = await Wallet.findOne({ userId: String(userId) });
      if (!wallet) return res.status(404).json({ error: 'المحفظة غير موجودة' });
      if (wallet.balance < Number(amount)) {
        return res.status(400).json({ error: 'الرصيد غير كافٍ للخصم' });
      }
      wallet.balance -= Number(amount);
      await wallet.save();
      await WalletTransaction.create({
        userId: String(userId),
        type: 'debit',
        amount: Number(amount),
        balanceAfter: wallet.balance,
        description: description || 'خصم من الإدارة',
        ref: `admin_deduct_${Date.now()}`,
      });
      res.json({ success: true, balance: wallet.balance });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'فشل في خصم الرصيد' });
    }
  });

  // ═══════════════════════════════════════════════════
  //              SEASONAL EXAM ROUTES
  // ═══════════════════════════════════════════════════

  // Get all active seasonal exams (for students)
  app.get("/api/seasonal-exams", async (req: Request, res: Response) => {
    try {
      const userId = (req as any).session?.userId;
      const exams = await mongoStorage.getSeasonalExams(true);
      const now = new Date();
      const enriched = await Promise.all(exams.map(async (exam: any) => {
        const bookingCount = await (require('./mongodb/models').SeasonalExamBooking).countDocuments({ examId: exam._id });
        let userBooked = false;
        if (userId) {
          const booking = await (require('./mongodb/models').SeasonalExamBooking).findOne({ examId: exam._id, userId: String(userId) });
          userBooked = !!booking;
        }
        return {
          ...exam,
          questions: undefined, // Don't send questions to students until exam starts
          bookingCount,
          userBooked,
          canBook: exam.allowBooking && (!exam.bookingDeadline || now < new Date(exam.bookingDeadline)) && (!exam.maxParticipants || bookingCount < exam.maxParticipants),
          hasStarted: now >= new Date(exam.startDate),
          hasEnded: now > new Date(exam.endDate),
        };
      }));
      res.json(enriched);
    } catch (error) {
      console.error('Error getting seasonal exams:', error);
      res.status(500).json({ error: 'فشل في جلب الاختبارات الموسمية' });
    }
  });

  // Book a seasonal exam
  app.post("/api/seasonal-exams/:id/book", async (req: Request, res: Response) => {
    const userId = (req as any).session?.userId;
    if (!userId) return res.status(401).json({ error: 'يجب تسجيل الدخول' });
    try {
      const user = await storage.getUser(userId);
      const booking = await mongoStorage.bookSeasonalExam(req.params.id, String(userId), user?.username || '');
      res.json({ success: true, booking });
    } catch (error: any) {
      res.status(400).json({ error: error.message || 'فشل في الحجز' });
    }
  });

  // Cancel booking
  app.delete("/api/seasonal-exams/:id/book", async (req: Request, res: Response) => {
    const userId = (req as any).session?.userId;
    if (!userId) return res.status(401).json({ error: 'يجب تسجيل الدخول' });
    try {
      await mongoStorage.cancelSeasonalBooking(req.params.id, String(userId));
      res.json({ success: true });
    } catch (error: any) {
      res.status(400).json({ error: error.message || 'فشل في إلغاء الحجز' });
    }
  });

  // Get user's bookings
  app.get("/api/seasonal-exams/my-bookings", async (req: Request, res: Response) => {
    const userId = (req as any).session?.userId;
    if (!userId) return res.status(401).json({ error: 'يجب تسجيل الدخول' });
    try {
      const bookings = await mongoStorage.getUserSeasonalBookings(String(userId));
      res.json(bookings);
    } catch (error) {
      res.status(500).json({ error: 'فشل في جلب الحجوزات' });
    }
  });

  // Get seasonal exam questions (only if booked + exam started)
  app.get("/api/seasonal-exams/:id/questions", async (req: Request, res: Response) => {
    const userId = (req as any).session?.userId;
    if (!userId) return res.status(401).json({ error: 'يجب تسجيل الدخول' });
    try {
      const exam = await mongoStorage.getSeasonalExam(req.params.id);
      if (!exam) return res.status(404).json({ error: 'الاختبار غير موجود' });
      const now = new Date();
      if (now < new Date(exam.startDate)) return res.status(400).json({ error: 'الاختبار لم يبدأ بعد' });
      if (now > new Date(exam.endDate)) return res.status(400).json({ error: 'انتهى وقت الاختبار' });
      // Check booking
      const { SeasonalExamBooking } = require('./mongodb/models');
      const booking = await SeasonalExamBooking.findOne({ examId: req.params.id, userId: String(userId) });
      if (!booking) return res.status(403).json({ error: 'يجب الحجز مسبقاً للوصول إلى الاختبار' });
      res.json({ questions: exam.questions, timeLimit: exam.timeLimit, title: exam.title });
    } catch (error) {
      res.status(500).json({ error: 'فشل في جلب الأسئلة' });
    }
  });

  // ADMIN: CRUD for seasonal exams
  app.get("/api/admin/seasonal-exams", requireAdmin, async (req: Request, res: Response) => {
    try {
      const exams = await mongoStorage.getSeasonalExams(false);
      const enriched = await Promise.all(exams.map(async (exam: any) => {
        const { SeasonalExamBooking } = require('./mongodb/models');
        const bookingCount = await SeasonalExamBooking.countDocuments({ examId: exam._id });
        return { ...exam, bookingCount };
      }));
      res.json(enriched);
    } catch (error) {
      res.status(500).json({ error: 'فشل في جلب الاختبارات' });
    }
  });

  app.post("/api/admin/seasonal-exams", requireAdmin, async (req: Request, res: Response) => {
    try {
      const adminId = (req as any).session?.adminId || 'admin';
      const exam = await mongoStorage.createSeasonalExam({ ...req.body, createdBy: adminId });
      res.json({ success: true, exam });
    } catch (error: any) {
      res.status(400).json({ error: error.message || 'فشل في إنشاء الاختبار' });
    }
  });

  app.put("/api/admin/seasonal-exams/:id", requireAdmin, async (req: Request, res: Response) => {
    try {
      const exam = await mongoStorage.updateSeasonalExam(req.params.id, req.body);
      res.json({ success: true, exam });
    } catch (error: any) {
      res.status(400).json({ error: error.message || 'فشل في تحديث الاختبار' });
    }
  });

  app.delete("/api/admin/seasonal-exams/:id", requireAdmin, async (req: Request, res: Response) => {
    try {
      await mongoStorage.deleteSeasonalExam(req.params.id);
      res.json({ success: true });
    } catch (error: any) {
      res.status(400).json({ error: error.message || 'فشل في حذف الاختبار' });
    }
  });

  app.get("/api/admin/seasonal-exams/:id/bookings", requireAdmin, async (req: Request, res: Response) => {
    try {
      const bookings = await mongoStorage.getSeasonalExamBookings(req.params.id);
      res.json(bookings);
    } catch (error) {
      res.status(500).json({ error: 'فشل في جلب الحجوزات' });
    }
  });

  // ═══════════════════════════════════════════════
  // GUEST INVITE SYSTEM — دعوة مشترك + طالب
  // ═══════════════════════════════════════════════

  // POST /api/invite/send — المشترك يرسل دعوة
  app.post('/api/invite/send', async (req: any, res: any) => {
    try {
      const userId = req.session?.userId;
      if (!userId) return res.status(401).json({ error: 'يجب تسجيل الدخول' });

      const { email } = req.body;
      if (!email || !email.includes('@')) return res.status(400).json({ error: 'البريد الإلكتروني غير صحيح' });

      const { User } = await import('./mongodb/models');
      const inviterEmail = req.session?.userEmail;
      const isValidInviterMongoId = mongoose.Types.ObjectId.isValid(String(userId)) && String(userId).length === 24;
      const inviterQuery = isValidInviterMongoId ? { _id: userId } : (inviterEmail ? { email: inviterEmail } : null);
      const inviter = inviterQuery ? await User.findOne(inviterQuery) : null;
      if (!inviter) return res.status(404).json({ error: 'المستخدم غير موجود' });

      // التحقق من أن المستخدم لديه اشتراك مدفوع
      const sub = inviter.subscription;
      const isPaid = sub && ['Pro', 'Pro Life', 'Pro Life Plus', 'Pro Live'].includes(sub.type) && sub.status === 'active';
      if (!isPaid) return res.status(403).json({ error: 'هذه الميزة متاحة فقط للمشتركين المدفوعين' });

      // التحقق من أن لم يرسل دعوة من قبل وتم قبولها
      if (inviter.guestInvite && inviter.guestInvite.status === 'accepted') {
        return res.status(400).json({ error: 'لقد سبق أن استُخدمت دعوتك من قِبل طالب آخر' });
      }

      // لا يمكن دعوة نفسك
      if (inviter.email?.toLowerCase() === email.toLowerCase()) {
        return res.status(400).json({ error: 'لا يمكنك دعوة بريدك الإلكتروني الخاص' });
      }

      // إنشاء رمز الدعوة
      const token = crypto.randomBytes(24).toString('hex');
      const baseUrl = `${req.protocol}://${req.get('host')}`;
      const inviterName = inviter.fullName || inviter.username;

      // حفظ الدعوة في حساب المشترك
      inviter.guestInvite = {
        email: email.toLowerCase(),
        token,
        status: 'pending',
        sentAt: new Date(),
      };
      await inviter.save();

      // إرسال البريد
      await sendInvitationEmail(email, inviterName, sub.type, token, baseUrl);

      res.json({ success: true, message: 'تم إرسال الدعوة بنجاح إلى ' + email });
    } catch (error) {
      console.error('Invite send error:', error);
      res.status(500).json({ error: 'حدث خطأ أثناء إرسال الدعوة' });
    }
  });

  // GET /api/invite/:token — معلومات الدعوة
  app.get('/api/invite/:token', async (req: any, res: any) => {
    try {
      const { token } = req.params;
      const { User } = await import('./mongodb/models');
      const inviter = await User.findOne({ 'guestInvite.token': token });

      if (!inviter || !inviter.guestInvite) {
        return res.status(404).json({ error: 'الدعوة غير صالحة أو منتهية الصلاحية' });
      }

      // التحقق من صلاحية الرمز (7 أيام)
      const daysSinceSent = (Date.now() - new Date(inviter.guestInvite.sentAt).getTime()) / (1000 * 60 * 60 * 24);
      if (daysSinceSent > 7) {
        return res.status(410).json({ error: 'انتهت صلاحية الدعوة (7 أيام)' });
      }

      if (inviter.guestInvite.status === 'accepted') {
        return res.status(400).json({ error: 'هذه الدعوة سبق قبولها' });
      }

      const sub = inviter.subscription;
      res.json({
        valid: true,
        inviterName: inviter.fullName || inviter.username,
        email: inviter.guestInvite.email,
        subscriptionType: sub?.type || 'Pro',
        subscriptionEndDate: sub?.endDate,
        isPermanent: sub?.isPermanent,
      });
    } catch (error) {
      res.status(500).json({ error: 'حدث خطأ' });
    }
  });

  // POST /api/invite/accept — الطالب يقبل الدعوة وينشئ حساب
  app.post('/api/invite/accept', async (req: any, res: any) => {
    try {
      const { token, username, password, fullName } = req.body;
      if (!token || !username || !password) {
        return res.status(400).json({ error: 'البيانات غير مكتملة' });
      }
      if (password.length < 6) return res.status(400).json({ error: 'كلمة المرور قصيرة جداً (6 أحرف على الأقل)' });

      const { User } = await import('./mongodb/models');
      const inviter = await User.findOne({ 'guestInvite.token': token });

      if (!inviter || !inviter.guestInvite) {
        return res.status(404).json({ error: 'الدعوة غير صالحة' });
      }
      if (inviter.guestInvite.status === 'accepted') {
        return res.status(400).json({ error: 'هذه الدعوة سبق قبولها' });
      }

      const daysSinceSent = (Date.now() - new Date(inviter.guestInvite.sentAt).getTime()) / (1000 * 60 * 60 * 24);
      if (daysSinceSent > 7) return res.status(410).json({ error: 'انتهت صلاحية الدعوة' });

      // التحقق من أن المستخدم غير موجود
      const existingUser = await User.findOne({ $or: [{ username: username.trim() }, { email: inviter.guestInvite.email }] });
      if (existingUser) return res.status(409).json({ error: 'اسم المستخدم أو البريد مستخدم مسبقاً' });

      // إنشاء اشتراك مماثل للمشترك الأصلي
      const inviterSub = inviter.subscription;
      const guestSubscription = {
        type: inviterSub?.type || 'Pro',
        status: 'active',
        startDate: new Date().toISOString(),
        endDate: inviterSub?.endDate,
        isPermanent: inviterSub?.isPermanent || false,
        isGuestOf: inviter._id.toString(),
      };

      // تشفير كلمة المرور
      const hashedPassword = await bcrypt.hash(password, 10);

      // إنشاء المستخدم الجديد
      const newUser = await User.create({
        username: username.trim(),
        password: hashedPassword,
        email: inviter.guestInvite.email,
        fullName: fullName?.trim() || username.trim(),
        role: 'student',
        isActive: true,
        isVerified: true,
        emailVerified: true,
        subscription: guestSubscription,
        freeTrialActivated: false,
        trialUsed: true,
      });

      // تحديث حالة الدعوة عند المشترك الأصلي
      inviter.guestInvite.status = 'accepted';
      inviter.guestInvite.invitedUserId = newUser._id.toString();
      await inviter.save();

      // إنشاء جلسة للمستخدم الجديد
      req.session.userId = newUser._id.toString();
      req.session.userRole = 'student';

      const userResponse = {
        id: newUser._id.toString(),
        username: newUser.username,
        email: newUser.email,
        fullName: newUser.fullName,
        subscription: guestSubscription,
        role: 'student',
      };

      res.json({ success: true, user: userResponse });
    } catch (error) {
      console.error('Invite accept error:', error);
      res.status(500).json({ error: 'حدث خطأ أثناء إنشاء الحساب' });
    }
  });

  // GET /api/invite/status/me — حالة دعوة المشترك الحالي
  app.get('/api/invite/status/me', async (req: any, res: any) => {
    try {
      const userId = req.session?.userId;
      if (!userId) return res.status(401).json({ error: 'غير مسجل' });

      const mongoose = await import('mongoose');
      const { User } = await import('./mongodb/models');

      // إذا كان userId رقمياً (PostgreSQL) وليس ObjectId صالحاً، نعيد استجابة افتراضية
      if (!mongoose.Types.ObjectId.isValid(String(userId))) {
        return res.json({ isPaid: false, guestInvite: null });
      }

      const user = await User.findById(userId).select('guestInvite subscription');
      if (!user) return res.json({ isPaid: false, guestInvite: null });

      const isPaid = user.subscription && ['Pro', 'Pro Life', 'Pro Life Plus', 'Pro Live'].includes(user.subscription.type) && user.subscription.status === 'active';

      res.json({
        isPaid,
        guestInvite: user.guestInvite || null,
      });
    } catch (error) {
      console.error('invite/status/me error:', error);
      res.status(500).json({ error: 'خطأ' });
    }
  });

  // ══════════════ نظام المعلم ══════════════
  const teacherClassPayload = (body: any, partial = false) => {
    const source = body && typeof body === 'object' ? body : {};
    const payload: Record<string, string> = {};
    const requiredFields = ['name', 'subject', 'program'] as const;

    for (const field of requiredFields) {
      if (source[field] !== undefined) payload[field] = String(source[field]).trim();
    }
    for (const field of ['gradeLevel', 'description'] as const) {
      if (source[field] !== undefined) payload[field] = String(source[field]).trim();
    }

    if (!partial && (!payload.name || !payload.subject || !payload.program)) {
      throw new Error('CLASS_REQUIRED_FIELDS');
    }
    if (payload.name !== undefined && (payload.name.length < 2 || payload.name.length > 120)) {
      throw new Error('INVALID_CLASS_NAME');
    }
    if (payload.subject !== undefined && (payload.subject.length < 2 || payload.subject.length > 120)) {
      throw new Error('INVALID_CLASS_SUBJECT');
    }
    if (payload.program !== undefined && !['qudrat', 'tahsili', 'general'].includes(payload.program)) {
      throw new Error('INVALID_CLASS_PROGRAM');
    }
    if (payload.gradeLevel && payload.gradeLevel.length > 80) throw new Error('INVALID_GRADE_LEVEL');
    if (payload.description && payload.description.length > 500) throw new Error('INVALID_CLASS_DESCRIPTION');
    return payload;
  };

  const teacherIdentity = (req: Request) => {
    const rbacUser = (req as any).rbacUser;
    return {
      id: String(rbacUser.id),
      name: String(rbacUser.username || rbacUser.email || 'المعلم'),
      email: rbacUser.email ? String(rbacUser.email) : undefined,
      institutionId: rbacUser.institutionId,
    };
  };

  const teacherClassResponse = (teacherClass: any, studentCount = 0) => ({
    id: String(teacherClass._id),
    name: teacherClass.name,
    subject: teacherClass.subject,
    program: teacherClass.program,
    gradeLevel: teacherClass.gradeLevel || '',
    description: teacherClass.description || '',
    studentCount,
    createdAt: teacherClass.createdAt,
    updatedAt: teacherClass.updatedAt,
  });

  const requireMongoForTeacher = (_req: Request, res: Response, next: () => void) => {
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({
        error: 'قاعدة البيانات غير متاحة حالياً. حاول مرة أخرى بعد قليل.',
        code: 'DATABASE_UNAVAILABLE',
      });
    }
    next();
  };

  app.get('/api/teacher/dashboard', requireAuth, requireRole('teacher'), requireMongoForTeacher, async (req: Request, res: Response) => {
    try {
      const identity = teacherIdentity(req);
      const { TeacherClass, TeacherClassMembership, User } = await import('../mongodb/models');
      const classes = await TeacherClass.find({ teacherId: identity.id, isActive: true }).sort({ updatedAt: -1 }).lean();
      const classIds = classes.map((teacherClass: any) => teacherClass._id);
      const memberships = classIds.length
        ? await TeacherClassMembership.find({ teacherId: identity.id, classId: { $in: classIds } }).select('classId studentId').lean()
        : [];
      const counts = new Map<string, number>();
      const studentIds = new Set<string>();
      for (const membership of memberships as any[]) {
        const classId = String(membership.classId);
        counts.set(classId, (counts.get(classId) || 0) + 1);
        studentIds.add(String(membership.studentId));
      }

      const validStudentIds = [...studentIds].filter((id) => mongoose.Types.ObjectId.isValid(id));
      const recentThreshold = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      const attentionThreshold = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);
      const [activeStudents, needsAttention] = validStudentIds.length
        ? await Promise.all([
            User.countDocuments({ _id: { $in: validStudentIds }, role: 'student', isActive: true, lastVisit: { $gte: recentThreshold } }),
            User.countDocuments({
              _id: { $in: validStudentIds },
              role: 'student',
              isActive: true,
              $or: [{ lastVisit: { $lt: attentionThreshold } }, { lastVisit: { $exists: false } }],
            }),
          ])
        : [0, 0];

      const teacherRecord = mongoose.Types.ObjectId.isValid(identity.id)
        ? await User.findById(identity.id).select('fullName username email').lean()
        : identity.email
          ? await User.findOne({ email: identity.email }).select('fullName username email').lean()
          : null;

      return res.json({
        teacher: {
          id: identity.id,
          name: teacherRecord?.fullName || teacherRecord?.username || identity.name,
          email: teacherRecord?.email || identity.email || '',
        },
        stats: {
          classes: classes.length,
          students: studentIds.size,
          activeStudents,
          needsAttention,
        },
        classes: classes.map((teacherClass: any) => teacherClassResponse(teacherClass, counts.get(String(teacherClass._id)) || 0)),
      });
    } catch (error) {
      console.error('Teacher dashboard error:', error);
      return res.status(500).json({ error: 'تعذر تحميل لوحة المعلم' });
    }
  });

  app.post('/api/teacher/classes', requireAuth, requireRole('teacher'), requireMongoForTeacher, async (req: Request, res: Response) => {
    try {
      const identity = teacherIdentity(req);
      const payload = teacherClassPayload(req.body);
      const { TeacherClass } = await import('../mongodb/models');
      const created = await TeacherClass.create({
        ...payload,
        teacherId: identity.id,
        institutionId: identity.institutionId || undefined,
      });
      return res.status(201).json(teacherClassResponse(created.toObject(), 0));
    } catch (error: any) {
      if (error?.code === 11000) return res.status(409).json({ error: 'يوجد فصل بهذا الاسم بالفعل' });
      if (String(error?.message || '').startsWith('INVALID_') || error?.message === 'CLASS_REQUIRED_FIELDS') {
        return res.status(400).json({ error: 'تحقق من اسم الفصل والمادة والبرنامج والحقول المدخلة' });
      }
      console.error('Create teacher class error:', error);
      return res.status(500).json({ error: 'تعذر إنشاء الفصل' });
    }
  });

  app.patch('/api/teacher/classes/:classId', requireAuth, requireRole('teacher'), requireMongoForTeacher, async (req: Request, res: Response) => {
    try {
      const identity = teacherIdentity(req);
      if (!mongoose.Types.ObjectId.isValid(req.params.classId)) return res.status(404).json({ error: 'الفصل غير موجود' });
      const payload = teacherClassPayload(req.body, true);
      if (!Object.keys(payload).length) return res.status(400).json({ error: 'لا توجد تغييرات صالحة للحفظ' });
      const { TeacherClass, TeacherClassMembership } = await import('../mongodb/models');
      const updated = await TeacherClass.findOneAndUpdate(
        { _id: req.params.classId, teacherId: identity.id, isActive: true },
        { $set: payload },
        { returnDocument: 'after', runValidators: true },
      ).lean();
      if (!updated) return res.status(404).json({ error: 'الفصل غير موجود' });
      const studentCount = await TeacherClassMembership.countDocuments({ classId: updated._id, teacherId: identity.id });
      return res.json(teacherClassResponse(updated, studentCount));
    } catch (error: any) {
      if (error?.code === 11000) return res.status(409).json({ error: 'يوجد فصل بهذا الاسم بالفعل' });
      if (String(error?.message || '').startsWith('INVALID_')) return res.status(400).json({ error: 'تحقق من بيانات الفصل' });
      console.error('Update teacher class error:', error);
      return res.status(500).json({ error: 'تعذر تحديث الفصل' });
    }
  });

  app.delete('/api/teacher/classes/:classId', requireAuth, requireRole('teacher'), requireMongoForTeacher, async (req: Request, res: Response) => {
    try {
      const identity = teacherIdentity(req);
      if (!mongoose.Types.ObjectId.isValid(req.params.classId)) return res.status(404).json({ error: 'الفصل غير موجود' });
      const { TeacherClass, TeacherClassMembership } = await import('../mongodb/models');
      const teacherClass = await TeacherClass.findOne({ _id: req.params.classId, teacherId: identity.id, isActive: true }).select('_id').lean();
      if (!teacherClass) return res.status(404).json({ error: 'الفصل غير موجود' });
      const studentCount = await TeacherClassMembership.countDocuments({ classId: teacherClass._id, teacherId: identity.id });
      if (studentCount > 0) return res.status(409).json({ error: 'أزل الطلاب من الفصل قبل حذفه' });
      await TeacherClass.deleteOne({ _id: teacherClass._id, teacherId: identity.id });
      return res.status(204).send();
    } catch (error) {
      console.error('Delete teacher class error:', error);
      return res.status(500).json({ error: 'تعذر حذف الفصل' });
    }
  });

  app.get('/api/teacher/classes/:classId/students', requireAuth, requireRole('teacher'), requireMongoForTeacher, async (req: Request, res: Response) => {
    try {
      const identity = teacherIdentity(req);
      if (!mongoose.Types.ObjectId.isValid(req.params.classId)) return res.status(404).json({ error: 'الفصل غير موجود' });
      const { TeacherClass, TeacherClassMembership, User } = await import('../mongodb/models');
      const teacherClass = await TeacherClass.findOne({ _id: req.params.classId, teacherId: identity.id, isActive: true }).lean();
      if (!teacherClass) return res.status(404).json({ error: 'الفصل غير موجود' });
      const memberships = await TeacherClassMembership.find({ classId: teacherClass._id, teacherId: identity.id }).sort({ joinedAt: -1 }).lean();
      const students = memberships.length
        ? await User.find({ _id: { $in: memberships.map((membership: any) => membership.studentId) }, role: 'student' })
            .select('fullName username email phone level totalTestsTaken lastVisit isActive')
            .lean()
        : [];
      const membershipByStudent = new Map(memberships.map((membership: any) => [String(membership.studentId), membership]));
      const roster = students.map((student: any) => ({
        id: String(student._id),
        fullName: student.fullName || student.username,
        username: student.username,
        email: student.email || '',
        phone: student.phone || '',
        level: Number(student.level || 1),
        totalTestsTaken: Number(student.totalTestsTaken || 0),
        lastVisit: student.lastVisit || null,
        isActive: student.isActive !== false,
        joinedAt: membershipByStudent.get(String(student._id))?.joinedAt,
      }));
      return res.json({
        class: teacherClassResponse(teacherClass, roster.length),
        students: roster,
      });
    } catch (error) {
      console.error('Teacher class roster error:', error);
      return res.status(500).json({ error: 'تعذر تحميل طلاب الفصل' });
    }
  });

  app.get('/api/teacher/classes/:classId/report', requireAuth, requireRole('teacher'), requireMongoForTeacher, async (req: Request, res: Response) => {
    try {
      const identity = teacherIdentity(req);
      const classId = String(req.params.classId);
      if (!mongoose.Types.ObjectId.isValid(classId)) return res.status(404).json({ error: 'الفصل غير موجود' });
      const { TeacherClass, TeacherClassMembership, User, TestResult } = await import('../mongodb/models');
      const teacherClass = await TeacherClass.findOne({
        _id: classId,
        teacherId: identity.id,
        isActive: true,
      }).lean();
      if (!teacherClass) return res.status(404).json({ error: 'الفصل غير موجود' });
      const teacherRecord = mongoose.Types.ObjectId.isValid(identity.id)
        ? await User.findById(identity.id).select('role isActive').lean()
        : identity.email
          ? await User.findOne({ email: identity.email }).select('role isActive').lean()
          : null;
      if (!teacherRecord || teacherRecord.role !== 'teacher' || teacherRecord.isActive === false) {
        return res.status(403).json({ error: 'حساب المعلم غير نشط', code: 'TEACHER_INACTIVE' });
      }

      const memberships = await TeacherClassMembership.find({
        classId: teacherClass._id,
        teacherId: identity.id,
      }).select('studentId joinedAt').lean();
      const studentIds = memberships.map((membership: any) => String(membership.studentId));
      const requestedStudentId = String(req.query.studentId || '').trim();
      if (requestedStudentId && !studentIds.includes(requestedStudentId)) {
        return res.status(404).json({ error: 'الطالب غير موجود في هذا الفصل' });
      }

      const period = ['7', '30', '90', '365', 'all'].includes(String(req.query.period))
        ? String(req.query.period)
        : '30';
      const since = period === 'all' ? null : new Date(Date.now() - Number(period) * 24 * 60 * 60 * 1000);
      const exam = String(req.query.exam || 'all').trim().slice(0, 160);
      const program = ['all', 'qudrat', 'tahsili', 'general'].includes(String(req.query.program))
        ? String(req.query.program)
        : String(teacherClass.program || 'all');
      const selectedStudentIds = requestedStudentId ? [requestedStudentId] : studentIds;
      const resultQuery: any = {
        userId: { $in: selectedStudentIds },
        ...(since ? { completedAt: { $gte: since } } : {}),
      };
      if (exam !== 'all') {
        resultQuery.$or = [{ testId: exam }, { testType: exam }, { testName: exam }];
      }
      if (program !== 'all') {
        const legacyProgramQuery = program === 'qudrat'
          ? { program: { $exists: false }, testType: { $in: ['verbal', 'quantitative', 'qiyas'] } }
          : program === 'tahsili'
            ? { program: { $exists: false }, $or: [{ testName: /تحصيلي|tahsili/i }, { subcategory: /تحصيلي|tahsili/i }] }
            : { program: { $exists: false }, testType: { $exists: false } };
        resultQuery.$and = [{ $or: [{ program }, legacyProgramQuery] }];
      }
      const availableExamQuery: any = {
        userId: { $in: studentIds },
        ...(since ? { completedAt: { $gte: since } } : {}),
        ...(resultQuery.$and ? { $and: resultQuery.$and } : {}),
      };

      const [students, results, availableExams] = await Promise.all([
        User.find({ _id: { $in: selectedStudentIds }, role: 'student' })
          .select('fullName username level lastVisit totalTestsTaken')
          .lean(),
        selectedStudentIds.length ? TestResult.find(resultQuery).sort({ completedAt: 1 }).lean() : [],
        studentIds.length
          ? TestResult.aggregate([
              { $match: availableExamQuery },
              { $group: { _id: { $ifNull: ['$testId', '$testType'] }, name: { $first: { $ifNull: ['$testName', '$testType'] } } } },
              { $sort: { name: 1 } },
              { $limit: 100 },
            ])
          : [],
      ]);

      const resultsByStudent = new Map<string, any[]>();
      for (const result of results as any[]) {
        const key = String(result.userId);
        resultsByStudent.set(key, [...(resultsByStudent.get(key) || []), result]);
      }
      const percentage = (values: number[]) => values.length
        ? Math.round(values.reduce((sum, value) => sum + Number(value || 0), 0) / values.length)
        : 0;
      const completionRate = (studentResults: any[]) => {
        const totals = studentResults.reduce((summary, result) => ({
          answered: summary.answered + Math.max(0, Number(result.correctAnswers || 0) + Number(result.wrongAnswers || 0)),
          questions: summary.questions + Math.max(0, Number(result.totalQuestions || 0)),
        }), { answered: 0, questions: 0 });
        return totals.questions ? Math.round((totals.answered / totals.questions) * 100) : 0;
      };
      const areaSummary = (studentResults: any[], field: 'strongAreas' | 'weakAreas') => {
        const counts = new Map<string, number>();
        for (const result of studentResults) {
          for (const area of Array.isArray(result[field]) ? result[field] : []) {
            const label = String(area || '').trim();
            if (label) counts.set(label, (counts.get(label) || 0) + 1);
          }
        }
        return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([name, count]) => ({ name, count }));
      };
      const studentProfiles = (students as any[]).map((student) => {
        const studentResults = resultsByStudent.get(String(student._id)) || [];
        return {
          id: String(student._id),
          fullName: student.fullName || student.username,
          username: student.username,
          level: Number(student.level || 1),
          averageScore: percentage(studentResults.map((result) => result.percentage)),
          completedTests: studentResults.length,
          completionRate: completionRate(studentResults),
          lastActivity: studentResults.at(-1)?.completedAt || null,
          strengths: areaSummary(studentResults, 'strongAreas'),
          weaknesses: areaSummary(studentResults, 'weakAreas'),
          tests: [...studentResults].reverse().map((result) => ({
            id: String(result._id),
            testId: result.testId || result.testType,
            name: result.testName || result.testType,
            type: result.testType,
            score: Number(result.percentage || 0),
            correctAnswers: Number(result.correctAnswers || 0),
            totalQuestions: Number(result.totalQuestions || 0),
            completedAt: result.completedAt,
          })),
        };
      });
      const allScores = (results as any[]).map((result) => Number(result.percentage || 0));
      const overallCompletionRate = completionRate(results as any[]);
      const trendMap = new Map<string, number[]>();
      for (const result of results as any[]) {
        const day = new Date(result.completedAt).toISOString().slice(0, 10);
        trendMap.set(day, [...(trendMap.get(day) || []), Number(result.percentage || 0)]);
      }

      return res.json({
        class: teacherClassResponse(teacherClass, memberships.length),
        filters: {
          period,
          program,
          exam,
          availableExams: (availableExams as any[]).map((item) => ({ value: String(item._id), name: String(item.name) })),
        },
        summary: {
          studentCount: memberships.length,
          studentsWithActivity: new Set((results as any[]).map((result) => String(result.userId))).size,
          completedTests: results.length,
          averageScore: percentage(allScores),
          completionRate: overallCompletionRate,
          trend: [...trendMap.entries()].map(([date, scores]) => ({ date, averageScore: percentage(scores), tests: scores.length })),
        },
        students: studentProfiles,
        generatedAt: new Date(),
      });
    } catch (error) {
      console.error('Teacher class report error:', error);
      return res.status(500).json({ error: 'تعذر تحميل تقرير الفصل' });
    }
  });

  app.post('/api/teacher/classes/:classId/students', requireAuth, requireRole('teacher'), requireMongoForTeacher, async (req: Request, res: Response) => {
    try {
      const identity = teacherIdentity(req);
      if (!mongoose.Types.ObjectId.isValid(req.params.classId)) return res.status(404).json({ error: 'الفصل غير موجود' });
      const identifier = String(req.body?.identifier || '').trim();
      if (identifier.length < 3 || identifier.length > 160) return res.status(400).json({ error: 'أدخل اسم مستخدم أو بريدًا أو رقم جوال صالحًا' });
      const { TeacherClass, TeacherClassMembership, User } = await import('../mongodb/models');
      const teacherClass = await TeacherClass.findOne({ _id: req.params.classId, teacherId: identity.id, isActive: true }).select('_id').lean();
      if (!teacherClass) return res.status(404).json({ error: 'الفصل غير موجود' });
      const normalized = identifier.toLowerCase();
      const phoneCandidates = phoneStorageCandidates(identifier);
      const student = await User.findOne({
        role: 'student',
        isActive: { $ne: false },
        $or: [
          { username: identifier },
          { username: normalized },
          { email: normalized },
          ...(phoneCandidates.length ? [{ phone: { $in: phoneCandidates } }] : []),
        ],
      }).select('fullName username email phone level totalTestsTaken lastVisit isActive').lean();
      if (!student) return res.status(404).json({ error: 'لم يتم العثور على طالب مطابق' });
      const membership = await TeacherClassMembership.create({
        teacherId: identity.id,
        classId: teacherClass._id,
        studentId: student._id,
      });
      return res.status(201).json({
        id: String(student._id),
        fullName: student.fullName || student.username,
        username: student.username,
        email: student.email || '',
        phone: student.phone || '',
        level: Number(student.level || 1),
        totalTestsTaken: Number(student.totalTestsTaken || 0),
        lastVisit: student.lastVisit || null,
        isActive: student.isActive !== false,
        joinedAt: membership.joinedAt,
      });
    } catch (error: any) {
      if (error?.code === 11000) return res.status(409).json({ error: 'الطالب موجود في هذا الفصل بالفعل' });
      console.error('Add teacher class student error:', error);
      return res.status(500).json({ error: 'تعذر إضافة الطالب إلى الفصل' });
    }
  });

  app.delete('/api/teacher/classes/:classId/students/:studentId', requireAuth, requireRole('teacher'), requireMongoForTeacher, async (req: Request, res: Response) => {
    try {
      const identity = teacherIdentity(req);
      if (!mongoose.Types.ObjectId.isValid(req.params.classId) || !mongoose.Types.ObjectId.isValid(req.params.studentId)) {
        return res.status(404).json({ error: 'الطالب أو الفصل غير موجود' });
      }
      const { TeacherClass, TeacherClassMembership } = await import('../mongodb/models');
      const teacherClass = await TeacherClass.findOne({ _id: req.params.classId, teacherId: identity.id, isActive: true }).select('_id').lean();
      if (!teacherClass) return res.status(404).json({ error: 'الفصل غير موجود' });
      const removed = await TeacherClassMembership.deleteOne({
        teacherId: identity.id,
        classId: teacherClass._id,
        studentId: req.params.studentId,
      });
      if (!removed.deletedCount) return res.status(404).json({ error: 'الطالب غير موجود في هذا الفصل' });
      return res.status(204).send();
    } catch (error) {
      console.error('Remove teacher class student error:', error);
      return res.status(500).json({ error: 'تعذر إزالة الطالب من الفصل' });
    }
  });

  // Student-facing diagnostic coach retained under an authenticated student route.
  app.post('/api/student/teacher-analysis', requireAuth, requireRole('student'), async (req: Request, res: Response) => {
    try {
      const { examType, answers, questions, timings } = req.body;
      if (!questions || !Array.isArray(questions)) return res.status(400).json({ error: 'بيانات غير صحيحة' });

      const { generateTeacherPlan } = await import('./services/aiService');

      const wrongQuestions: any[] = [];
      const slowQuestions: any[] = [];
      const catMap: Record<string, { correct: number; total: number }> = {};
      let correctCount = 0;

      questions.forEach((q: any, i: number) => {
        const userAns = answers?.[i] ?? null;
        const timeTaken = timings?.[i] ?? 60;
        const cat = q.category || q.subcategory || 'عام';
        if (!catMap[cat]) catMap[cat] = { correct: 0, total: 0 };
        catMap[cat].total++;
        if (userAns === q.correctOptionIndex) {
          correctCount++;
          catMap[cat].correct++;
        } else {
          wrongQuestions.push({ questionText: q.text, category: cat, subcategory: q.subcategory, timeTaken, options: q.options, correctOptionIndex: q.correctOptionIndex, studentOptionIndex: userAns });
        }
        const avgTime = questions.length > 0 ? (Object.values(timings || {}).reduce((a: any, b: any) => a + b, 0) as number) / questions.length : 60;
        if (timeTaken > avgTime * 1.8) {
          slowQuestions.push({ questionText: q.text, category: cat, subcategory: q.subcategory, timeTaken });
        }
      });

      const categoryBreakdown = Object.entries(catMap).map(([name, v]) => ({ name, ...v }));

      const plan = await generateTeacherPlan({
        examType: examType || 'qudrat',
        totalQuestions: questions.length,
        correctCount,
        wrongQuestions: wrongQuestions.slice(0, 8),
        slowQuestions: slowQuestions.slice(0, 5),
        categoryBreakdown,
      });

      res.json({ plan, correctCount, totalQuestions: questions.length });
    } catch (e: any) {
      console.error('[Teacher analyze] error:', e);
      res.status(500).json({ error: 'فشل في التحليل' });
    }
  });

  app.post('/api/student/teacher-chat', requireAuth, requireRole('student'), async (req: Request, res: Response) => {
    try {
      const { message, context, history } = req.body;
      if (!message) return res.status(400).json({ error: 'الرسالة مطلوبة' });

      const { aiChat } = await import('./services/aiService');

      const systemCtx = context
        ? `المعلم يتحدث مع طالب بعد اختبار تشخيصي. ملخص الأداء: ${context}. تحدث بلغة المعلم الحكيم، لا تذكر أنك ذكاء اصطناعي.`
        : 'أنت معلم خبير متخصص في اختبار القدرات والتحصيلي. تحدث بلغة المعلم الحكيم، لا تذكر أنك ذكاء اصطناعي.';

      const msgs = (history || []).slice(-6).map((m: any) => ({
        role: m.role === 'teacher' ? 'assistant' : 'user',
        content: m.content,
      }));
      msgs.push({ role: 'user', content: message });

      const reply = await aiChat(msgs, systemCtx);
      res.json({ reply });
    } catch (e) {
      res.status(500).json({ error: 'فشل في الرد' });
    }
  });

  // ── Redesigned student product ───────────────────────────────────────────
  registerExamLearningReportRoutes(app, [requireAuth, requireRole('student')]);
  registerQuestionVideoRoutes(app, [requireAuth]);
  registerRemedialPracticeRoutes(app, [requireAuth, requireRole('student')]);
  registerPreparationCourseRoutes(app, [requireAuth, requireRole('student')]);
  // These endpoints always derive the subject from the authenticated session.
  const studentOnly = (req: Request, res: Response): string | null => {
    const user = (req as any).rbacUser;
    if (!user || user.role !== 'student') {
      res.status(403).json({ error: 'هذه الخدمة متاحة للطلاب فقط', code: 'FORBIDDEN' });
      return null;
    }
    return String(user.id);
  };
  const supportedPrograms = new Set(['qudrat', 'tahsili']);
  const tahsiliSubjectTests = {
    math: { label: 'الرياضيات', sourceLabel: 'رياضيات', subjectId: 'subject.tahsili.math', minutes: 30 },
    physics: { label: 'الفيزياء', sourceLabel: 'فيزياء', subjectId: 'subject.tahsili.physics', minutes: 30 },
    chemistry: { label: 'الكيمياء', sourceLabel: 'كيمياء', subjectId: 'subject.tahsili.chemistry', minutes: 25 },
    biology: { label: 'الأحياء', sourceLabel: 'أحياء', subjectId: 'subject.tahsili.biology', minutes: 25 },
    environment: { label: 'علم الأرض', sourceLabel: 'علم الأرض', subjectId: 'subject.tahsili.environment', minutes: 20 },
  } as const;
  type TahsiliSubjectTestKey = keyof typeof tahsiliSubjectTests;
  const tahsiliUnscoredPracticeSubjects = {
    ...tahsiliSubjectTests,
    mixed: { label: 'مختلط', sourceLabel: 'مختلط', minutes: 30 },
  } as const;
  type TahsiliUnscoredPracticeSubjectKey = keyof typeof tahsiliUnscoredPracticeSubjects;
  const isUsableUnscoredDraft = (draft: any) => {
    const text = typeof draft?.text === 'string' ? draft.text.trim() : '';
    const options = Array.isArray(draft?.options) ? draft.options : [];
    return text.length >= 8 &&
      text.length <= 2000 &&
      options.length === 4 &&
      options.every((option: unknown) =>
        typeof option === 'string' && option.trim().length > 0 && option.length <= 1000,
      ) &&
      (!draft.requiresImage || Boolean(draft.sourceImageObjectKey));
  };
  const createUnscoredPracticeResult = (attempt: any) => {
    const answers = new Map(
      (attempt.answers || []).map((answer: any) => [String(answer.draftId), answer]),
    );
    return {
      attemptId: String(attempt.attemptId),
      subject: String(attempt.subject),
      label: String(attempt.label),
      totalQuestions: attempt.questions.length,
      answeredQuestions: attempt.answers.filter((answer: any) => answer.selectedOptionIndex !== null).length,
      skippedQuestions: attempt.questions.length - attempt.answers.filter((answer: any) => answer.selectedOptionIndex !== null).length,
      durationSeconds: Math.max(0, Number(attempt.durationSeconds || 0)),
      completedAt: new Date(attempt.completedAt || attempt.startedAt).toISOString(),
      unscored: true as const,
      questions: attempt.questions.map((question: any) => {
        const answer: any = answers.get(String(question.draftId));
        return {
          id: String(question.draftId),
          text: String(question.text),
          options: question.options,
          subcategory: String(question.subcategory || 'عام'),
          topic: String(question.topic || question.subcategory || 'عام'),
          difficulty: question.difficulty || 'intermediate',
          selectedOptionIndex: answer?.selectedOptionIndex ?? null,
          responseTimeSeconds: Math.max(0, Number(answer?.responseTimeSeconds || 0)),
          sourceBook: String(question.sourceBook || 'مصدر التحصيلي'),
          sourcePage: Math.max(1, Number(question.sourcePage || 1)),
          imageUrl: question.sourceImageObjectKey
            ? `/api/tahsili/unscored-practice/${encodeURIComponent(String(attempt.attemptId))}/questions/${encodeURIComponent(String(question.draftId))}/source-image`
            : null,
        };
      }),
    };
  };
  let unscoredPracticeCountsCache: {
    expiresAt: number;
    counts: Map<TahsiliUnscoredPracticeSubjectKey, number>;
  } | null = null;
  const getUnscoredPracticeCounts = async () => {
    if (unscoredPracticeCountsCache && unscoredPracticeCountsCache.expiresAt > Date.now()) {
      return unscoredPracticeCountsCache.counts;
    }
    const drafts = await TahsiliQuestionDraft.find({ status: 'pending_review' })
      .select('subject text options requiresImage sourceImageObjectKey')
      .lean() as any[];
    const counts = new Map<TahsiliUnscoredPracticeSubjectKey, number>(
      Object.keys(tahsiliUnscoredPracticeSubjects).map((subject) => [subject as TahsiliUnscoredPracticeSubjectKey, 0]),
    );
    let mixedCount = 0;
    for (const draft of drafts) {
      if (!isUsableUnscoredDraft(draft)) continue;
      mixedCount += 1;
      const key = (Object.entries(tahsiliUnscoredPracticeSubjects) as Array<[TahsiliUnscoredPracticeSubjectKey, { sourceLabel: string }]>)
        .find(([, config]) => config.sourceLabel === draft.subject)?.[0];
      if (key && key !== 'mixed') counts.set(key, (counts.get(key) || 0) + 1);
    }
    counts.set('mixed', mixedCount);
    unscoredPracticeCountsCache = { expiresAt: Date.now() + 60_000, counts };
    return counts;
  };
  const requireTahsiliStudentAccess = async (req: Request, res: Response) => {
    const studentId = studentOnly(req, res);
    if (!studentId) return null;
    const access = await ensureStudentAccountTrial(
      studentId,
      (req as any).session?.userEmail,
    );
    if (!access) {
      res.status(403).json({
        error: 'تعذر التحقق من اشتراك أو تجربة هذا الحساب.',
        code: 'STUDENT_ENTITLEMENT_NOT_FOUND',
      });
      return null;
    }
    if (!access.paid && !access.active) {
      res.status(402).json({
        error: 'انتهت الفترة التجريبية. اشترك لمتابعة الدراسة.',
        code: 'TRIAL_EXPIRED',
        upgradePath: '/subscription',
      });
      return null;
    }
    return studentId;
  };

  app.get(
    '/api/tahsili/sources',
    requireAuth,
    requireRole('student'),
    async (req: Request, res: Response) => {
      try {
        if (!await requireTahsiliStudentAccess(req, res)) return;
        return res.json({
          sources: TAHSILI_SOURCE_CATALOG
            .slice()
            .sort((a, b) => a.ordinal - b.ordinal)
            .map(({ objectKey: _objectKey, ...source }) => ({
              ...source,
              fileUrl: `/api/tahsili/sources/${source.id}/file`,
            })),
          playlists: TAHSILI_PLAYLIST_REFERENCES,
          totalSources: TAHSILI_SOURCE_CATALOG.length,
        });
      } catch (error) {
        req.log.error({ err: error }, 'Unable to load Tahsili study sources');
        return res.status(503).json({
          error: 'تعذر تحميل مصادر التحصيلي الآن.',
          code: 'TAHSILI_SOURCE_CATALOG_UNAVAILABLE',
        });
      }
    },
  );

  app.get(
    '/api/tahsili/sources/:sourceId/file',
    requireAuth,
    requireRole('student'),
    async (req: Request, res: Response) => {
      const source = TAHSILI_SOURCE_CATALOG.find(
        (item) => item.id === String(req.params.sourceId),
      );
      if (!source) {
        return res.status(404).json({
          error: 'ملف المصدر غير موجود.',
          code: 'TAHSILI_SOURCE_NOT_FOUND',
        });
      }
      try {
        if (!await requireTahsiliStudentAccess(req, res)) return;
        const range = typeof req.headers.range === 'string' ? req.headers.range : undefined;
        const controller = new AbortController();
        const requestTimeout = setTimeout(() => controller.abort(), 30_000);
        let upstream: Awaited<ReturnType<typeof fetchR2VerbalObject>>;
        try {
          upstream = await fetchR2VerbalObject(source.objectKey, {
            method: 'GET',
            range,
            signal: controller.signal,
          });
        } finally {
          clearTimeout(requestTimeout);
        }
        if (!upstream.ok && upstream.status !== 206) {
          return res.status(upstream.status === 404 ? 404 : 503).json({
            error: upstream.status === 404
              ? 'ملف المصدر غير متاح في التخزين.'
              : 'تعذر فتح ملف المصدر الآن.',
            code: upstream.status === 404
              ? 'TAHSILI_SOURCE_FILE_MISSING'
              : 'TAHSILI_SOURCE_FILE_UNAVAILABLE',
          });
        }
        res.status(upstream.status);
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(source.originalName)}`);
        res.setHeader('Cache-Control', 'private, no-store');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        for (const header of ['content-length', 'content-range', 'accept-ranges', 'etag']) {
          const value = upstream.headers.get(header);
          if (value) res.setHeader(header, value);
        }
        if (!upstream.body) return res.end();
        const abortUpstreamOnDisconnect = () => {
          if (!res.writableFinished) controller.abort();
        };
        res.once('close', abortUpstreamOnDisconnect);
        try {
          await pipeline(Readable.fromWeb(upstream.body as any), res);
        } catch (error) {
          if (!req.aborted) {
            req.log.warn({ err: error, sourceId: source.id }, 'Tahsili source stream ended before completion');
          }
          if (!res.destroyed) res.destroy();
        } finally {
          res.off('close', abortUpstreamOnDisconnect);
        }
      } catch (error) {
        const statusCode = error instanceof Error && /range/i.test(error.message) ? 416 : 503;
        req.log.error({ err: error, sourceId: source.id }, 'Unable to stream Tahsili source PDF');
        if (!res.headersSent) {
          return res.status(statusCode).json({
            error: statusCode === 416 ? 'نطاق صفحات الملف المطلوب غير صالح.' : 'تعذر فتح ملف المصدر الآن.',
            code: statusCode === 416
              ? 'TAHSILI_SOURCE_RANGE_INVALID'
              : 'TAHSILI_SOURCE_FILE_UNAVAILABLE',
          });
        }
        res.destroy(error as Error);
      }
    },
  );

  const subjectLearningHistory = async (studentId: string, subjectId: string) => {
    const attempts = await LearningAttempt.find({
      studentId,
      programId: 'program.tahsili',
      subjectId,
      sourceType: 'mongo_tahsili_question',
      isAnswered: true,
    }).select('questionId isCorrect metadata').lean() as any[];
    const bySubcategory = new Map<string, { attempts: number; correct: number }>();
    for (const attempt of attempts) {
      const metadata = attempt.metadata && typeof attempt.metadata === 'object' ? attempt.metadata : {};
      const subcategory = String(metadata.subcategory || metadata.topic || 'عام').trim() || 'عام';
      const current = bySubcategory.get(subcategory) || { attempts: 0, correct: 0 };
      current.attempts += 1;
      current.correct += attempt.isCorrect ? 1 : 0;
      bySubcategory.set(subcategory, current);
    }
    return { attempts, bySubcategory };
  };

  app.get(
    '/api/tahsili/subject-tests/overview',
    requireAuth,
    requireRole('student'),
    async (req: Request, res: Response) => {
      const studentId = studentOnly(req, res);
      if (!studentId) return;
      if (!await requireTahsiliStudentAccess(req, res)) return;
      try {
        const [subjects, unscoredCounts] = await Promise.all([
          Promise.all(
            Object.entries(tahsiliSubjectTests).map(async ([subject, config]) => {
              const [verifiedQuestionCount, history] = await Promise.all([
                TahsiliQuestion.countDocuments({ subject: config.sourceLabel, answerConfidence: 'verified' }),
                subjectLearningHistory(studentId, config.subjectId),
              ]);
              const attempts = history.attempts.length;
              const correctAttempts = history.attempts.filter((attempt: any) => attempt.isCorrect).length;
              const focusAreas = Array.from(history.bySubcategory.entries())
                .map(([subcategory, stats]) => ({
                  subcategory,
                  attempts: stats.attempts,
                  accuracy: stats.attempts ? Math.round((stats.correct / stats.attempts) * 100) : 0,
                }))
                .filter((area) => area.attempts >= 2 && area.accuracy < 70)
                .sort((a, b) => a.accuracy - b.accuracy || b.attempts - a.attempts)
                .slice(0, 3);
              return {
                subject,
                label: config.label,
                verifiedQuestionCount,
                attempts,
                correctAttempts,
                accuracy: attempts ? Math.round((correctAttempts / attempts) * 100) : null,
                focusAreas,
              };
            }),
          ),
          getUnscoredPracticeCounts(),
        ]);
        const unscoredSubjects = (Object.entries(tahsiliUnscoredPracticeSubjects) as Array<[TahsiliUnscoredPracticeSubjectKey, { label: string }]>)
          .map(([subject, config]) => ({
            subject,
            label: config.label,
            questionCount: unscoredCounts.get(subject) || 0,
          }));
        return res.json({ subjects, unscoredSubjects });
      } catch (error) {
        req.log.error({ err: error }, 'Unable to load Tahsili subject test overview');
        return res.status(503).json({
          error: 'تعذر تحميل مواد التحصيلي الآن.',
          code: 'TAHSILI_SUBJECT_TEST_OVERVIEW_UNAVAILABLE',
        });
      }
    },
  );

  app.post(
    '/api/tahsili/unscored-practice/start',
    requireAuth,
    requireRole('student'),
    async (req: Request, res: Response) => {
      const studentId = studentOnly(req, res);
      if (!studentId) return;
      if (!await requireTahsiliStudentAccess(req, res)) return;
      const parsed = StartTahsiliUnscoredPracticeBody.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          error: 'المادة أو عدد الأسئلة غير صالح.',
          code: 'INVALID_TAHSILI_UNSCORED_PRACTICE',
        });
      }
      const subject = parsed.data.subject as TahsiliUnscoredPracticeSubjectKey;
      const config = tahsiliUnscoredPracticeSubjects[subject];
      if (!config) {
        return res.status(400).json({ error: 'المادة المحددة غير مدعومة.' });
      }
      try {
        const draftQuery = TahsiliQuestionDraft.find({ status: 'pending_review' });
        if (subject !== 'mixed') draftQuery.where('subject').equals(config.sourceLabel);
        const drafts = await draftQuery
          .select('_id subject subcategory text options difficulty topic sourcePage sourceImageObjectKey requiresImage sourceBook')
          .lean() as any[];
        const eligible = drafts.filter(isUsableUnscoredDraft);
        if (eligible.length === 0) {
          return res.status(503).json({
            error: `لا توجد أسئلة قابلة للعرض كتدريب في مادة ${config.label} حاليًا.`,
            code: 'TAHSILI_UNSCORED_PRACTICE_POOL_EMPTY',
          });
        }
        const requestedCount = parsed.data.questionCount ?? 20;
        const selectedCount = Math.min(requestedCount, eligible.length);
        const selected = [...eligible]
          .sort(() => Math.random() - 0.5)
          .slice(0, selectedCount);
        const timeLimitMinutes = Math.ceil((selected.length / 20) * config.minutes);
        const attemptId = crypto.randomUUID();
        const startedAt = new Date();
        const snapshot = selected.map((draft: any) => ({
          draftId: String(draft._id),
          text: draft.text.trim(),
          options: draft.options.map((option: string) => option.trim()),
          subcategory: String(draft.subcategory || 'عام'),
          topic: String(draft.topic || draft.subcategory || 'عام'),
          difficulty: draft.difficulty || 'intermediate',
          sourceBook: String(draft.sourceBook || 'مصدر التحصيلي'),
          sourcePage: Math.max(1, Number(draft.sourcePage || 1)),
          ...(draft.sourceImageObjectKey ? { sourceImageObjectKey: String(draft.sourceImageObjectKey) } : {}),
        }));
        await TahsiliUnscoredPracticeAttempt.create({
          attemptId,
          studentId,
          subject,
          label: config.label,
          startedAt,
          timeLimitMinutes,
          questions: snapshot,
          answers: [],
          state: 'in_progress',
        });
        return res.json(StartTahsiliUnscoredPracticeResponse.parse({
          attemptId,
          mode: 'unscored',
          subject,
          label: config.label,
          questionCount: snapshot.length,
          timeLimitMinutes,
          rationale: 'هذا تدريب من أسئلة قيد المراجعة. سيُحفظ اختيارك والوقت فقط، من دون تصحيح أو درجة، ولن يدخل في تحليل مستواك.',
          questions: snapshot.map((question) => ({
            id: question.draftId,
            text: question.text,
            options: question.options,
            subcategory: question.subcategory,
            topic: question.topic,
            difficulty: question.difficulty,
            imageUrl: question.sourceImageObjectKey
              ? `/api/tahsili/unscored-practice/${encodeURIComponent(attemptId)}/questions/${encodeURIComponent(question.draftId)}/source-image`
              : null,
          })),
        }));
      } catch (error) {
        req.log.error({ err: error, subject }, 'Unable to start unscored Tahsili practice');
        return res.status(503).json({
          error: 'تعذر بدء التدريب غير المصحح الآن.',
          code: 'TAHSILI_UNSCORED_PRACTICE_START_FAILED',
        });
      }
    },
  );

  app.post(
    '/api/tahsili/unscored-practice/submit',
    requireAuth,
    requireRole('student'),
    async (req: Request, res: Response) => {
      const studentId = studentOnly(req, res);
      if (!studentId) return;
      if (!await requireTahsiliStudentAccess(req, res)) return;
      const parsed = SubmitTahsiliUnscoredPracticeBody.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          error: 'إجابات التدريب غير صالحة.',
          code: 'INVALID_TAHSILI_UNSCORED_PRACTICE_SUBMISSION',
        });
      }
      try {
        const attempt = await TahsiliUnscoredPracticeAttempt.findOne({
          attemptId: parsed.data.attemptId,
          studentId,
        });
        if (!attempt) {
          return res.status(404).json({ error: 'جلسة التدريب غير موجودة.' });
        }
        if (attempt.state === 'completed') {
          return res.json(SubmitTahsiliUnscoredPracticeResponse.parse(createUnscoredPracticeResult(attempt)));
        }
        if (Date.now() - attempt.startedAt.getTime() > 24 * 60 * 60 * 1000) {
          return res.status(410).json({ error: 'انتهت صلاحية جلسة التدريب؛ ابدأ تدريبًا جديدًا.' });
        }
        const submittedAnswers = new Map<string, { selectedOptionIndex: number | null; responseTime: number }>();
        for (const answer of parsed.data.answers) {
          if (submittedAnswers.has(answer.questionId)) {
            return res.status(400).json({ error: 'تم إرسال إجابة مكررة للسؤال نفسه.' });
          }
          submittedAnswers.set(answer.questionId, {
            selectedOptionIndex: answer.selectedOptionIndex,
            responseTime: Math.max(0, Math.min(14400, Math.floor(answer.responseTime || 0))),
          });
        }
        const questionIds = attempt.questions.map((question) => String(question.draftId));
        if (
          submittedAnswers.size !== questionIds.length ||
          questionIds.some((id) => !submittedAnswers.has(id)) ||
          [...submittedAnswers.keys()].some((id) => !questionIds.includes(id))
        ) {
          return res.status(400).json({ error: 'الإجابات لا تطابق أسئلة جلسة التدريب.' });
        }
        for (const question of attempt.questions) {
          const answer = submittedAnswers.get(String(question.draftId))!;
          if (answer.selectedOptionIndex !== null && answer.selectedOptionIndex >= question.options.length) {
            return res.status(400).json({ error: 'أحد الاختيارات لا يطابق خيارات السؤال.' });
          }
        }
        attempt.answers = attempt.questions.map((question) => {
          const answer = submittedAnswers.get(String(question.draftId))!;
          return {
            draftId: String(question.draftId),
            selectedOptionIndex: answer.selectedOptionIndex,
            responseTimeSeconds: answer.responseTime,
          };
        });
        attempt.durationSeconds = Math.max(
          0,
          Math.min(14400, Math.floor(parsed.data.timeTakenSeconds ?? (Date.now() - attempt.startedAt.getTime()) / 1000)),
        );
        attempt.completedAt = new Date();
        attempt.state = 'completed';
        await attempt.save();
        return res.json(SubmitTahsiliUnscoredPracticeResponse.parse(createUnscoredPracticeResult(attempt)));
      } catch (error) {
        req.log.error({ err: error, attemptId: parsed.data.attemptId }, 'Unable to save unscored Tahsili practice');
        return res.status(503).json({
          error: 'تعذر حفظ سجل التدريب الآن. حاول الإرسال مرة أخرى.',
          code: 'TAHSILI_UNSCORED_PRACTICE_SUBMIT_FAILED',
        });
      }
    },
  );

  app.get(
    '/api/tahsili/unscored-practice/history',
    requireAuth,
    requireRole('student'),
    async (req: Request, res: Response) => {
      const studentId = studentOnly(req, res);
      if (!studentId) return;
      if (!await requireTahsiliStudentAccess(req, res)) return;
      try {
        const attempts = await TahsiliUnscoredPracticeAttempt.find({
          studentId,
          state: 'completed',
        })
          .sort({ completedAt: -1 })
          .limit(20)
          .select('attemptId subject label questions answers durationSeconds completedAt startedAt')
          .lean() as any[];
        const summaries = attempts.map((attempt) => {
          const answeredQuestions = attempt.answers.filter((answer: any) => answer.selectedOptionIndex !== null).length;
          return {
            attemptId: String(attempt.attemptId),
            subject: String(attempt.subject),
            label: String(attempt.label),
            totalQuestions: attempt.questions.length,
            answeredQuestions,
            skippedQuestions: attempt.questions.length - answeredQuestions,
            durationSeconds: Math.max(0, Number(attempt.durationSeconds || 0)),
            completedAt: new Date(attempt.completedAt || attempt.startedAt).toISOString(),
            unscored: true as const,
          };
        });
        return res.json(ListTahsiliUnscoredPracticeHistoryResponse.parse({ attempts: summaries }));
      } catch (error) {
        req.log.error({ err: error }, 'Unable to load unscored Tahsili practice history');
        return res.status(503).json({ error: 'تعذر تحميل سجل التدريب الآن.' });
      }
    },
  );

  app.get(
    '/api/tahsili/unscored-practice/history/:attemptId',
    requireAuth,
    requireRole('student'),
    async (req: Request, res: Response) => {
      const studentId = studentOnly(req, res);
      if (!studentId) return;
      if (!await requireTahsiliStudentAccess(req, res)) return;
      const parsed = GetTahsiliUnscoredPracticeResultParams.safeParse(req.params);
      if (!parsed.success) return res.status(400).json({ error: 'معرّف النتيجة غير صالح.' });
      try {
        const attempt = await TahsiliUnscoredPracticeAttempt.findOne({
          attemptId: parsed.data.attemptId,
          studentId,
          state: 'completed',
        }).lean() as any;
        if (!attempt) return res.status(404).json({ error: 'لم يتم العثور على سجل التدريب.' });
        return res.json(GetTahsiliUnscoredPracticeResultResponse.parse(createUnscoredPracticeResult(attempt)));
      } catch (error) {
        req.log.error({ err: error, attemptId: parsed.data.attemptId }, 'Unable to load unscored Tahsili result');
        return res.status(503).json({ error: 'تعذر تحميل نتيجة التدريب الآن.' });
      }
    },
  );

  app.get(
    '/api/tahsili/unscored-practice/:attemptId/questions/:questionId/source-image',
    requireAuth,
    requireRole('student'),
    async (req: Request, res: Response) => {
      const studentId = studentOnly(req, res);
      if (!studentId) return;
      if (!await requireTahsiliStudentAccess(req, res)) return;
      const params = GetTahsiliUnscoredPracticeSourceImageParams.safeParse(req.params);
      if (!params.success) return res.status(400).json({ error: 'مرجع صورة السؤال غير صالح.' });
      const { attemptId, questionId } = params.data;
      try {
        const attempt = await TahsiliUnscoredPracticeAttempt.findOne({ attemptId, studentId })
          .select('questions.draftId questions.sourceImageObjectKey')
          .lean() as any;
        const question = attempt?.questions?.find((item: any) => String(item.draftId) === questionId);
        if (!question?.sourceImageObjectKey) return res.status(404).json({ error: 'صورة السؤال غير متاحة.' });
        const upstream = await fetchR2VerbalObject(question.sourceImageObjectKey, {
          method: 'GET',
          range: typeof req.headers.range === 'string' ? req.headers.range : undefined,
        });
        if (!upstream.ok && upstream.status !== 206) {
          return res.status(upstream.status === 404 ? 404 : 502).json({ error: 'تعذر تحميل صورة السؤال.' });
        }
        res.status(upstream.status);
        for (const header of ['content-type', 'content-length', 'content-range', 'accept-ranges', 'etag']) {
          const value = upstream.headers.get(header);
          if (value) res.setHeader(header, value);
        }
        res.setHeader('Cache-Control', 'private, no-store');
        if (!upstream.body) return res.end();
        Readable.fromWeb(upstream.body as any).pipe(res);
      } catch (error) {
        req.log.error({ err: error, attemptId, questionId }, 'Unable to serve unscored Tahsili question image');
        if (!res.headersSent) res.status(503).json({ error: 'تعذر تحميل صورة السؤال الآن.' });
      }
    },
  );

  app.post(
    '/api/tahsili/subject-tests/start',
    requireAuth,
    requireRole('student'),
    async (req: Request, res: Response) => {
      const studentId = studentOnly(req, res);
      if (!studentId) return;
      if (!await requireTahsiliStudentAccess(req, res)) return;
      const parsed = StartTahsiliSubjectTestBody.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          error: 'المادة أو عدد الأسئلة غير صالح.',
          code: 'INVALID_TAHSILI_SUBJECT_TEST',
        });
      }
      const subject = parsed.data.subject as TahsiliSubjectTestKey;
      const config = tahsiliSubjectTests[subject];
      if (!config) {
        return res.status(400).json({
          error: 'المادة المحددة غير مدعومة.',
          code: 'INVALID_TAHSILI_SUBJECT',
        });
      }
      try {
        const [questions, history] = await Promise.all([
          TahsiliQuestion.find({
            subject: config.sourceLabel,
            answerConfidence: 'verified',
          })
            .select('questionId subject subcategory text options correctOptionIndex difficulty topic explanation sourcePage sourceQuestionNumber sourceBook sourceImageObjectKey')
            .lean() as any,
          subjectLearningHistory(studentId, config.subjectId),
        ]);
        const eligible = questions.filter((question: any) =>
          typeof question.text === 'string' &&
          Array.isArray(question.options) &&
          question.options.length >= 2 &&
          Number.isInteger(question.correctOptionIndex) &&
          question.correctOptionIndex >= 0 &&
          question.correctOptionIndex < question.options.length,
        );
        if (!eligible.length) {
          return res.status(503).json({
            error: `لا توجد أسئلة معتمدة كافية لمادة ${config.label} حتى الآن.`,
            code: 'TAHSILI_SUBJECT_QUESTION_POOL_EMPTY',
          });
        }
        const requestedCount = parsed.data.questionCount ?? 20;
        const questionCount = Math.min(requestedCount, eligible.length);
        const attemptedIds = new Set(history.attempts.map((attempt: any) => String(attempt.questionId)));
        const unseen = eligible.filter((question: any) => !attemptedIds.has(String(question.questionId)));
        const candidates = unseen.length >= questionCount ? unseen : eligible;
        const weakSubcategories = Array.from(history.bySubcategory.entries())
          .filter(([, stats]) => stats.attempts >= 2 && stats.correct / stats.attempts < 0.7)
          .sort((a, b) => a[1].correct / a[1].attempts - b[1].correct / b[1].attempts)
          .slice(0, 3)
          .map(([subcategory]) => subcategory);
        const weakSet = new Set(weakSubcategories);
        const jitter = new Map<number, number>();
        for (const question of candidates) jitter.set(question.questionId, Math.random());
        const sorted = [...candidates].sort((a: any, b: any) => {
          const aSubcategory = String(a.subcategory || a.topic || 'عام');
          const bSubcategory = String(b.subcategory || b.topic || 'عام');
          const aWeakness = weakSet.has(aSubcategory) ? 1 : 0;
          const bWeakness = weakSet.has(bSubcategory) ? 1 : 0;
          return bWeakness - aWeakness ||
            Number(attemptedIds.has(String(a.questionId))) - Number(attemptedIds.has(String(b.questionId))) ||
            (jitter.get(b.questionId)! - jitter.get(a.questionId)!);
        });
        const selected: any[] = [];
        const selectedBySubcategory = new Map<string, number>();
        const categoryLimit = Math.max(1, Math.ceil(questionCount * 0.5));
        for (const question of sorted) {
          const subcategory = String(question.subcategory || question.topic || 'عام');
          if ((selectedBySubcategory.get(subcategory) || 0) >= categoryLimit) continue;
          selected.push(question);
          selectedBySubcategory.set(subcategory, (selectedBySubcategory.get(subcategory) || 0) + 1);
          if (selected.length >= questionCount) break;
        }
        if (selected.length < questionCount) {
          const selectedIds = new Set(selected.map((question) => question.questionId));
          for (const question of sorted) {
            if (selectedIds.has(question.questionId)) continue;
            selected.push(question);
            if (selected.length >= questionCount) break;
          }
        }
        const attemptId = crypto.randomUUID();
        const personalizationMode = weakSubcategories.length ? 'weakness_focus' : 'diagnostic';
        const questionsForClient = selected.map((question: any) => ({
          id: String(question.questionId),
          text: question.text,
          options: question.options,
          subcategory: String(question.subcategory || 'عام'),
          topic: String(question.topic || question.subcategory || 'عام'),
          difficulty: question.difficulty || 'intermediate',
          imageUrl: question.sourceImageObjectKey
            ? `/api/tahsili/question-bank/${question.questionId}/source-image`
            : null,
        }));
        const attempts = (req.session as any).tahsiliSubjectTestAttempts || {};
        const now = Date.now();
        for (const [oldId, oldAttempt] of Object.entries(attempts) as Array<[string, any]>) {
          if (now - Number(oldAttempt.createdAt || 0) > 2 * 60 * 60 * 1000 || oldAttempt.userId !== studentId) {
            delete attempts[oldId];
          }
        }
        attempts[attemptId] = {
          userId: studentId,
          subject,
          createdAt: now,
          questionIds: selected.map((question: any) => String(question.questionId)),
          personalizationMode,
          focusSubcategories: weakSubcategories,
        };
        (req.session as any).tahsiliSubjectTestAttempts = attempts;
        await new Promise<void>((resolve, reject) =>
          req.session.save((error) => error ? reject(error) : resolve()),
        );
        return res.json({
          attemptId,
          subject,
          label: config.label,
          questionCount: selected.length,
          timeLimitMinutes: config.minutes,
          personalizationMode,
          rationale: weakSubcategories.length
            ? `زادت أسئلة ${weakSubcategories.join('، ')} لأنها أظهرت دقة أقل من 70% في إجاباتك السابقة.`
            : 'اختبار تشخيصي متوازن؛ سيبدأ تخصيصه بعد حفظ إجاباتك المعتمدة.',
          focusSubcategories: weakSubcategories,
          questions: questionsForClient,
        });
      } catch (error) {
        req.log.error({ err: error, subject }, 'Unable to start Tahsili subject test');
        return res.status(503).json({
          error: 'تعذر إنشاء اختبار المادة الآن.',
          code: 'TAHSILI_SUBJECT_TEST_START_FAILED',
        });
      }
    },
  );

  app.post(
    '/api/tahsili/subject-tests/submit',
    requireAuth,
    requireRole('student'),
    async (req: Request, res: Response) => {
      const studentId = studentOnly(req, res);
      if (!studentId) return;
      if (!await requireTahsiliStudentAccess(req, res)) return;
      const parsed = SubmitTahsiliSubjectTestBody.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          error: 'إجابات الاختبار غير صالحة.',
          code: 'INVALID_TAHSILI_SUBJECT_TEST_SUBMISSION',
        });
      }
      const attemptId = parsed.data.attemptId;
      const attempts = (req.session as any).tahsiliSubjectTestAttempts || {};
      const attempt = attempts[attemptId];
      if (!attempt || attempt.userId !== studentId) {
        return res.status(400).json({
          error: 'جلسة الاختبار غير موجودة أو لا تخص هذا الحساب.',
          code: 'TAHSILI_SUBJECT_TEST_NOT_FOUND',
        });
      }
      if (attempt.result) return res.json(attempt.result);
      if (Date.now() - Number(attempt.createdAt) > 2 * 60 * 60 * 1000) {
        delete attempts[attemptId];
        (req.session as any).tahsiliSubjectTestAttempts = attempts;
        await new Promise<void>((resolve) => req.session.save(() => resolve()));
        return res.status(410).json({
          error: 'انتهت صلاحية الاختبار؛ ابدأ اختبارًا جديدًا.',
          code: 'TAHSILI_SUBJECT_TEST_EXPIRED',
        });
      }
      const submittedAnswers = new Map<string, number | null>();
      for (const answer of parsed.data.answers) {
        if (submittedAnswers.has(answer.questionId)) {
          return res.status(400).json({
            error: 'تم إرسال إجابة مكررة للسؤال نفسه.',
            code: 'DUPLICATE_TAHSILI_SUBJECT_TEST_ANSWER',
          });
        }
        submittedAnswers.set(answer.questionId, answer.selectedOptionIndex);
      }
      const allowedIds = new Set<string>(attempt.questionIds);
      if (
        submittedAnswers.size !== allowedIds.size ||
        [...allowedIds].some((id) => !submittedAnswers.has(id)) ||
        [...submittedAnswers.keys()].some((id) => !allowedIds.has(id))
      ) {
        return res.status(400).json({
          error: 'إجاباتك لا تطابق أسئلة جلسة الاختبار.',
          code: 'TAHSILI_SUBJECT_TEST_QUESTION_MISMATCH',
        });
      }
      const config = tahsiliSubjectTests[attempt.subject as TahsiliSubjectTestKey];
      if (!config) return res.status(400).json({ error: 'المادة غير صالحة.' });
      try {
        const questionIds = attempt.questionIds.map((id: string) => Number(id));
        const questions = await TahsiliQuestion.find({
          questionId: { $in: questionIds },
          subject: config.sourceLabel,
          answerConfidence: 'verified',
        })
          .select('questionId subject subcategory text options correctOptionIndex difficulty topic explanation sourcePage sourceQuestionNumber sourceBook sourceImageObjectKey')
          .lean() as any[];
        const byId = new Map(questions.map((question) => [String(question.questionId), question]));
        if (questions.length !== attempt.questionIds.length) {
          return res.status(409).json({
            error: 'تغيرت بعض أسئلة الاختبار أو لم تعد إجاباتها معتمدة.',
            code: 'TAHSILI_SUBJECT_TEST_QUESTIONS_CHANGED',
          });
        }
        const ordered = attempt.questionIds.map((id: string) => byId.get(id));
        if (ordered.some((question: any) =>
          !question ||
          !Array.isArray(question.options) ||
          !Number.isInteger(question.correctOptionIndex) ||
          question.correctOptionIndex < 0 ||
          question.correctOptionIndex >= question.options.length,
        )) {
          return res.status(409).json({
            error: 'تعذر التحقق من إجابات الاختبار.',
            code: 'TAHSILI_SUBJECT_TEST_ANSWER_KEY_INVALID',
          });
        }
        const answered = ordered
          .map((question: any) => ({ question, selected: submittedAnswers.get(String(question.questionId)) }))
          .filter((item: any) => item.selected !== null);
        await mapWithConcurrency(answered, 8, ({ question, selected }: any) =>
          recordVerifiedLearningAttempt(studentId, {
            questionId: String(question.questionId),
            sourceType: 'mongo_tahsili_question',
            sourceKey: `tahsili-subject-test:${attemptId}`,
            programId: 'program.tahsili',
            subjectId: config.subjectId,
            selectedAnswer: selected,
            responseTime: parsed.data.answers.find((answer) => answer.questionId === String(question.questionId))?.responseTime || 0,
            idempotencyKey: `${attemptId}:${question.questionId}`,
            metadata: {
              category: config.label,
              subcategory: String(question.subcategory || 'عام'),
              topic: String(question.topic || question.subcategory || 'عام'),
              difficulty: question.difficulty || 'intermediate',
              flow: 'tahsili-subject-adaptive-test',
            },
          }, {
            correctOptionIndex: Number(question.correctOptionIndex),
            optionsCount: question.options.length,
          }),
        );
        const correctAnswers = answered.filter(({ question, selected }: any) =>
          Number(question.correctOptionIndex) === selected,
        ).length;
        const answeredQuestions = answered.length;
        const totalQuestions = ordered.length;
        const wrongAnswers = answeredQuestions - correctAnswers;
        const result = {
          attemptId,
          subject: attempt.subject,
          subjectId: config.subjectId,
          testResultId: undefined as string | undefined,
          label: config.label,
          totalQuestions,
          answeredQuestions,
          correctAnswers,
          wrongAnswers,
          skippedQuestions: totalQuestions - answeredQuestions,
          percentage: totalQuestions ? Math.round((correctAnswers / totalQuestions) * 10000) / 100 : 0,
          grade: correctAnswers / totalQuestions >= 0.9 ? 'ممتاز'
            : correctAnswers / totalQuestions >= 0.8 ? 'جيد جداً'
              : correctAnswers / totalQuestions >= 0.7 ? 'جيد'
                : correctAnswers / totalQuestions >= 0.6 ? 'مقبول' : 'يحتاج إلى مراجعة',
          personalizationMode: attempt.personalizationMode,
          focusSubcategories: attempt.focusSubcategories,
          questions: ordered.map((question: any) => {
            const selectedOptionIndex = submittedAnswers.get(String(question.questionId)) ?? null;
            return {
              id: String(question.questionId),
              text: question.text,
              options: question.options,
              subcategory: String(question.subcategory || 'عام'),
              topic: String(question.topic || question.subcategory || 'عام'),
              difficulty: question.difficulty || 'intermediate',
              imageUrl: question.sourceImageObjectKey
                ? `/api/tahsili/question-bank/${question.questionId}/source-image`
                : null,
              selectedOptionIndex,
              correctOptionIndex: Number(question.correctOptionIndex),
              isCorrect: selectedOptionIndex === null
                ? null
                : selectedOptionIndex === Number(question.correctOptionIndex),
              explanation: String(question.explanation || ''),
            };
          }),
        };
        const { TestResult } = await import('../mongodb/models');
        let savedResult = await TestResult.findOne({
          userId: studentId,
          program: 'tahsili',
          testId: attemptId,
        });
        if (savedResult && (
          savedResult.subjectId !== config.subjectId ||
          savedResult.totalQuestions !== totalQuestions ||
          savedResult.correctAnswers !== correctAnswers
        )) {
          return res.status(409).json({
            error: 'سبق حفظ نتيجة هذه الجلسة بهوية مختلفة؛ لم يتم استبدالها.',
            code: 'TAHSILI_SUBJECT_TEST_RESULT_CONFLICT',
          });
        }
        if (!savedResult) {
          const elapsedSeconds = Math.min(
            14_400,
            Math.max(0, Math.floor((Date.now() - Number(attempt.createdAt || Date.now())) / 1000)),
          );
          savedResult = await TestResult.create({
            userId: studentId,
            program: 'tahsili',
            subjectId: config.subjectId,
            testType: 'custom',
            testId: attemptId,
            testName: `اختبار التحصيلي - ${config.label}`,
            difficulty: 'mixed',
            subcategory: config.label,
            score: correctAnswers,
            totalQuestions,
            correctAnswers,
            wrongAnswers,
            skippedQuestions: totalQuestions - answeredQuestions,
            percentage: result.percentage,
            timeTaken: elapsedSeconds,
            timeLimit: config.minutes,
            pointsEarned: 0,
            isOfficial: false,
            questionDetails: result.questions,
            weakAreas: attempt.focusSubcategories || [],
            strongAreas: [],
            completedAt: new Date(),
          });
        }
        result.testResultId = String(savedResult._id);
        attempt.result = result;
        attempts[attemptId] = attempt;
        (req.session as any).tahsiliSubjectTestAttempts = attempts;
        await new Promise<void>((resolve, reject) =>
          req.session.save((error) => error ? reject(error) : resolve()),
        );
        return res.json(result);
      } catch (error) {
        req.log.error({ err: error, attemptId }, 'Unable to submit Tahsili subject test');
        return res.status(503).json({
          error: 'تعذر حفظ نتيجة الاختبار الآن. إجاباتك لم تُعتمد؛ حاول الإرسال مرة أخرى.',
          code: 'TAHSILI_SUBJECT_TEST_SUBMIT_FAILED',
        });
      }
    },
  );

  const getRiyadhDayKey = (date = new Date()) => {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Riyadh',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const part = (type: string) => parts.find((entry) => entry.type === type)?.value || '';
    return `${part('year')}-${part('month')}-${part('day')}`;
  };

  const getDailyAdaptiveTestView = async (
    test: any,
    studentId: string,
  ) => {
    const { Question } = await import('../mongodb/models');
    const ids = (test.questionIds || [])
      .filter((id: unknown) => mongoose.Types.ObjectId.isValid(String(id)))
      .map((id: string) => new mongoose.Types.ObjectId(id));
    const documents = await Question.find({ _id: { $in: ids } })
      .select(
        '_id questionId category subcategory text options difficulty explanation studentTip imageUrl imageUrls source',
      )
      .lean() as any[];
    const byId = new Map(documents.map((question) => [String(question._id), question]));
    const completed = test.state === 'completed';
    const answerByQuestionId = new Map<string, any>(
      (test.answers || []).map((answer: any) => [String(answer.questionId), answer]),
    );
    const questions = (test.questionIds || []).flatMap((id: string) => {
      const question = byId.get(String(id));
      if (!question) return [];
      const base = {
        id: String(question._id),
        category: question.category,
        subcategory: question.subcategory || 'عام',
        text: question.text,
        options: Array.isArray(question.options) ? question.options : [],
        difficulty: question.difficulty,
        imageUrl: question.imageUrl,
        imageUrls: question.imageUrls,
        passageText: question.source?.passageText,
      };
      if (!completed) return [base];
      const answer = answerByQuestionId.get(String(id));
      if (!answer) return [base];
      return [{
        ...base,
        selectedIndex: answer.selectedIndex,
        correctIndex: answer.correctIndex,
        isCorrect: answer.isCorrect,
        explanation: answer.explanation || question.explanation || question.studentTip || '',
        tailoredFeedback: answer.tailoredFeedback || '',
      }];
    });
    return {
      id: String(test._id),
      dayKey: test.dayKey,
      category: test.category,
      focusSubcategory: test.focusSubcategory || null,
      status: test.state,
      score: test.score ?? null,
      totalQuestions: test.questionIds?.length || 0,
      completedAt: test.completedAt || null,
      questions,
    };
  };

  app.get(
    '/api/student/learning-coach',
    requireAuth,
    requireRole('student'),
    async (req: Request, res: Response) => {
      const studentId = studentOnly(req, res);
      if (!studentId) return;
      try {
        res.json(await getStudentLearningCoachReport(studentId));
      } catch (error) {
        req.log.error({ err: error }, 'Unable to build student learning coach report');
        res.status(503).json({
          error: 'تعذر تحليل سجل الإجابات الآن. يمكنك متابعة الاختبار اليومي.',
          code: 'LEARNING_COACH_UNAVAILABLE',
        });
      }
    },
  );

  app.post(
    '/api/student/learning-coach/chat',
    requireAuth,
    requireRole('student'),
    async (req: Request, res: Response) => {
      const studentId = studentOnly(req, res);
      if (!studentId) return;
      const message = typeof req.body?.message === 'string'
        ? req.body.message.trim()
        : '';
      if (!message || message.length > 800) {
        return res.status(400).json({
          error: 'اكتب سؤالًا لا يتجاوز 800 حرف.',
          code: 'INVALID_COACH_MESSAGE',
        });
      }
      try {
        return res.json(await answerLearningCoachQuestion(
          studentId,
          message,
          req.body?.history,
        ));
      } catch (error) {
        req.log.error({ err: error }, 'Unable to answer student learning-coach question');
        return res.status(503).json({
          error: 'تعذر تحميل سياق الشرح الآن. يمكنك متابعة الدرس والاختبار.',
          code: 'LEARNING_COACH_CHAT_UNAVAILABLE',
        });
      }
    },
  );

  app.get(
    '/api/student/daily-adaptive-test',
    requireAuth,
    requireRole('student'),
    async (req: Request, res: Response) => {
      const studentId = studentOnly(req, res);
      if (!studentId) return;
      const dayKey = getRiyadhDayKey();
      try {
        let test = await StudentDailyAdaptiveTest.findOne({ studentId, dayKey });
        if (!test) {
          const selected = await selectAdaptiveQuestions(studentId, 10);
          if (!selected.questions.length) {
            return res.status(503).json({
              error: 'لا توجد أسئلة معتمدة كافية لإنشاء اختبار اليوم.',
              code: 'ADAPTIVE_QUESTION_POOL_EMPTY',
            });
          }
          try {
            test = await StudentDailyAdaptiveTest.create({
              studentId,
              dayKey,
              category: selected.category,
              focusSubcategory: selected.focusSubcategory,
              questionIds: selected.questions.map((question) => String(question._id)),
            });
          } catch (error: any) {
            if (error?.code !== 11000) throw error;
            test = await StudentDailyAdaptiveTest.findOne({ studentId, dayKey });
          }
        }
        if (!test) {
          return res.status(503).json({
            error: 'تعذر حفظ اختبار اليوم. حاول مرة أخرى.',
            code: 'ADAPTIVE_TEST_CREATION_FAILED',
          });
        }
        return res.json(await getDailyAdaptiveTestView(test, studentId));
      } catch (error) {
        req.log.error({ err: error }, 'Unable to load daily adaptive test');
        return res.status(503).json({
          error: 'تعذر تحميل اختبار اليوم. حاول مرة أخرى.',
          code: 'ADAPTIVE_TEST_UNAVAILABLE',
        });
      }
    },
  );

  app.post(
    '/api/student/daily-adaptive-test',
    requireAuth,
    requireRole('student'),
    async (req: Request, res: Response) => {
      const studentId = studentOnly(req, res);
      if (!studentId) return;
      const dayKey = getRiyadhDayKey();
      try {
        const test = await StudentDailyAdaptiveTest.findOne({ studentId, dayKey });
        if (!test) {
          return res.status(404).json({
            error: 'ابدأ اختبار اليوم أولًا.',
            code: 'ADAPTIVE_TEST_NOT_FOUND',
          });
        }
        if (test.state === 'completed') {
          return res.json(await getDailyAdaptiveTestView(test, studentId));
        }
        const submitted = Array.isArray(req.body?.answers) ? req.body.answers : [];
        const submittedById = new Map<string, number>();
        for (const answer of submitted) {
          if (
            !answer ||
            typeof answer.questionId !== 'string' ||
            !Number.isInteger(answer.selectedIndex) ||
            submittedById.has(answer.questionId)
          ) {
            return res.status(400).json({
              error: 'الإجابات المرسلة غير صالحة.',
              code: 'INVALID_ADAPTIVE_ANSWERS',
            });
          }
          submittedById.set(answer.questionId, answer.selectedIndex);
        }
        const expectedIds: string[] = (test.questionIds as unknown[]).map(
          (id: unknown) => String(id),
        );
        if (
          submittedById.size !== expectedIds.length ||
          expectedIds.some((id) => !submittedById.has(id))
        ) {
          return res.status(400).json({
            error: 'أجب عن جميع أسئلة الاختبار قبل الإرسال.',
            code: 'INCOMPLETE_ADAPTIVE_TEST',
          });
        }

        const { Question } = await import('../mongodb/models');
        const objectIds = expectedIds.map((id) => new mongoose.Types.ObjectId(id));
        const questionDocuments = await Question.find({ _id: { $in: objectIds } })
          .select(
            '_id questionId category subcategory text options correctOptionIndex explanation studentTip difficulty answerStatus',
          )
          .lean() as any[];
        const questionsById = new Map(
          questionDocuments.map((question) => [String(question._id), question]),
        );
        if (questionDocuments.length !== expectedIds.length) {
          return res.status(409).json({
            error: 'تغيرت أسئلة الاختبار. أعد تحميل اختبار اليوم.',
            code: 'ADAPTIVE_TEST_QUESTIONS_CHANGED',
          });
        }

        const results: Array<{
          questionId: string;
          selectedIndex: number;
          correctIndex: number;
          isCorrect: boolean;
          explanation: string;
          tailoredFeedback?: string;
        }> = [];
        for (const questionId of expectedIds) {
          const question = questionsById.get(questionId);
          if (
            !question ||
            question.answerStatus !== 'approved' ||
            !Array.isArray(question.options)
          ) {
            return res.status(409).json({
              error: 'يوجد سؤال لم يعد متاحًا في بنك الأسئلة.',
              code: 'ADAPTIVE_TEST_QUESTION_UNAVAILABLE',
            });
          }
          const selectedIndex = submittedById.get(questionId)!;
          if (selectedIndex < 0 || selectedIndex >= question.options.length) {
            return res.status(400).json({
              error: 'أحد الاختيارات خارج خيارات السؤال.',
              code: 'INVALID_ADAPTIVE_ANSWER',
            });
          }
          await recordVerifiedLearningAttempt(studentId, {
            questionId,
            sourceType: 'mongo_question',
            sourceKey: `daily-adaptive:${test._id}`,
            programId: 'program.qudrat',
            subjectId: question.category === 'quantitative'
              ? 'subject.qudrat.quantitative'
              : 'subject.qudrat.verbal',
            selectedAnswer: selectedIndex,
            idempotencyKey: `daily-adaptive:${test._id}:${questionId}`,
            responseTime: Math.max(0, Math.min(7200, Number(submitted.find((answer: any) => answer.questionId === questionId)?.responseTime) || 0)),
            metadata: {
              adaptiveTestId: String(test._id),
              category: question.category,
              subcategory: question.subcategory,
              difficulty: question.difficulty,
            },
          }, {
            correctOptionIndex: Number(question.correctOptionIndex),
            optionsCount: question.options.length,
          });
          results.push({
            questionId,
            selectedIndex,
            correctIndex: Number(question.correctOptionIndex),
            isCorrect: selectedIndex === Number(question.correctOptionIndex),
            explanation: String(question.explanation || question.studentTip || ''),
          });
        }

        const { speedAdvice } = await import('../services/examReportMath');
        const feedbackById = new Map(results.filter((result) => !result.isCorrect).map((result) => {
          const question = questionsById.get(result.questionId)!;
          return [result.questionId, `${result.explanation} ${speedAdvice(question.category, question.subcategory || '')}`];
        }));
        const reviewedResults = results.map((result) => ({
          ...result,
          tailoredFeedback: feedbackById.get(result.questionId) || '',
        }));
        const score = reviewedResults.filter((result) => result.isCorrect).length;
        await StudentDailyAdaptiveTest.updateOne(
          { _id: test._id, studentId, state: 'ready' },
          {
            $set: {
              state: 'completed',
              answers: reviewedResults,
              score,
              completedAt: new Date(),
            },
          },
        );
        const completedTest = await StudentDailyAdaptiveTest.findById(test._id);
        if (!completedTest) {
          return res.status(503).json({
            error: 'تم حفظ الإجابات لكن تعذر تحميل النتيجة.',
            code: 'ADAPTIVE_TEST_RESULT_UNAVAILABLE',
          });
        }
        return res.json(await getDailyAdaptiveTestView(completedTest, studentId));
      } catch (error) {
        req.log.error({ err: error }, 'Unable to submit daily adaptive test');
        return res.status(503).json({
          error: 'تعذر حفظ الاختبار الآن. إجاباتك لم تُعرض كأنها صُححت؛ أعد المحاولة.',
          code: 'ADAPTIVE_TEST_SUBMIT_FAILED',
        });
      }
    },
  );

  const publicLearningAttempt = (attempt: any) => ({
    id: String(attempt?._id),
    studentId: attempt?.studentId,
    questionId: attempt?.questionId,
    sourceType: attempt?.sourceType,
    sourceKey: attempt?.sourceKey,
    programId: attempt?.programId,
    subjectId: attempt?.subjectId,
    sessionId: attempt?.sessionId ? String(attempt.sessionId) : undefined,
    selectedAnswer: attempt?.selectedAnswer,
    isAnswered: attempt?.isAnswered,
    isCorrect: attempt?.isCorrect,
    responseTime: attempt?.responseTime,
    attemptNumber: attempt?.attemptNumber,
    createdAt: attempt?.createdAt,
  });

  // Phase 04 data foundation. These APIs collect observed activity only; they
  // do not calculate mastery, diagnose gaps, or generate recommendations.
  app.get('/api/learning-profile', requireAuth, async (req: Request, res: Response) => {
    const studentId = studentOnly(req, res);
    if (!studentId) return;
    try {
      const { StudentLearningProfile } = await import('../mongodb/models');
      const profile = await StudentLearningProfile.findOne({ userId: studentId }).lean() as any;
      return res.json({
        studentId,
        profileVersion: profile?.profileVersion || 'phase-04-v1',
        dataConfidence: profile?.dataConfidence || 'LOW',
        overall: profile?.overall || null,
        programs: profile?.programs || {},
        subjects: profile?.subjects || {},
        lastActivityAt: profile?.lastActivityAt || null,
        createdAt: profile?.createdAt || null,
        updatedAt: profile?.updatedAt || null,
      });
    } catch (error) {
      console.error('Learning profile retrieval error:', error);
      return res.status(500).json({ error: 'فشل في جلب ملف التعلم' });
    }
  });

  app.get('/api/learning-profile/subjects', requireAuth, async (req: Request, res: Response) => {
    const studentId = studentOnly(req, res);
    if (!studentId) return;
    try {
      const { StudentLearningProfile } = await import('../mongodb/models');
      const profile = await StudentLearningProfile.findOne({ userId: studentId }).lean() as any;
      const subjects = profile?.subjects || {};
      const requestedProgram = req.query.programId ? String(req.query.programId) : undefined;
      const filtered = requestedProgram
        ? Object.fromEntries(Object.entries(subjects).filter(([key]) => key.startsWith(`${requestedProgram.replace(/^program\./, '').replace(/[^a-zA-Z0-9_-]/g, '_')}_`)))
        : subjects;
      return res.json({ subjects: filtered, dataConfidence: profile?.dataConfidence || 'LOW' });
    } catch (error) {
      console.error('Learning subject performance error:', error);
      return res.status(500).json({ error: 'فشل في جلب أداء المواد' });
    }
  });

  app.get('/api/learning-profile/attempts', requireAuth, async (req: Request, res: Response) => {
    const studentId = studentOnly(req, res);
    if (!studentId) return;
    try {
      const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
      const query: Record<string, unknown> = { studentId };
      if (req.query.programId) query.programId = String(req.query.programId);
      if (req.query.sessionId && mongoose.Types.ObjectId.isValid(String(req.query.sessionId))) {
        query.sessionId = String(req.query.sessionId);
      }
      const attempts = await LearningAttempt.find(query)
        .select('-correctAnswer -metadata')
        .sort({ createdAt: -1 })
        .limit(limit)
        .lean();
      return res.json({ attempts: attempts.map(publicLearningAttempt) });
    } catch (error) {
      console.error('Learning attempts retrieval error:', error);
      return res.status(500).json({ error: 'فشل في جلب المحاولات الأخيرة' });
    }
  });

  app.get('/api/learning-profile/sessions', requireAuth, async (req: Request, res: Response) => {
    const studentId = studentOnly(req, res);
    if (!studentId) return;
    try {
      const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
      const sessions = await LearningSession.find({ studentId })
        .sort({ startedAt: -1 })
        .limit(limit)
        .lean();
      return res.json({ sessions });
    } catch (error) {
      console.error('Learning sessions retrieval error:', error);
      return res.status(500).json({ error: 'فشل في جلب الجلسات الأخيرة' });
    }
  });

  app.get('/api/learning-profile/activity', requireAuth, async (req: Request, res: Response) => {
    const studentId = studentOnly(req, res);
    if (!studentId) return;
    if (!mongoose.Types.ObjectId.isValid(studentId)) return res.json({ events: [] });
    try {
      const { ActivityLog } = await import('../mongodb/models');
      const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 30));
      const events = await ActivityLog.find({
        userId: studentId,
        action: { $regex: /^learning\./ },
      }).sort({ createdAt: -1 }).limit(limit).lean();
      return res.json({ events });
    } catch (error) {
      console.error('Learning activity retrieval error:', error);
      return res.status(500).json({ error: 'فشل في جلب سجل النشاط التعليمي' });
    }
  });

  app.post('/api/learning/sessions', requireAuth, async (req: Request, res: Response) => {
    const studentId = studentOnly(req, res);
    if (!studentId) return;
    try {
      const result = await createLearningSession(studentId, {
        programId: String(req.body?.programId || ''),
        subjectId: req.body?.subjectId ? String(req.body.subjectId) : undefined,
        idempotencyKey: req.body?.idempotencyKey ? String(req.body.idempotencyKey) : undefined,
      });
      return res.status(result.duplicate ? 200 : 201).json(result);
    } catch (error: any) {
      const message = error instanceof Error ? error.message : 'تعذر إنشاء جلسة التعلم';
      return res.status(message.includes('معتمد') || message.includes('صالح') ? 400 : 500).json({ error: message });
    }
  });

  app.post('/api/learning/sessions/:id/complete', requireAuth, async (req: Request, res: Response) => {
    const studentId = studentOnly(req, res);
    if (!studentId) return;
    try {
      const status = req.body?.status === 'abandoned' ? 'abandoned' : 'completed';
      const session = await completeLearningSession(studentId, String(req.params.id), status);
      if (!session) return res.status(404).json({ error: 'جلسة التعلم غير موجودة أو مكتملة مسبقًا' });
      return res.json({ session });
    } catch (error: any) {
      const message = error instanceof Error ? error.message : 'تعذر إنهاء جلسة التعلم';
      return res.status(400).json({ error: message });
    }
  });

  app.post('/api/learning/attempts', requireAuth, async (req: Request, res: Response) => {
    const studentId = studentOnly(req, res);
    if (!studentId) return;
    try {
      const sourceType = String(req.body?.sourceType || 'mongo_question') as any;
      const questionId = String(req.body?.questionId || '');
      const selectedAnswer = req.body?.selectedAnswer ?? req.body?.selectedOptionIndex ?? null;
      const result = await recordVerifiedLearningAttempt(studentId, {
        questionId,
        sourceType,
        sourceKey: req.body?.sourceKey ? String(req.body.sourceKey) : undefined,
        programId: String(req.body?.programId || ''),
        subjectId: req.body?.subjectId ? String(req.body.subjectId) : undefined,
        selectedAnswer,
        responseTime: req.body?.responseTime,
        sessionId: req.body?.sessionId ? String(req.body.sessionId) : undefined,
        idempotencyKey: req.body?.idempotencyKey ? String(req.body.idempotencyKey) : undefined,
        metadata: req.body?.metadata,
      });
      return res.status(result.duplicate ? 200 : 201).json({
        duplicate: result.duplicate,
        attempt: result.attempt ? publicLearningAttempt(result.attempt) : null,
      });
    } catch (error: any) {
      if (error instanceof LearningAttemptError) {
        const status =
          error.code === 'UNKNOWN_QUESTION' ? 404 :
          error.code === 'IDEMPOTENCY_CONFLICT' ? 409 :
          400;
        return res.status(status).json({ error: error.message, code: error.code });
      }
      if (error?.code === 11000) return res.status(409).json({ error: 'المحاولة مكررة' });
      const message = error instanceof Error ? error.message : 'تعذر تسجيل المحاولة';
      return res.status(500).json({ error: message });
    }
  });

  app.post('/api/learning/error-evidence', requireAuth, async (req: Request, res: Response) => {
    const studentId = studentOnly(req, res);
    if (!studentId) return;
    try {
      const result = await recordSelfReportedLearningErrorEvidence(studentId, {
        attemptId: String(req.body?.attemptId || ''),
        selfReport: req.body?.selfReport,
        idempotencyKey: req.body?.idempotencyKey
          ? String(req.body.idempotencyKey)
          : undefined,
      });
      const attemptId = String(req.body?.attemptId || '');
      const mastery = await recalculateMasteryForAttempt(studentId, attemptId);
      if (!result.duplicate) {
        const attempt = await LearningAttempt.findOne({ _id: attemptId, studentId }).lean();
        if (attempt) {
          await annotateLearningReviewItemFromErrorEvidence(
            studentId,
            attempt as any,
            String(result.evidence?.errorType || 'UNKNOWN'),
            mastery?.masteryLevel,
          );
        }
      }
      return res.status(result.duplicate ? 200 : 201).json({
        duplicate: result.duplicate,
        evidence: publicLearningErrorEvidence(result.evidence),
      });
    } catch (error: any) {
      if (error instanceof LearningErrorEvidenceError) {
        const status = error.code === 'IDEMPOTENCY_CONFLICT' ? 409 : 400;
        return res.status(status).json({ error: error.message, code: error.code });
      }
      if (error?.code === 11000) {
        return res.status(409).json({ error: 'evidence مكررة' });
      }
      console.error('Learning error evidence creation error:', error);
      return res.status(500).json({ error: 'تعذر تسجيل دليل الخطأ' });
    }
  });

  app.get('/api/learning/error-evidence', requireAuth, async (req: Request, res: Response) => {
    const studentId = studentOnly(req, res);
    if (!studentId) return;
    try {
      const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 30));
      const query: Record<string, unknown> = { studentId };
      if (req.query.attemptId) {
        const attemptId = String(req.query.attemptId);
        if (!mongoose.Types.ObjectId.isValid(attemptId)) {
          return res.status(400).json({ error: 'attemptId غير صالح', code: 'INVALID_ATTEMPT' });
        }
        query.attemptId = attemptId;
      }
      const evidence = await LearningErrorEvidence.find(query)
        .sort({ detectedAt: -1 })
        .limit(limit)
        .lean();
      return res.json({
        evidence: evidence.map(publicLearningErrorEvidence),
        total: evidence.length,
      });
    } catch (error) {
      console.error('Learning error evidence retrieval error:', error);
      return res.status(500).json({ error: 'تعذر جلب أدلة الأخطاء' });
    }
  });

  app.get('/api/learning/mastery', requireAuth, async (req: Request, res: Response) => {
    const studentId = studentOnly(req, res);
    if (!studentId) return;
    try {
      const taxonomyNodeId = req.query.taxonomyNodeId
        ? String(req.query.taxonomyNodeId)
        : undefined;
      const mastery = await recalculateStudentMastery(studentId, taxonomyNodeId);
      return res.json({
        mastery: mastery.map(publicStudentMastery),
        approvedNodes: listApprovedMasteryNodes(),
        calculationVersion: 'phase-07-v1',
      });
    } catch (error: any) {
      if (error instanceof MasteryError) {
        return res.status(400).json({ error: error.message, code: error.code });
      }
      console.error('Student mastery retrieval error:', error);
      return res.status(500).json({ error: 'تعذر جلب مستوى الإتقان' });
    }
  });

  app.get('/api/learning/diagnostic', requireAuth, async (req: Request, res: Response) => {
    const studentId = studentOnly(req, res);
    if (!studentId) return;
    const requestedProgram = req.query.programId ?? req.query.program;
    const programId = requestedProgram
      ? normalizeDiagnosticProgram(String(requestedProgram))
      : undefined;
    if (requestedProgram && !programId) {
      return res.status(400).json({
        error: 'البرنامج غير صالح',
        code: 'INVALID_PROGRAM',
      });
    }
    try {
      const decision = await getStudentDiagnosticDecision(studentId, programId);
      return res.json(publicStudentDiagnosticDecision(decision));
    } catch (error: any) {
      if (error instanceof StudentDiagnosticError) {
        return res.status(400).json({ error: error.message, code: error.code });
      }
      console.error('Student diagnostic decision error:', error);
      return res.status(500).json({ error: 'تعذر تحديد الحاجة إلى التقييم التشخيصي' });
    }
  });

  app.get('/api/learning/recommendations', requireAuth, async (req: Request, res: Response) => {
    const studentId = studentOnly(req, res);
    if (!studentId) return;
    const requestedProgram = req.query.programId ?? req.query.program;
    const programId = requestedProgram
      ? normalizeDiagnosticProgram(String(requestedProgram))
      : undefined;
    if (requestedProgram && !programId) {
      return res.status(400).json({
        error: 'البرنامج غير صالح',
        code: 'INVALID_PROGRAM',
      });
    }
    try {
      const result = await getStudentRecommendations(studentId, programId);
      return res.json(publicStudentRecommendations(result));
    } catch (error: any) {
      if (error?.message === 'البرنامج غير صالح') {
        return res.status(400).json({ error: error.message, code: 'INVALID_PROGRAM' });
      }
      console.error('Student recommendations retrieval error:', error);
      return res.status(500).json({ error: 'تعذر تحديد ما يحتاجه الطالب الآن' });
    }
  });

  app.get('/api/learning/reviews/due', requireAuth, async (req: Request, res: Response) => {
    const studentId = studentOnly(req, res);
    if (!studentId) return;
    const requestedProgram = req.query.programId ?? req.query.program;
    const programId = requestedProgram
      ? normalizeDiagnosticProgram(String(requestedProgram))
      : undefined;
    if (requestedProgram && !programId) {
      return res.status(400).json({ error: 'البرنامج غير صالح', code: 'INVALID_PROGRAM' });
    }
    try {
      const reviewItems = await listDueLearningReviewItems(studentId, {
        programId,
        subjectId: req.query.subjectId ? String(req.query.subjectId) : undefined,
        limit: req.query.limit === undefined ? undefined : Number(req.query.limit),
      });
      return res.json({
        reviewItems,
        calculationVersion: 'phase-14-v1',
      });
    } catch (error: any) {
      if (error instanceof SpacedRepetitionError) {
        const status = error.code === 'INVALID_LIMIT' || error.code === 'INVALID_PROGRAM' ? 400 : 400;
        return res.status(status).json({ error: error.message, code: error.code });
      }
      console.error('Learning review retrieval error:', error);
      return res.status(500).json({ error: 'تعذر جلب المراجعات المستحقة' });
    }
  });

  app.get('/api/learning/adaptive/decision', requireAuth, async (req: Request, res: Response) => {
    const studentId = studentOnly(req, res);
    if (!studentId) return;
    try {
      const decision = await getAdaptiveLearningDecision(studentId, {
        programId: req.query.programId || req.query.program
          ? String(req.query.programId ?? req.query.program)
          : undefined,
        subjectId: req.query.subjectId ? String(req.query.subjectId) : undefined,
      });
      return res.json(publicAdaptiveLearningDecision(decision));
    } catch (error: any) {
      if (error instanceof AdaptiveLearningDecisionError) {
        const status = error.code === 'INVALID_STUDENT' ? 401 : 400;
        return res.status(status).json({ error: error.message, code: error.code });
      }
      console.error('Adaptive learning decision error:', error);
      return res.status(500).json({ error: 'تعذر تحديد الخطوة التعليمية التالية' });
    }
  });

  app.get('/api/learning/today', requireAuth, async (req: Request, res: Response) => {
    const studentId = studentOnly(req, res);
    if (!studentId) return;
    const requestedProgram = req.query.programId ?? req.query.program;
    try {
      const result = await getTodayLearningSession(
        studentId,
        requestedProgram ? String(requestedProgram) : undefined,
        req.query.subjectId ? String(req.query.subjectId) : undefined,
      );
      return res.json(publicTodayLearningSession(result));
    } catch (error: any) {
      if (error instanceof DailyLearningSessionError) {
        return res.status(error.code === 'INVALID_STUDENT' ? 401 : 400).json({
          error: error.message,
          code: error.code,
        });
      }
      console.error('Today learning session retrieval error:', error);
      return res.status(500).json({ error: 'تعذر جلب جلسة التعلم الحالية' });
    }
  });

  app.post('/api/learning/today/start', requireAuth, async (req: Request, res: Response) => {
    const studentId = studentOnly(req, res);
    if (!studentId) return;
    try {
      const result = await startTodayLearningSession(
        studentId,
        req.body?.programId ? String(req.body.programId) : undefined,
        req.body?.subjectId ? String(req.body.subjectId) : undefined,
      );
      return res.status(result.duplicate ? 200 : result.started ? 201 : 200)
        .json(publicTodayLearningSession(result));
    } catch (error: any) {
      if (error instanceof DailyLearningSessionError) {
        const status = error.code === 'ACTIVE_SESSION_EXISTS' ? 409 :
          error.code === 'INVALID_STUDENT' ? 401 : 400;
        return res.status(status).json({ error: error.message, code: error.code });
      }
      console.error('Today learning session start error:', error);
      return res.status(500).json({ error: 'تعذر بدء جلسة التعلم الحالية' });
    }
  });

  app.post('/api/learning/today/step', requireAuth, async (req: Request, res: Response) => {
    const studentId = studentOnly(req, res);
    if (!studentId) return;
    try {
      const result = await updateTodayLearningStep(studentId, {
        sessionId: String(req.body?.sessionId || ''),
        stepId: req.body?.stepId ? String(req.body.stepId) : undefined,
        action: ['complete', 'pause', 'resume', 'skip'].includes(String(req.body?.action))
          ? String(req.body.action) as 'complete' | 'pause' | 'resume' | 'skip'
          : 'complete',
        durationSeconds: req.body?.durationSeconds,
        attemptIds: Array.isArray(req.body?.attemptIds)
          ? req.body.attemptIds.map(String)
          : undefined,
      });
      return res.json(publicTodayLearningSession(result));
    } catch (error: any) {
      if (error instanceof DailyLearningSessionError) {
        const status = error.code === 'INVALID_SESSION' ? 404 :
          error.code === 'SESSION_NOT_ACTIVE' ? 409 : 400;
        return res.status(status).json({ error: error.message, code: error.code });
      }
      console.error('Today learning session step error:', error);
      return res.status(500).json({ error: 'تعذر تحديث خطوة جلسة التعلم' });
    }
  });

  app.post('/api/learning/today/complete', requireAuth, async (req: Request, res: Response) => {
    const studentId = studentOnly(req, res);
    if (!studentId) return;
    try {
      const requestedState = req.body?.state === 'abandoned' ? 'abandoned' : 'completed';
      const result = await completeTodayLearningSession(
        studentId,
        req.body?.sessionId ? String(req.body.sessionId) : undefined,
        requestedState,
      );
      if (!result) return res.status(404).json({ error: 'جلسة التعلم غير موجودة' });
      return res.json(publicTodayLearningSession(result));
    } catch (error: any) {
      if (error instanceof DailyLearningSessionError) {
        return res.status(400).json({ error: error.message, code: error.code });
      }
      console.error('Today learning session completion error:', error);
      return res.status(500).json({ error: 'تعذر إنهاء جلسة التعلم' });
    }
  });

  app.post('/api/learning/today/select', requireAuth, async (req: Request, res: Response) => {
    const studentId = studentOnly(req, res);
    if (!studentId) return;
    const sessionId = String(req.body?.sessionId || '');
    const stepId = String(req.body?.stepId || '');
    if (!mongoose.Types.ObjectId.isValid(sessionId)) {
      return res.status(400).json({ error: 'sessionId غير صالح', code: 'INVALID_SESSION' });
    }
    if (!stepId.trim()) {
      return res.status(400).json({ error: 'stepId مطلوب', code: 'INVALID_STEP' });
    }
    try {
      const session = await LearningSession.findOne({ _id: sessionId, studentId });
      if (!session) {
        return res.status(404).json({ error: 'جلسة التعلم غير موجودة', code: 'INVALID_SESSION' });
      }
      const result = await selectAndPersistContentForSessionStep(
        studentId,
        session,
        stepId,
        req.body?.retry === true,
      );
      return res.status(result.selectionStatus === 'SELECTED' ? 200 : 422)
        .json(publicQuestionSelection(result));
    } catch (error: any) {
      if (error instanceof QuestionSelectionError) {
        const status = error.code === 'INVALID_SESSION' ? 404 :
          error.code === 'INVALID_STEP' ? 400 :
            error.code === 'SELECTION_PENDING' ? 409 :
              error.code === 'NO_SUITABLE_CONTENT' ? 422 : 400;
        return res.status(status).json({ error: error.message, code: error.code });
      }
      console.error('Today learning content selection error:', error);
      return res.status(500).json({ error: 'تعذر اختيار محتوى جلسة التعلم' });
    }
  });

  app.post('/api/learning/today/answer', requireAuth, async (req: Request, res: Response) => {
    const studentId = studentOnly(req, res);
    if (!studentId) return;
    const sessionId = String(req.body?.sessionId || '');
    const stepId = String(req.body?.stepId || '');
    const selectedOptionIndex = req.body?.selectedOptionIndex;
    if (!mongoose.Types.ObjectId.isValid(sessionId) || !stepId.trim()) {
      return res.status(400).json({ error: 'بيانات الخطوة غير صالحة', code: 'INVALID_STEP' });
    }
    if (!Number.isInteger(Number(selectedOptionIndex)) || Number(selectedOptionIndex) < 0) {
      return res.status(400).json({ error: 'الإجابة المحددة غير صالحة', code: 'INVALID_ANSWER' });
    }
    try {
      const session = await LearningSession.findOne({ _id: sessionId, studentId });
      const snapshot = session?.planSnapshot as any;
      const step = Array.isArray(snapshot?.steps)
        ? snapshot.steps.find((candidate: any) => candidate.stepId === stepId)
        : undefined;
      const reference = step?.contentReference;
      if (!session || !step || reference?.kind !== 'question' || !reference.questionId) {
        return res.status(404).json({ error: 'السؤال غير متاح لهذه الجلسة', code: 'INVALID_STEP' });
      }
      const recorded = await recordVerifiedLearningAttempt(studentId, {
        questionId: String(reference.questionId),
        sourceType: reference.sourceType,
        sourceKey: reference.sourceKey,
        programId: String(snapshot.programId),
        subjectId: snapshot.subjectId,
        selectedAnswer: Number(selectedOptionIndex),
        responseTime: Math.max(0, Number(req.body?.durationSeconds || 0)),
        sessionId,
        idempotencyKey: `today:${sessionId}:${stepId}`,
        metadata: { flow: 'today-learning' },
      });
      const selected = await selectAndPersistContentForSessionStep(studentId, session, stepId);
      return res.json({
        result: {
          isCorrect: Boolean(recorded.attempt?.isCorrect),
          explanation: selected.question?.explanation,
        },
        attemptId: recorded.attempt?._id ? String(recorded.attempt._id) : undefined,
      });
    } catch (error: any) {
      if (error instanceof LearningAttemptError) {
        const status = error.code === 'UNKNOWN_QUESTION' ? 404 : 400;
        return res.status(status).json({ error: error.message, code: error.code });
      }
      console.error('Today learning answer error:', error);
      return res.status(500).json({ error: 'تعذر تصحيح الإجابة حاليًا' });
    }
  });

  const learningContentErrorResponse = (error: LearningContentError, res: Response) => {
    const status = error.code === 'CONTENT_UNAVAILABLE' ? 404 :
      error.code === 'PRACTICE_UNAVAILABLE' ? 422 :
        error.code === 'STUDENT_REQUIRED' ? 401 : 400;
    return res.status(status).json({ error: error.message, code: error.code });
  };
  const learningContentAnnotationErrorResponse = (error: LearningContentAnnotationError, res: Response) => {
    const status = error.code === 'CONTENT_UNAVAILABLE' || error.code === 'ANNOTATION_NOT_FOUND' ? 404 :
      error.code === 'VERSION_MISMATCH' ? 409 :
        error.code === 'PAYLOAD_TOO_LARGE' ? 413 :
          error.code === 'STUDENT_REQUIRED' ? 401 : 400;
    return res.status(status).json({ error: error.message, code: error.code });
  };

  app.get('/api/learning/computerized/verbal/video-progress', requireAuth, async (req: Request, res: Response) => {
    const studentId = studentOnly(req, res);
    if (!studentId) return;
    try {
      const summary = await getQudratVerbalVideoProgressSummary(studentId);
      return res.json(GetQudratVerbalVideoProgressResponse.parse(summary));
    } catch (error) {
      req.log.error({ err: error }, 'Qudrat verbal video progress retrieval failed');
      return res.status(503).json({ error: 'تعذر تحميل تقدم مشاهدة فيديوهات اللفظي' });
    }
  });

  app.post('/api/learning/computerized/verbal/videos/:videoId/progress', requireAuth, async (req: Request, res: Response) => {
    const studentId = studentOnly(req, res);
    if (!studentId) return;

    const params = RecordQudratVerbalVideoProgressParams.safeParse(req.params);
    if (!params.success) {
      return res.status(400).json({ error: 'معرف الفيديو غير صالح' });
    }
    const body = RecordQudratVerbalVideoProgressBody.safeParse(req.body);
    if (!body.success) {
      return res.status(400).json({ error: 'بيانات تقدم الفيديو غير صالحة' });
    }

    try {
      const progress = await recordQudratVerbalVideoProgress(
        studentId,
        params.data.videoId,
        body.data,
      );
      return res.json(RecordQudratVerbalVideoProgressResponse.parse(progress));
    } catch (error) {
      if (error instanceof VerbalVideoProgressError) {
        const status = error.code === 'VIDEO_NOT_FOUND' ? 404 :
          error.code === 'STUDENT_REQUIRED' ? 401 : 400;
        return res.status(status).json({ error: error.message, code: error.code });
      }
      req.log.error({ err: error, videoId: params.data.videoId }, 'Qudrat verbal video progress update failed');
      return res.status(503).json({ error: 'تعذر حفظ تقدم مشاهدة الفيديو' });
    }
  });

  app.get('/api/learning/content-progress-summary', requireAuth, async (req: Request, res: Response) => {
    const studentId = studentOnly(req, res);
    if (!studentId) return;
    const program = String(req.query.program || '');
    const subjectId = typeof req.query.subjectId === 'string' ? req.query.subjectId.trim() : '';
    if (!supportedPrograms.has(program)) {
      return res.status(400).json({ error: 'البرنامج غير صالح' });
    }
    if (subjectId && !subjectId.startsWith(`subject.${program}.`)) {
      return res.status(400).json({ error: 'القسم غير صالح' });
    }
    try {
      return res.json(await getLearningContentProgressSummary(
        studentId,
        program as 'qudrat' | 'tahsili',
        subjectId || undefined,
      ));
    } catch (error: any) {
      if (error instanceof LearningContentError) return learningContentErrorResponse(error, res);
      req.log.error({ err: error }, 'Learning content progress summary error');
      return res.status(500).json({ error: 'تعذر تحميل إنجاز الدروس' });
    }
  });

  app.get('/api/learning/content/:contentId', requireAuth, async (req: Request, res: Response) => {
    const studentId = studentOnly(req, res);
    if (!studentId) return;
    try {
      return res.json(await getLearningContent(studentId, String(req.params.contentId || '')));
    } catch (error: any) {
      if (error instanceof LearningContentError) return learningContentErrorResponse(error, res);
      console.error('Learning content retrieval error:', error);
      return res.status(500).json({ error: 'تعذر تحميل المحتوى التعليمي' });
    }
  });

  app.get('/api/learning/content/:contentId/progress', requireAuth, async (req: Request, res: Response) => {
    const studentId = studentOnly(req, res);
    if (!studentId) return;
    try {
      return res.json(publicLearningContentProgress(
        await getLearningContentProgress(studentId, String(req.params.contentId || '')),
      ));
    } catch (error: any) {
      if (error instanceof LearningContentError) return learningContentErrorResponse(error, res);
      console.error('Learning content progress retrieval error:', error);
      return res.status(500).json({ error: 'تعذر تحميل تقدم المحتوى' });
    }
  });

  app.post('/api/learning/content/:contentId/progress', requireAuth, async (req: Request, res: Response) => {
    const studentId = studentOnly(req, res);
    if (!studentId) return;
    try {
      return res.json(publicLearningContentProgress(await updateLearningContentProgress(
        studentId,
        String(req.params.contentId || ''),
        {
          currentSectionId: req.body?.currentSectionId ? String(req.body.currentSectionId) : undefined,
          progress: req.body?.progress,
          state: req.body?.state,
        },
      )));
    } catch (error: any) {
      if (error instanceof LearningContentError) return learningContentErrorResponse(error, res);
      console.error('Learning content progress update error:', error);
      return res.status(500).json({ error: 'تعذر حفظ تقدم المحتوى' });
    }
  });

  app.post('/api/learning/content/:contentId/complete', requireAuth, async (req: Request, res: Response) => {
    const studentId = studentOnly(req, res);
    if (!studentId) return;
    try {
      return res.json(publicLearningContentProgress(await completeLearningContent(
        studentId,
        String(req.params.contentId || ''),
      )));
    } catch (error: any) {
      if (error instanceof LearningContentError) return learningContentErrorResponse(error, res);
      console.error('Learning content completion error:', error);
      return res.status(500).json({ error: 'تعذر تسجيل إتمام المحتوى' });
    }
  });

  app.get('/api/learning/content/:contentId/annotations', requireAuth, async (req: Request, res: Response) => {
    const studentId = studentOnly(req, res);
    if (!studentId) return;
    try {
      return res.json(await listLearningContentAnnotations(studentId, String(req.params.contentId || '')));
    } catch (error: any) {
      if (error instanceof LearningContentAnnotationError) return learningContentAnnotationErrorResponse(error, res);
      console.error('Learning content annotation list error:', error);
      return res.status(500).json({ error: 'تعذر تحميل annotations المحتوى' });
    }
  });

  app.post('/api/learning/content/:contentId/annotations', requireAuth, async (req: Request, res: Response) => {
    const studentId = studentOnly(req, res);
    if (!studentId) return;
    try {
      return res.status(201).json(await createLearningContentAnnotation(
        studentId,
        String(req.params.contentId || ''),
        {
          contentVersion: Number(req.body?.contentVersion),
          sectionId: req.body?.sectionId ? String(req.body.sectionId) : undefined,
          type: req.body?.type,
          data: req.body?.data,
        },
      ));
    } catch (error: any) {
      if (error instanceof LearningContentAnnotationError) return learningContentAnnotationErrorResponse(error, res);
      console.error('Learning content annotation create error:', error);
      return res.status(500).json({ error: 'تعذر حفظ annotation المحتوى' });
    }
  });

  app.patch('/api/learning/content/:contentId/annotations/:annotationId', requireAuth, async (req: Request, res: Response) => {
    const studentId = studentOnly(req, res);
    if (!studentId) return;
    try {
      return res.json(await updateLearningContentAnnotation(
        studentId,
        String(req.params.contentId || ''),
        String(req.params.annotationId || ''),
        {
          contentVersion: Number(req.body?.contentVersion),
          sectionId: req.body?.sectionId === undefined ? undefined : String(req.body.sectionId || ''),
          data: req.body?.data,
        },
      ));
    } catch (error: any) {
      if (error instanceof LearningContentAnnotationError) return learningContentAnnotationErrorResponse(error, res);
      console.error('Learning content annotation update error:', error);
      return res.status(500).json({ error: 'تعذر تحديث annotation المحتوى' });
    }
  });

  app.delete('/api/learning/content/:contentId/annotations/:annotationId', requireAuth, async (req: Request, res: Response) => {
    const studentId = studentOnly(req, res);
    if (!studentId) return;
    try {
      await deleteLearningContentAnnotation(
        studentId,
        String(req.params.contentId || ''),
        String(req.params.annotationId || ''),
      );
      return res.status(204).send();
    } catch (error: any) {
      if (error instanceof LearningContentAnnotationError) return learningContentAnnotationErrorResponse(error, res);
      console.error('Learning content annotation delete error:', error);
      return res.status(500).json({ error: 'تعذر حذف annotation المحتوى' });
    }
  });

  app.get('/api/learning/content/:contentId/practice', requireAuth, async (req: Request, res: Response) => {
    const studentId = studentOnly(req, res);
    if (!studentId) return;
    try {
      return res.json(await getFoundationPractice(studentId, String(req.params.contentId || '')));
    } catch (error: any) {
      if (error instanceof LearningContentError) return learningContentErrorResponse(error, res);
      console.error('Learning content practice retrieval error:', error);
      return res.status(500).json({ error: 'تعذر تحميل تدريب المحتوى' });
    }
  });

  app.post('/api/learning/content/:contentId/practice/answer', requireAuth, async (req: Request, res: Response) => {
    const studentId = studentOnly(req, res);
    if (!studentId) return;
    try {
      return res.json(await submitFoundationPractice(
        studentId,
        String(req.params.contentId || ''),
        {
          questionId: String(req.body?.questionId || ''),
          selectedOptionIndex: Number(req.body?.selectedOptionIndex),
          idempotencyKey: req.body?.idempotencyKey ? String(req.body.idempotencyKey) : undefined,
        },
      ));
    } catch (error: any) {
      if (error instanceof LearningContentError) return learningContentErrorResponse(error, res);
      console.error('Learning content practice answer error:', error);
      return res.status(500).json({ error: 'تعذر حفظ إجابة التدريب' });
    }
  });

  const handleFoundationLearningPath = async (
    req: Request,
    res: Response,
    subjectId: 'subject.qudrat.verbal' | 'subject.qudrat.quantitative',
  ): Promise<void> => {
    const studentId = studentOnly(req, res);
    if (!studentId) return;
    try {
      const path = await getFoundationLearningPath(studentId, subjectId);
      res.json(path);
    } catch (error) {
      console.error('Foundation personalization failed:', error);
      res.status(503).json({ error: 'تعذر تحميل مسار التأسيس المخصص حاليًا.' });
    }
  };

  app.get('/api/learning/foundation-path/verbal', requireAuth, async (req: Request, res: Response): Promise<void> => {
    await handleFoundationLearningPath(req, res, 'subject.qudrat.verbal');
  });

  app.get('/api/learning/foundation-path/quantitative', requireAuth, async (req: Request, res: Response): Promise<void> => {
    await handleFoundationLearningPath(req, res, 'subject.qudrat.quantitative');
  });

  app.get('/api/learning/foundation-book/quantitative', requireAuth, async (req: Request, res: Response): Promise<void> => {
    const userId = studentOnly(req, res);
    if (!userId) return;
    try {
      const result = await getQudratQuantitativeBook(userId);
      res.json(result);
    } catch (error) {
      req.log.error({ err: error }, 'Failed to load Qudrat quantitative book');
      res.status(503).json({ error: 'تعذر تحميل تقدم الكتاب الكمي' });
    }
  });

  app.get('/api/learning/foundation-book/quantitative/lessons/:lessonId', requireAuth, async (req: Request, res: Response): Promise<void> => {
    const userId = studentOnly(req, res);
    if (!userId) return;
    const params = GetQudratQuantitativeBookLessonParams.safeParse(req.params);
    if (!params.success) {
      res.status(400).json({ error: 'معرف الوحدة غير صالح' });
      return;
    }
    try {
      const result = await getQudratQuantitativeBookLesson(userId, params.data.lessonId);
      res.json(result);
    } catch (error) {
      if (error instanceof QuantitativeBookServiceError) {
        res.status(error.statusCode).json({ error: error.message });
        return;
      }
      req.log.error({ err: error, lessonId: params.data.lessonId }, 'Failed to load Qudrat quantitative lesson');
      res.status(503).json({ error: 'تعذر تحميل الوحدة' });
    }
  });

  app.post('/api/learning/foundation-book/quantitative/lessons/:lessonId/submit', requireAuth, async (req: Request, res: Response): Promise<void> => {
    const userId = studentOnly(req, res);
    if (!userId) return;
    const params = SubmitQudratQuantitativeBookLessonParams.safeParse(req.params);
    if (!params.success) {
      res.status(400).json({ error: 'معرف الوحدة غير صالح' });
      return;
    }
    const body = SubmitQudratQuantitativeBookLessonBody.safeParse(req.body);
    if (!body.success) {
      res.status(400).json({ error: 'بيانات الاختبار غير صالحة' });
      return;
    }
    try {
      const result = await submitQudratQuantitativeBookLesson(userId, params.data.lessonId, body.data);
      res.json(result);
    } catch (error) {
      if (error instanceof QuantitativeBookServiceError) {
        res.status(error.statusCode).json({ error: error.message });
        return;
      }
      req.log.error({ err: error, lessonId: params.data.lessonId }, 'Failed to submit Qudrat quantitative quiz');
      res.status(503).json({ error: 'تعذر حفظ نتيجة الاختبار' });
    }
  });

  app.get('/api/learning/foundation-book/verbal', requireAuth, async (req: Request, res: Response): Promise<void> => {
    const userId = studentOnly(req, res);
    if (!userId) return;
    try {
      const result = await getQudratVerbalBook(userId);
      res.json(result);
    } catch (error) {
      req.log.error({ err: error }, 'Failed to load Qudrat verbal book');
      res.status(503).json({ error: 'تعذر تحميل تقدم الكتاب اللفظي' });
    }
  });

  app.get('/api/learning/foundation-book/verbal/files/:fileId', requireAuth, async (req: Request, res: Response): Promise<void> => {
    const userId = studentOnly(req, res);
    if (!userId) return;
    const params = DownloadQudratVerbalBookFileParams.safeParse(req.params);
    if (!params.success) {
      res.status(400).json({ error: 'معرف الملف غير صالح' });
      return;
    }

    const file = getQudratVerbalBookFile(params.data.fileId);
    if (!file) {
      res.status(404).json({ error: 'الملف غير موجود' });
      return;
    }

    try {
      const upstream = await fetchQudratVerbalBookFile(params.data.fileId, {
        method: req.method === 'HEAD' ? 'HEAD' : 'GET',
        range: req.get('range') || undefined,
      });

      if (upstream.status !== 200 && upstream.status !== 206 && upstream.status !== 416) {
        await upstream.body?.cancel();
        if (upstream.status === 404) {
          res.status(404).json({ error: 'الملف غير موجود في التخزين' });
          return;
        }
        req.log.error(
          { fileId: file.id, upstreamStatus: upstream.status },
          'Failed to retrieve Qudrat verbal study PDF from R2',
        );
        res.status(503).json({ error: 'تعذر تحميل الملف حاليًا' });
        return;
      }

      res.status(upstream.status);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        `inline; filename="${file.id}.pdf"; filename*=UTF-8''${encodeURIComponent(file.downloadName)}`,
      );
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Cache-Control', 'private, max-age=3600');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      for (const headerName of ['content-length', 'content-range', 'etag']) {
        const value = upstream.headers.get(headerName);
        if (value) res.setHeader(headerName, value);
      }

      if (req.method === 'HEAD' || !upstream.body) {
        await upstream.body?.cancel();
        res.end();
        return;
      }

      Readable.fromWeb(upstream.body as any).pipe(res);
    } catch (error) {
      if (error instanceof VerbalBookFileStorageError) {
        res.status(error.statusCode).json({ error: error.message });
        return;
      }
      req.log.error({ err: error, fileId: file.id }, 'Failed to stream Qudrat verbal study PDF');
      res.status(503).json({ error: 'تعذر تحميل الملف حاليًا' });
    }
  });

  app.get('/api/learning/computerized/verbal/analogy-videos/:videoId', requireAuth, async (req: Request, res: Response): Promise<void> => {
    const userId = studentOnly(req, res);
    if (!userId) return;

    const videoId = typeof req.params.videoId === 'string' ? req.params.videoId : '';
    const video = getQudratVerbalAnalogyVideo(videoId);
    if (!video) {
      res.status(404).json({ error: 'الفيديو غير موجود' });
      return;
    }

    try {
      const upstream = await fetchQudratVerbalAnalogyVideo(video.id, {
        method: req.method === 'HEAD' ? 'HEAD' : 'GET',
        range: req.get('range') || undefined,
      });

      if (upstream.status !== 200 && upstream.status !== 206 && upstream.status !== 416) {
        await upstream.body?.cancel();
        if (upstream.status === 404) {
          res.status(404).json({ error: 'الفيديو غير موجود في التخزين' });
          return;
        }
        req.log.error(
          { videoId: video.id, upstreamStatus: upstream.status },
          'Failed to retrieve computerized verbal analogy video from R2',
        );
        res.status(503).json({ error: 'تعذر تحميل الفيديو حاليًا' });
        return;
      }

      res.status(upstream.status);
      res.setHeader('Content-Type', 'video/mp4');
      res.setHeader(
        'Content-Disposition',
        `inline; filename="verbal-analogy-${video.lesson}.mp4"; filename*=UTF-8''${encodeURIComponent(video.downloadName)}`,
      );
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Cache-Control', 'private, max-age=3600');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      for (const headerName of ['content-length', 'content-range', 'etag']) {
        const value = upstream.headers.get(headerName);
        if (value) res.setHeader(headerName, value);
      }

      if (req.method === 'HEAD' || !upstream.body) {
        await upstream.body?.cancel();
        res.end();
        return;
      }

      Readable.fromWeb(upstream.body as any).pipe(res);
    } catch (error) {
      if (error instanceof VerbalBookFileStorageError) {
        res.status(error.statusCode).json({ error: error.message });
        return;
      }
      req.log.error({ err: error, videoId: video.id }, 'Failed to stream computerized verbal analogy video');
      res.status(503).json({ error: 'تعذر تحميل الفيديو حاليًا' });
    }
  });

  app.get('/api/learning/computerized/verbal/sentence-completion-videos/:videoId', requireAuth, async (req: Request, res: Response): Promise<void> => {
    const userId = studentOnly(req, res);
    if (!userId) return;

    const videoId = typeof req.params.videoId === 'string' ? req.params.videoId : '';
    const video = getQudratVerbalSentenceCompletionVideo(videoId);
    if (!video) {
      res.status(404).json({ error: 'الفيديو غير موجود' });
      return;
    }

    try {
      const upstream = await fetchQudratVerbalSentenceCompletionVideo(video.id, {
        method: req.method === 'HEAD' ? 'HEAD' : 'GET',
        range: req.get('range') || undefined,
      });

      if (upstream.status !== 200 && upstream.status !== 206 && upstream.status !== 416) {
        await upstream.body?.cancel();
        if (upstream.status === 404) {
          res.status(404).json({ error: 'الفيديو غير موجود في التخزين' });
          return;
        }
        req.log.error(
          { videoId: video.id, upstreamStatus: upstream.status },
          'Failed to retrieve computerized verbal sentence-completion video from R2',
        );
        res.status(503).json({ error: 'تعذر تحميل الفيديو حاليًا' });
        return;
      }

      res.status(upstream.status);
      res.setHeader('Content-Type', 'video/mp4');
      res.setHeader(
        'Content-Disposition',
        `inline; filename="verbal-sentence-completion-${video.lesson}.mp4"; filename*=UTF-8''${encodeURIComponent(video.downloadName)}`,
      );
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Cache-Control', 'private, max-age=3600');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      for (const headerName of ['content-length', 'content-range', 'etag']) {
        const value = upstream.headers.get(headerName);
        if (value) res.setHeader(headerName, value);
      }

      if (req.method === 'HEAD' || !upstream.body) {
        await upstream.body?.cancel();
        res.end();
        return;
      }

      Readable.fromWeb(upstream.body as any).pipe(res);
    } catch (error) {
      if (error instanceof VerbalBookFileStorageError) {
        res.status(error.statusCode).json({ error: error.message });
        return;
      }
      req.log.error({ err: error, videoId: video.id }, 'Failed to stream computerized verbal sentence-completion video');
      res.status(503).json({ error: 'تعذر تحميل الفيديو حاليًا' });
    }
  });

  app.get('/api/learning/computerized/verbal/contextual-error-videos/:videoId', requireAuth, async (req: Request, res: Response): Promise<void> => {
    const userId = studentOnly(req, res);
    if (!userId) return;

    const videoId = typeof req.params.videoId === 'string' ? req.params.videoId : '';
    const video = getQudratVerbalContextualErrorVideo(videoId);
    if (!video) {
      res.status(404).json({ error: 'الفيديو غير موجود' });
      return;
    }

    try {
      const upstream = await fetchQudratVerbalContextualErrorVideo(video.id, {
        method: req.method === 'HEAD' ? 'HEAD' : 'GET',
        range: req.get('range') || undefined,
      });

      if (upstream.status !== 200 && upstream.status !== 206 && upstream.status !== 416) {
        await upstream.body?.cancel();
        if (upstream.status === 404) {
          res.status(404).json({ error: 'الفيديو غير موجود في التخزين' });
          return;
        }
        req.log.error(
          { videoId: video.id, upstreamStatus: upstream.status },
          'Failed to retrieve computerized verbal contextual-error video from R2',
        );
        res.status(503).json({ error: 'تعذر تحميل الفيديو حاليًا' });
        return;
      }

      res.status(upstream.status);
      res.setHeader('Content-Type', 'video/mp4');
      res.setHeader(
        'Content-Disposition',
        `inline; filename="verbal-contextual-error-${video.lesson}.mp4"; filename*=UTF-8''${encodeURIComponent(video.downloadName)}`,
      );
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Cache-Control', 'private, max-age=3600');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      for (const headerName of ['content-length', 'content-range', 'etag']) {
        const value = upstream.headers.get(headerName);
        if (value) res.setHeader(headerName, value);
      }

      if (req.method === 'HEAD' || !upstream.body) {
        await upstream.body?.cancel();
        res.end();
        return;
      }

      Readable.fromWeb(upstream.body as any).pipe(res);
    } catch (error) {
      if (error instanceof VerbalBookFileStorageError) {
        res.status(error.statusCode).json({ error: error.message });
        return;
      }
      req.log.error({ err: error, videoId: video.id }, 'Failed to stream computerized verbal contextual-error video');
      res.status(503).json({ error: 'تعذر تحميل الفيديو حاليًا' });
    }
  });

  app.get('/api/learning/computerized/verbal/reading-comprehension-videos/:videoId', requireAuth, async (req: Request, res: Response): Promise<void> => {
    const userId = studentOnly(req, res);
    if (!userId) return;

    const videoId = typeof req.params.videoId === 'string' ? req.params.videoId : '';
    const video = getQudratVerbalReadingComprehensionVideo(videoId);
    if (!video) {
      res.status(404).json({ error: 'الفيديو غير موجود' });
      return;
    }

    try {
      const upstream = await fetchQudratVerbalReadingComprehensionVideo(video.id, {
        method: req.method === 'HEAD' ? 'HEAD' : 'GET',
        range: req.get('range') || undefined,
      });

      if (upstream.status !== 200 && upstream.status !== 206 && upstream.status !== 416) {
        await upstream.body?.cancel();
        if (upstream.status === 404) {
          res.status(404).json({ error: 'الفيديو غير موجود في التخزين' });
          return;
        }
        req.log.error(
          { videoId: video.id, upstreamStatus: upstream.status },
          'Failed to retrieve computerized verbal reading-comprehension video from R2',
        );
        res.status(503).json({ error: 'تعذر تحميل الفيديو حاليًا' });
        return;
      }

      res.status(upstream.status);
      res.setHeader('Content-Type', 'video/mp4');
      res.setHeader(
        'Content-Disposition',
        `inline; filename="verbal-reading-comprehension-${video.lesson}.mp4"; filename*=UTF-8''${encodeURIComponent(video.downloadName)}`,
      );
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Cache-Control', 'private, max-age=3600');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      for (const headerName of ['content-length', 'content-range', 'etag']) {
        const value = upstream.headers.get(headerName);
        if (value) res.setHeader(headerName, value);
      }

      if (req.method === 'HEAD' || !upstream.body) {
        await upstream.body?.cancel();
        res.end();
        return;
      }

      Readable.fromWeb(upstream.body as any).pipe(res);
    } catch (error) {
      if (error instanceof VerbalBookFileStorageError) {
        res.status(error.statusCode).json({ error: error.message });
        return;
      }
      req.log.error({ err: error, videoId: video.id }, 'Failed to stream computerized verbal reading-comprehension video');
      res.status(503).json({ error: 'تعذر تحميل الفيديو حاليًا' });
    }
  });

  app.get('/api/learning/foundation-book/verbal/lessons/:lessonId', requireAuth, async (req: Request, res: Response): Promise<void> => {
    const userId = studentOnly(req, res);
    if (!userId) return;
    const params = GetQudratVerbalBookLessonParams.safeParse(req.params);
    if (!params.success) {
      res.status(400).json({ error: 'معرف الدرس غير صالح' });
      return;
    }
    try {
      const result = await getQudratVerbalBookLesson(userId, params.data.lessonId);
      res.json(result);
    } catch (error) {
      if (error instanceof VerbalBookServiceError) {
        res.status(error.statusCode).json({ error: error.message });
        return;
      }
      req.log.error({ err: error, lessonId: params.data.lessonId }, 'Failed to load Qudrat verbal lesson');
      res.status(503).json({ error: 'تعذر تحميل الدرس اللفظي' });
    }
  });

  app.post('/api/learning/foundation-book/verbal/lessons/:lessonId/submit', requireAuth, async (req: Request, res: Response): Promise<void> => {
    const userId = studentOnly(req, res);
    if (!userId) return;
    const params = SubmitQudratVerbalBookLessonParams.safeParse(req.params);
    if (!params.success) {
      res.status(400).json({ error: 'معرف الدرس غير صالح' });
      return;
    }
    const body = SubmitQudratVerbalBookLessonBody.safeParse(req.body);
    if (!body.success) {
      res.status(400).json({ error: 'بيانات الاختبار غير صالحة' });
      return;
    }
    try {
      const result = await submitQudratVerbalBookLesson(userId, params.data.lessonId, body.data);
      res.json(result);
    } catch (error) {
      if (error instanceof VerbalBookServiceError) {
        res.status(error.statusCode).json({ error: error.message });
        return;
      }
      req.log.error({ err: error, lessonId: params.data.lessonId }, 'Failed to submit Qudrat verbal quiz');
      res.status(503).json({ error: 'تعذر حفظ نتيجة اختبار اللفظي' });
    }
  });

  app.get('/api/foundation-content/subjects', requireAuth, async (req: Request, res: Response) => {
    if (!studentOnly(req, res)) return;
    const program = String(req.query.program || '');
    if (!supportedPrograms.has(program)) {
      return res.status(400).json({ error: 'البرنامج المدعوم هو qudrat أو tahsili فقط' });
    }
    if (program === 'tahsili' && !await requireTahsiliStudentAccess(req, res)) return;
    try {
      const scopedProgram = program as 'qudrat' | 'tahsili';
      const allowedSubjectIds = program === 'qudrat'
        ? ['subject.qudrat.verbal', 'subject.qudrat.quantitative']
        : [
            'subject.tahsili.math',
            'subject.tahsili.physics',
            'subject.tahsili.chemistry',
            'subject.tahsili.biology',
            'subject.tahsili.environment',
          ];
      const { FoundationContent } = await import('../mongodb/models');
      const subjectIds = await FoundationContent.distinct('subjectId', {
        program: scopedProgram,
        published: true,
        subjectId: { $in: allowedSubjectIds },
      });
      return res.json({ program: scopedProgram, subjectIds });
    } catch (error) {
      console.error('Foundation subject catalog error:', error);
      return res.status(500).json({ error: 'تعذر تحميل مواد التأسيس المنشورة' });
    }
  });

  app.get('/api/foundation-content', requireAuth, async (req: Request, res: Response) => {
    if (!studentOnly(req, res)) return;
    const program = String(req.query.program || '');
    if (!supportedPrograms.has(program)) {
      return res.status(400).json({ error: 'البرنامج المدعوم هو qudrat أو tahsili فقط' });
    }
    if (program === 'tahsili' && !await requireTahsiliStudentAccess(req, res)) return;
    try {
      const { FoundationContent } = await import('../mongodb/models');
      const subjectId = String(req.query.subject || '').trim();
      const contentQuery: Record<string, unknown> = { program, published: true };
      if (subjectId) {
        contentQuery.$or = [
          { subjectId },
          { subjectId: { $exists: false } },
          { subjectId: '' },
        ];
      }
      const content = await FoundationContent.find(contentQuery)
        .sort({ order: 1, createdAt: 1 })
        .select('program subjectId taxonomyNodeId title description videoUrl thumbnailUrl order linkedQuizRoute durationMinutes sections attachments version publishedAt quiz createdAt updatedAt')
        .populate({
          path: 'quiz.questionIds',
          select: '_id questionId text options imageUrl imageUrls explanation source.videoTimestampSeconds source.videoTimestampInferred',
        })
        .lean();
      return res.json({ content });
    } catch (error) {
      console.error('Foundation content list error:', error);
      return res.status(500).json({ error: 'فشل في جلب المحتوى التأسيسي' });
    }
  });

  app.post('/api/foundation-content/:id/quiz/submit', requireAuth, async (req: Request, res: Response) => {
    const userId = studentOnly(req, res);
    if (!userId) return;
    const rawLessonId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    if (!rawLessonId || !mongoose.Types.ObjectId.isValid(rawLessonId)) return res.status(400).json({ error: 'معرف الدرس غير صالح' });
    try {
       const { FoundationContent, Question, TestResult } = await import('../mongodb/models');
      const lesson = await FoundationContent.findOne({ _id: rawLessonId, published: true }).select('program title quiz').lean() as any;
       if (lesson?.program === 'tahsili' && !await requireTahsiliStudentAccess(req, res)) return;
      if (!lesson?.quiz?.questionIds?.length) return res.status(404).json({ error: 'لا يوجد اختبار مرتبط بهذا الدرس' });

      const submitted = Array.isArray(req.body?.answers) ? req.body.answers : [];
      const answerMap = new Map<string, number>();
      for (const answer of submitted) {
        const questionId = String(answer?.questionId || '');
        const optionIndex = Number(answer?.selectedOptionIndex);
         if (!questionId || !Number.isInteger(optionIndex) || optionIndex < 0) {
           return res.status(400).json({ error: 'إجابة السؤال غير صالحة' });
         }
         if (answerMap.has(questionId)) {
           return res.status(409).json({ error: 'تم إرسال السؤال أكثر من مرة' });
         }
         answerMap.set(questionId, optionIndex);
      }
      const questionIds = lesson.quiz.questionIds.map((id: unknown) => String(id));
       const questionIdSet = new Set(questionIds);
       if ([...answerMap.keys()].some((questionId) => !questionIdSet.has(questionId))) {
         return res.status(400).json({ error: 'الإجابة لا تنتمي إلى اختبار الدرس' });
       }
       const questions = await Question.find({ _id: { $in: questionIds } })
          .select('_id correctOptionIndex options subcategory difficulty source.videoTimestampSeconds')
         .lean();
      const questionById = new Map(questions.map((question: any) => [String(question._id), question]));
       if (questions.length !== questionIds.length) {
         return res.status(409).json({ error: 'يوجد سؤال غير متاح في اختبار الدرس' });
       }
       for (const [questionId, optionIndex] of answerMap) {
         const question = questionById.get(questionId);
         if (!question || optionIndex >= question.options.length) {
           return res.status(400).json({ error: 'الإجابة خارج خيارات السؤال' });
         }
       }
      if (lesson.quiz.scoringMode === 'unscored') {
        const answeredQuestions = answerMap.size;
        const totalQuestions = questionIds.length;
        const skippedQuestions = totalQuestions - answeredQuestions;
        const durationSeconds = Math.min(
          10_800,
          Math.max(0, Number(req.body?.timeTakenSeconds) || 0),
        );
        const idempotencyKey = typeof req.body?.idempotencyKey === 'string'
          && req.body.idempotencyKey.trim().length <= 120
          ? req.body.idempotencyKey.trim()
          : crypto.randomUUID();
        const attemptId = crypto.createHash('sha256')
          .update(`${String(userId)}:${String(lesson._id)}:${idempotencyKey}`)
          .digest('hex')
          .slice(0, 24);
        const questionDetails = questionIds.map((questionId: string) => ({
          questionId,
          selectedOptionIndex: answerMap.get(questionId) ?? null,
        }));
        await mongoose.connection.collection('foundationunscoredquizattempts').updateOne(
          { _id: new mongoose.Types.ObjectId(attemptId) },
          {
            $setOnInsert: {
              studentId: String(userId),
              lessonId: String(lesson._id),
              lessonTitle: String(lesson.title || lesson.quiz.title || 'تدريب تأسيسي'),
              idempotencyKey,
              totalQuestions,
              answeredQuestions,
              skippedQuestions,
              durationSeconds,
              questionDetails,
              completedAt: new Date(),
            },
          },
          { upsert: true },
        );
        return res.json({
          unscored: true,
          totalQuestions,
          answeredQuestions,
          skippedQuestions,
          durationSeconds,
          questionDetails,
        });
      }
      let correctAnswers = 0;
      let answeredQuestions = 0;
      const questionDetails = questionIds.map((questionId: string) => {
        const question = questionById.get(questionId);
        const selectedOptionIndex = answerMap.get(questionId);
        const answered = Number.isInteger(selectedOptionIndex) && !!question;
        const isCorrect = answered && selectedOptionIndex === question.correctOptionIndex;
        if (answered) answeredQuestions += 1;
        if (isCorrect) correctAnswers += 1;
         return {
           questionId,
           selectedOptionIndex: answered ? selectedOptionIndex : null,
           isCorrect,
           correctOptionIndex: question?.correctOptionIndex ?? null,
           videoTimestampSeconds: question?.source?.videoTimestampSeconds ?? null,
         };
      });
      const totalQuestions = questionIds.length;
      const percentage = Math.round((correctAnswers / totalQuestions) * 100);
      const skippedQuestions = totalQuestions - answeredQuestions;
      const timeTaken = Math.max(0, Number(req.body?.timeTakenSeconds) || 0);
       const baseIdempotencyKey = req.body?.idempotencyKey
          ? String(req.body.idempotencyKey).trim()
          : `foundation-quiz:${String(lesson._id)}:${userId}:${crypto.randomUUID()}`;
        const answeredDetails = questionDetails.filter(
          (detail: any) => detail.selectedOptionIndex !== null,
        );
        const learningAttemptConcurrency = 8;
        for (let offset = 0; offset < answeredDetails.length; offset += learningAttemptConcurrency) {
          const batch = answeredDetails.slice(offset, offset + learningAttemptConcurrency);
          const outcomes = await Promise.allSettled(batch.map((detail: any) =>
            recordVerifiedLearningAttempt(userId, {
              questionId: detail.questionId,
              sourceType: 'mongo_question',
              sourceKey: `foundation-lesson:${String(lesson._id)}`,
              programId: `program.${lesson.program}`,
              selectedAnswer: detail.selectedOptionIndex,
              responseTime: 0,
              idempotencyKey: baseIdempotencyKey
                ? `${baseIdempotencyKey}:${detail.questionId}`
                : undefined,
              metadata: {
                flow: 'foundation-lesson-quiz',
                lessonId: String(lesson._id),
              },
            }),
          ));
          const failedAttempt = outcomes.find(
            (outcome): outcome is PromiseRejectedResult => outcome.status === 'rejected',
          );
          if (failedAttempt) throw failedAttempt.reason;
        }
      await TestResult.create({
        userId,
        program: lesson.program,
        testType: 'custom',
        testId: `foundation-${String(lesson._id)}`,
        resultNotificationKey: `foundation:${crypto.createHash('sha256').update(`${String(lesson._id)}:${baseIdempotencyKey}`).digest('hex')}`,
        testName: lesson.quiz.title || lesson.title,
        difficulty: 'mixed',
        score: percentage,
        totalQuestions,
        correctAnswers,
        wrongAnswers: answeredQuestions - correctAnswers,
        skippedQuestions,
        percentage,
        timeTaken,
        pointsEarned: correctAnswers,
        isOfficial: false,
        questionDetails,
        completedAt: new Date(),
      });
      return res.json({
        score: percentage,
        correctAnswers,
        totalQuestions,
        skippedQuestions,
        passed: percentage >= Number(lesson.quiz.passingScore || 60),
        passingScore: Number(lesson.quiz.passingScore || 60),
        questionDetails,
      });
    } catch (error) {
      console.error('Foundation quiz submission error:', error);
      return res.status(500).json({ error: 'فشل في حفظ نتيجة الاختبار' });
    }
  });

  app.get('/api/foundation/learning-state', requireAuth, async (req: Request, res: Response) => {
    const userId = studentOnly(req, res);
    if (!userId) return;
    const program = String(req.query.program || 'qudrat') as StudentProgram;
    if (!supportedPrograms.has(program)) {
      return res.status(400).json({ error: 'البرنامج المدعوم هو qudrat أو tahsili فقط' });
    }
    try {
      const { StudentLearningProfile } = await import('../mongodb/models');
      const profile = await StudentLearningProfile.findOne({ userId, program }).lean() as any;
      if (!profile) {
        return res.json({
          status: 'needs_diagnostic',
          program,
          baseline: null,
          focus: null,
          skillSummaries: [],
          placementAssessment: null,
          recommendation: {
            title: 'حدد نقطة بدايتك',
            reason: 'أجب عن تقييم بداية متدرج لنقترح نقطة الانطلاق المناسبة للبرنامج.',
            href: `/foundation?program=${program}`,
            startingLevel: 'program_overview',
          },
        });
      }
      return res.json({
        status: profile.status,
        program: profile.program,
        baseline: program === 'qudrat' ? profile.baseline : null,
        skillSummaries: profile.skillSummaries,
        focus: program === 'qudrat' && profile.placementAssessment?.focusArea
          ? profile.focus
          : null,
        placementAssessment: profile.placementAssessment || null,
        recommendation: profile.recommendation,
        lastDiagnosticAt: profile.lastDiagnosticAt,
      });
    } catch (error) {
      console.error('Foundation learning state error:', error);
      return res.status(500).json({ error: 'فشل في جلب حالة التعلم' });
    }
  });

  app.get('/api/foundation/diagnostic', requireAuth, async (req: Request, res: Response) => {
    const userId = studentOnly(req, res);
    if (!userId) return;
    const requestedProgram = String(req.query.program || 'qudrat');
    if (requestedProgram !== 'qudrat' && requestedProgram !== 'tahsili') {
      return res.status(400).json({ error: 'البرنامج المدعوم هو qudrat أو tahsili فقط' });
    }
    try {
      const program = requestedProgram as FoundationPlacementProgram;
      const questions = shuffleFoundationPlacementQuestions(
        getFoundationPlacementQuestions(program),
      );
      const expectedCount = program === 'qudrat' ? 18 : 32;
      if (questions.length !== expectedCount) {
        return res.status(503).json({ error: 'تعذر تجهيز التقييم الكامل لهذا البرنامج' });
      }
      const { DiagnosticAttempt } = await import('../mongodb/models');
      const attempt = await DiagnosticAttempt.create({
        userId,
        program,
        questionIds: [],
        questionRefs: questions.map((item) => ({
          questionId: item.id,
          sourceType: 'legacy_json',
          areaKey: item.areaKey,
          areaLabel: item.areaLabel,
          subjectId: item.subjectId,
          difficulty: item.difficulty,
        })),
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      });
      return res.json({
        attemptId: String(attempt._id),
        program,
        expiresAt: attempt.expiresAt,
        questions: questions.map((item) => ({
          ...toPublicFoundationPlacementQuestion(item),
          _id: item.id,
          category: program === 'tahsili' ? 'tahsili' : item.areaKey,
          subcategory: item.areaLabel,
        })),
      });
    } catch (error) {
      console.error('Foundation diagnostic start error:', error);
      return res.status(500).json({ error: 'فشل في تجهيز التقييم التشخيصي' });
    }
  });

  app.post('/api/foundation/diagnostic/submit', requireAuth, async (req: Request, res: Response) => {
    const userId = studentOnly(req, res);
    if (!userId) return;
    const attemptId = String(req.body?.attemptId || '');
    if (!mongoose.Types.ObjectId.isValid(attemptId)) {
      return res.status(400).json({ error: 'معرف التقييم غير صالح' });
    }
    let submissionClaimed = false;
    try {
      const { DiagnosticAttempt, TestResult, StudentLearningProfile } = await import('../mongodb/models');
      const attempt = await DiagnosticAttempt.findOne({
        _id: attemptId,
        userId,
        status: 'active',
        expiresAt: { $gt: new Date() },
      }).lean() as any;
      if (!attempt) {
        return res.status(410).json({ error: 'انتهت صلاحية التقييم. ابدأ تقييمًا جديدًا.' });
      }

      const program = attempt.program as FoundationPlacementProgram;
      const refs = Array.isArray(attempt.questionRefs) ? attempt.questionRefs : [];
      if ((program !== 'qudrat' && program !== 'tahsili') || refs.length === 0) {
        return res.status(410).json({ error: 'تغير إصدار التقييم. ابدأ تقييمًا جديدًا.' });
      }
      const questions = refs.map((ref: any) =>
        getFoundationPlacementQuestion(program, String(ref.questionId)),
      );
      if (questions.some((item: any) => !item) || questions.length !== (program === 'qudrat' ? 18 : 32)) {
        return res.status(410).json({ error: 'تعذر التحقق من أسئلة هذا التقييم. ابدأ تقييمًا جديدًا.' });
      }
      const typedQuestions = questions as NonNullable<typeof questions[number]>[];
      const refsMatchBank = refs.every((ref: any, index: number) => {
        const item = typedQuestions[index];
        return ref.sourceType === 'legacy_json' &&
          ref.questionId === item.id &&
          ref.areaKey === item.areaKey &&
          ref.areaLabel === item.areaLabel &&
          ref.subjectId === item.subjectId &&
          ref.difficulty === item.difficulty;
      });
      if (!refsMatchBank || new Set(refs.map((ref: any) => String(ref.questionId))).size !== refs.length) {
        return res.status(409).json({ error: 'بيانات التقييم غير متطابقة. ابدأ تقييمًا جديدًا.' });
      }

      const submitted = Array.isArray(req.body?.answers) ? req.body.answers : [];
      const answerMap = new Map<string, number>();
      for (const answer of submitted) {
        const questionId = String(answer?.questionId || '');
        const optionIndex = answer?.selectedOptionIndex;
        const item = typedQuestions.find((question) => question.id === questionId);
        if (!item || answerMap.has(questionId) || typeof optionIndex !== 'number' ||
          !Number.isInteger(optionIndex) || optionIndex < 0 || optionIndex >= item.options.length) {
          return res.status(400).json({ error: 'تحقق من إجاباتك ثم أرسل التقييم مرة أخرى.' });
        }
        answerMap.set(questionId, optionIndex);
      }
      if (answerMap.size !== typedQuestions.length) {
        return res.status(422).json({ error: 'أجب عن جميع الأسئلة قبل حفظ التقييم.' });
      }
      const claim = await DiagnosticAttempt.updateOne(
        { _id: attemptId, userId, status: 'active', expiresAt: { $gt: new Date() } },
        { $set: { status: 'submitting' } },
      );
      if (claim.modifiedCount !== 1) {
        return res.status(409).json({ error: 'تم إرسال هذا التقييم بالفعل أو انتهت صلاحيته.' });
      }
      submissionClaimed = true;

      const assessment = scoreFoundationPlacementAssessment(program, typedQuestions, answerMap);
      const questionDetails = typedQuestions.map((item) => ({
        questionId: item.id,
        selectedOptionIndex: answerMap.get(item.id)!,
        isCorrect: answerMap.get(item.id) === item.correctOptionIndex,
        category: item.areaKey,
        subcategory: item.areaLabel,
        areaKey: item.areaKey,
      }));
      const learningAttempts = typedQuestions.map((item) => ({
        item,
        selectedOptionIndex: answerMap.get(item.id)!,
      }));
      for (let index = 0; index < learningAttempts.length; index += 4) {
        const batch = learningAttempts.slice(index, index + 4);
        const recorded = await Promise.allSettled(batch.map(({ item, selectedOptionIndex }) =>
          recordVerifiedLearningAttempt(userId, {
            questionId: item.id,
            sourceType: 'legacy_json',
            sourceKey: `foundation-placement-${FOUNDATION_PLACEMENT_VERSION}:${attemptId}`,
            programId: `program.${program}`,
            subjectId: item.subjectId,
            selectedAnswer: selectedOptionIndex,
            responseTime: 0,
            idempotencyKey: `foundation-placement-${FOUNDATION_PLACEMENT_VERSION}:${attemptId}:${item.id}`,
            metadata: {
              flow: 'foundation-placement',
              diagnosticAttemptId: attemptId,
              areaKey: item.areaKey,
              difficulty: item.difficulty,
            },
          }, {
            correctOptionIndex: item.correctOptionIndex,
            optionsCount: item.options.length,
          }),
        ));
        const failedAttempt = recorded.find((result) => result.status === 'rejected');
        if (failedAttempt?.status === 'rejected') throw failedAttempt.reason;
      }

      const completedAt = new Date();
      const totalQuestions = assessment.totalQuestions;
      const correctAnswers = assessment.correctAnswers;
      const percentage = assessment.percentage;
      const qodratBaseline = program === 'qudrat'
        ? {
            overall: percentage,
            verbal: assessment.areas.find((area) => area.key === 'verbal')?.percentage || 0,
            quantitative: assessment.areas.find((area) => area.key === 'quantitative')?.percentage || 0,
          }
        : undefined;
      const qodratSkillSummaries = program === 'qudrat'
        ? assessment.areas.map((area) => ({
            key: area.key,
            label: area.label,
            category: area.key as 'verbal' | 'quantitative',
            totalQuestions: area.totalQuestions,
            correctAnswers: area.correctAnswers,
            percentage: area.percentage,
          }))
        : [];
      const diagnosticResult = {
        userId,
        program,
        testType: 'custom',
        testId: `foundation-placement-${FOUNDATION_PLACEMENT_VERSION}-${attemptId}`,
        testName: program === 'qudrat' ? 'تقييم تحديد مستوى القدرات' : 'تقييم تحديد مستوى التحصيلي',
        difficulty: 'mixed',
        score: percentage,
        totalQuestions,
        correctAnswers,
        wrongAnswers: totalQuestions - correctAnswers,
        skippedQuestions: 0,
        percentage,
        timeTaken: Math.min(7200, Math.max(0, Math.round(Number(req.body?.timeTakenSeconds) || 0))),
        pointsEarned: correctAnswers,
        isOfficial: false,
        questionDetails,
        weakAreas: assessment.focusArea ? [assessment.focusArea.label] : [],
        strongAreas: assessment.areas.filter((area) => area.percentage >= 75).map((area) => area.label),
      } as any;
      if (mongoose.Types.ObjectId.isValid(userId)) {
        await mongoStorage.createTestResult(diagnosticResult);
      } else {
        await TestResult.create(diagnosticResult);
      }
      await DiagnosticAttempt.updateOne(
        { _id: attemptId, userId, status: 'active' },
        { $set: { status: 'completed', completedAt: new Date() } },
      );
      const profile = await StudentLearningProfile.findOneAndUpdate(
        { userId, program },
        {
          $set: {
            status: 'diagnostic_completed',
            diagnosticAttemptId: attemptId,
            ...(qodratBaseline ? { baseline: qodratBaseline } : {}),
            skillSummaries: qodratSkillSummaries,
            ...(program === 'qudrat' && assessment.focusArea
              ? {
                  focus: {
                    category: assessment.focusArea.key as 'verbal' | 'quantitative',
                    skill: assessment.focusArea.key,
                    label: assessment.focusArea.label,
                  },
                }
              : {}),
            placementAssessment: {
              version: FOUNDATION_PLACEMENT_VERSION,
              percentage,
              correctAnswers,
              totalQuestions,
              answeredQuestions: assessment.answeredQuestions,
              confidence: assessment.confidence,
              areas: assessment.areas,
              focusArea: assessment.focusArea,
              recommendation: assessment.recommendation,
              completedAt,
            },
            recommendation: assessment.recommendation,
            lastDiagnosticAt: completedAt,
          },
        },
        { upsert: true, new: true, setDefaultsOnInsert: true },
      ).lean();
      await DiagnosticAttempt.updateOne(
        { _id: attemptId, userId, status: 'submitting' },
        { $set: { status: 'completed', completedAt } },
      );
      submissionClaimed = false;
      return res.status(201).json({
        result: assessment,
        profile: {
          status: profile?.status,
          baseline: program === 'qudrat' ? profile?.baseline : null,
          focus: program === 'qudrat' && assessment.focusArea ? profile?.focus : null,
          placementAssessment: profile?.placementAssessment,
          recommendation: profile?.recommendation,
        },
      });
    } catch (error) {
      if (submissionClaimed) {
        await (await import('../mongodb/models')).DiagnosticAttempt.updateOne(
          { _id: attemptId, userId, status: 'submitting' },
          { $set: { status: 'active' } },
        ).catch(() => undefined);
      }
      console.error('Foundation diagnostic submission error:', error);
      return res.status(500).json({ error: 'فشل في حفظ نتيجة التقييم التشخيصي' });
    }
  });

  app.get('/api/platform-reviews/approved', async (_req: Request, res: Response) => {
    try {
      const { PlatformReview } = await import('../mongodb/models');
      const { publicPlatformReview } = await import('../services/platformReviewService');
      const reviews = await PlatformReview.find({ status: 'approved' })
        .populate('userId', 'fullName username')
        .sort({ featured: -1, createdAt: -1 })
        .limit(24)
        .lean() as any[];
      res.set('Cache-Control', 'no-store');
      return res.json({
        reviews: reviews.map(publicPlatformReview),
      });
    } catch (error) {
      _req.log?.error({ errorName: (error as Error).name }, 'Approved reviews list error');
      return res.status(500).json({ error: 'فشل في جلب التقييمات' });
    }
  });

  app.get('/api/platform-reviews/mine', requireAuth, async (req: Request, res: Response) => {
    const userId = studentOnly(req, res);
    if (!userId) return;
    try {
      const { PlatformReview } = await import('../mongodb/models');
      const reviews = await PlatformReview.find({ userId })
        .select('rating text status adminReply createdAt').sort({ createdAt: -1 }).limit(10).lean();
      return res.set('Cache-Control', 'private, no-store').json({ reviews });
    } catch (error) {
      req.log?.error({ errorName: (error as Error).name }, 'Student reviews list error');
      return res.status(503).json({ error: 'تعذر تحميل تقييماتك؛ أعد المحاولة.' });
    }
  });

  app.post('/api/platform-reviews', requireAuth, async (req: Request, res: Response) => {
    const userId = studentOnly(req, res);
    if (!userId) return;
    const { platformReviewInput, ReviewInputError } = await import('../services/platformReviewService');
    try {
      const input = platformReviewInput(req.body);
      const { PlatformReview } = await import('../mongodb/models');
      const recent = await PlatformReview.exists({ userId, createdAt: { $gte: new Date(Date.now() - 86400000) } });
      if (recent) return res.status(429).json({ error: 'سبق أن أرسلت تقييمًا اليوم. يمكنك مشاهدة حالته أدناه.' });
      const review = await PlatformReview.create({ userId, ...input });
      return res.status(201).json({
        review: { id: String(review._id), rating: review.rating, text: review.text, status: review.status, createdAt: review.createdAt },
      });
    } catch (error) {
      if (error instanceof ReviewInputError) return res.status(400).json({ error: error.message });
      req.log?.error({ errorName: (error as Error).name }, 'Create platform review error');
      return res.status(500).json({ error: 'فشل في إرسال التقييم' });
    }
  });

  app.get('/api/student/exam-date', requireAuth, async (req: Request, res: Response) => {
    const userId = studentOnly(req, res);
    if (!userId) return;
    try {
      const { User } = await import('../mongodb/models');
      const user = await User.findById(userId).select('targetExamDate').lean();
      if (!user) return res.status(404).json({ error: 'المستخدم غير موجود' });
      return res.json({ targetExamDate: user.targetExamDate || null });
    } catch {
      return res.status(400).json({ error: 'تعذر جلب تاريخ الاختبار' });
    }
  });

  app.patch('/api/student/exam-date', requireAuth, async (req: Request, res: Response) => {
    const userId = studentOnly(req, res);
    if (!userId) return;
    const input = req.body?.targetExamDate;
    const date = input === null || input === '' ? null : new Date(input);
    if (date !== null && (Number.isNaN(date.getTime()) || date < new Date(new Date().setHours(0, 0, 0, 0)))) {
      return res.status(400).json({ error: 'تاريخ الاختبار يجب أن يكون اليوم أو تاريخاً مستقبلياً' });
    }
    try {
      const { User } = await import('../mongodb/models');
      const user = await User.findByIdAndUpdate(userId, { $set: { targetExamDate: date } }, { new: true })
        .select('targetExamDate').lean();
      if (!user) return res.status(404).json({ error: 'المستخدم غير موجود' });
      return res.json({ targetExamDate: user.targetExamDate || null });
    } catch {
      return res.status(400).json({ error: 'تعذر تحديث تاريخ الاختبار' });
    }
  });

  app.get('/api/student/official-scores', requireAuth, async (req: Request, res: Response) => {
    const userId = studentOnly(req, res);
    if (!userId) return;
    try {
      const { User } = await import('../mongodb/models');
      const user = await User.findById(userId).select('officialScores').lean() as any;
      if (!user) return res.status(404).json({ error: 'المستخدم غير موجود' });
      return res.json({ officialScores: user.officialScores || null });
    } catch (error) {
      console.error('Official scores read error:', error);
      return res.status(500).json({ error: 'تعذر تحميل الدرجات الرسمية' });
    }
  });

  app.patch('/api/student/official-scores', requireAuth, async (req: Request, res: Response) => {
    const userId = studentOnly(req, res);
    if (!userId) return;
    const { verbal, quantitative, program } = req.body || {};
    const hasVerbal = verbal !== undefined && verbal !== null && verbal !== '';
    const hasQuantitative = quantitative !== undefined && quantitative !== null && quantitative !== '';
    if (!hasVerbal && !hasQuantitative) {
      return res.status(400).json({ error: 'أدخل درجة لفظي أو كمي واحدة على الأقل' });
    }
    const normalizedVerbal = hasVerbal ? Number(verbal) : undefined;
    const normalizedQuantitative = hasQuantitative ? Number(quantitative) : undefined;
    const values = [normalizedVerbal, normalizedQuantitative].filter((value) => value !== undefined);
    if (values.some((value) => !Number.isFinite(value) || value < 0 || value > 100)) {
      return res.status(400).json({ error: 'الدرجات يجب أن تكون بين 0 و100' });
    }
    try {
      const { User } = await import('../mongodb/models');
      const existing = await User.findById(userId).select('officialScores').lean() as any;
      if (!existing) return res.status(404).json({ error: 'المستخدم غير موجود' });
      const requestedProgram = program === 'qudrat' || program === 'tahsili'
        ? program
        : existing.officialScores?.program || 'qudrat';
      if (requestedProgram === 'tahsili') {
        return res.status(400).json({
          error: 'خانات اللفظي والكمي مخصصة لنتيجة القدرات. استخدم مسار التحصيلي لمتابعة نتائج مواده.',
        });
      }
      const programChanged = Boolean(
        requestedProgram &&
        existing.officialScores?.program &&
        requestedProgram !== existing.officialScores.program,
      );
      const set: Record<string, unknown> = {
        'officialScores.updatedAt': new Date(),
      };
      const unset: Record<string, 1> = {};
      set['officialScores.program'] = requestedProgram;
      if (normalizedVerbal !== undefined) set['officialScores.verbal'] = normalizedVerbal;
      else if (programChanged) unset['officialScores.verbal'] = 1;
      if (normalizedQuantitative !== undefined) set['officialScores.quantitative'] = normalizedQuantitative;
      else if (programChanged) unset['officialScores.quantitative'] = 1;
      const update: Record<string, unknown> = { $set: set };
      if (Object.keys(unset).length) update.$unset = unset;
      const user = await User.findByIdAndUpdate(
        userId,
        update,
        { new: true, projection: { officialScores: 1 } },
      ).lean() as any;
      if (!user) return res.status(404).json({ error: 'المستخدم غير موجود' });
      return res.json({ officialScores: user.officialScores });
    } catch (error) {
      console.error('Official scores update error:', error);
      return res.status(500).json({ error: 'تعذر حفظ الدرجات الرسمية' });
    }
  });

  app.get('/api/user/guardian', requireAuth, async (req: Request, res: Response) => {
    const userId = studentOnly(req, res);
    if (!userId) return;
    const { User } = await import('../mongodb/models');
    const user = await User.findById(userId).select('guardianPhone schoolReferenceNumber').lean();
    if (!user) return res.status(404).json({ error: 'المستخدم غير موجود' });
    return res.json({
      guardianPhone: user.guardianPhone || null,
      schoolReferenceNumber: user.schoolReferenceNumber || null,
    });
  });

  app.patch('/api/user/guardian', requireAuth, async (req: Request, res: Response) => {
    const userId = studentOnly(req, res);
    if (!userId) return;
    const updates: Record<string, string | null> = {};
    try {
      if (Object.prototype.hasOwnProperty.call(req.body || {}, 'guardianPhone')) {
        const rawPhone = String(req.body?.guardianPhone ?? '').trim();
        if (!rawPhone) {
          updates.guardianPhone = null;
        } else {
          const guardianPhone = normalizeSaudiPhone(rawPhone);
          if (!/^9665\d{8}$/.test(guardianPhone)) throw new Error('INVALID_PHONE');
          updates.guardianPhone = guardianPhone;
        }
      }
      if (Object.prototype.hasOwnProperty.call(req.body || {}, 'schoolReferenceNumber')) {
        const schoolReferenceNumber = String(req.body?.schoolReferenceNumber ?? '').trim().replace(/\s+/g, ' ');
        if (schoolReferenceNumber.length > 80) throw new Error('INVALID_SCHOOL_REFERENCE');
        updates.schoolReferenceNumber = schoolReferenceNumber || null;
      }
      if (Object.keys(updates).length === 0) throw new Error('NO_FIELDS');
    } catch {
      return res.status(400).json({ error: 'تحقق من رقم ولي الأمر والرقم المرجعي للمدرسة' });
    }
    const { User } = await import('../mongodb/models');
    const user = await User.findByIdAndUpdate(userId, { $set: updates }, { new: true }).select('guardianPhone schoolReferenceNumber').lean();
    if (!user) return res.status(404).json({ error: 'المستخدم غير موجود' });
    return res.json({
      guardianPhone: user.guardianPhone || null,
      schoolReferenceNumber: user.schoolReferenceNumber || null,
    });
  });

  app.post('/api/student/study-time/heartbeat', requireAuth, async (req: Request, res: Response) => {
    const userId = studentOnly(req, res);
    if (!userId) return;
    const { User } = await import('../mongodb/models');
    const now = new Date();
    if (req.body?.active === false) {
      await User.updateOne({ _id: userId }, { $set: { studyTimeHeartbeatAt: null } });
      return res.status(204).send();
    }
    const current = await User.findById(userId).select('activeStudySeconds studyTimeHeartbeatAt').lean() as any;
    if (!current) return res.status(404).json({ error: 'المستخدم غير موجود' });

    const previousAt = current.studyTimeHeartbeatAt ? new Date(current.studyTimeHeartbeatAt) : null;
    // Count only intervals between reasonable active-page heartbeats. Long pauses
    // are reset without credit, so background tabs cannot accrue study time.
    const addedSeconds = creditedStudySeconds(previousAt, now);
    const heartbeatMatch = previousAt
      ? { studyTimeHeartbeatAt: previousAt }
      : { $or: [{ studyTimeHeartbeatAt: { $exists: false } }, { studyTimeHeartbeatAt: null }] };
    const updated = await User.findOneAndUpdate(
      { _id: userId, ...heartbeatMatch },
      { $inc: { activeStudySeconds: addedSeconds }, $set: { studyTimeHeartbeatAt: now } },
      { new: true },
    ).select('activeStudySeconds').lean() as any;
    if (!updated) return res.status(204).send();
    return res.json({
      addedSeconds,
      totalSeconds: Math.max(0, Number(updated.activeStudySeconds || 0)),
    });
  });

  app.post('/api/user/change-password', requireAuth, async (req: Request, res: Response) => {
    const userId = studentOnly(req, res);
    if (!userId) return;
    const currentPassword = String(req.body?.currentPassword || '');
    const newPassword = String(req.body?.newPassword || '');
    if (!currentPassword || newPassword.length < 8 || newPassword.length > 128) {
      return res.status(400).json({ error: 'كلمة المرور الجديدة يجب أن تكون بين 8 و128 حرفاً' });
    }
    try {
      const { User } = await import('../mongodb/models');
      const user = await User.findById(userId);
      if (!user) return res.status(404).json({ error: 'المستخدم غير موجود' });
      if (!(await bcrypt.compare(currentPassword, user.password))) {
        return res.status(403).json({ error: 'كلمة المرور الحالية غير صحيحة' });
      }
      user.password = await bcrypt.hash(newPassword, 12);
      await user.save();
      return res.status(204).send();
    } catch (error) {
      console.error('Change password error:', error);
      return res.status(500).json({ error: 'فشل في تغيير كلمة المرور' });
    }
  });

  app.get('/api/student/tahsili/results', requireAuth, async (req: Request, res: Response) => {
    const userId = studentOnly(req, res);
    if (!userId) return;
    const requestedSubjectId = typeof req.query.subjectId === 'string'
      ? req.query.subjectId.trim()
      : '';
    const knownSubjectIds = new Set(
      Object.values(tahsiliSubjectTests).map((subject) => subject.subjectId),
    );
    if (requestedSubjectId && !knownSubjectIds.has(requestedSubjectId as any)) {
      return res.status(400).json({
        error: 'المادة المحددة غير صالحة.',
        code: 'INVALID_TAHSILI_RESULTS_SUBJECT',
      });
    }
    try {
      const { TestResult } = await import('../mongodb/models');
      const projection = 'program subjectId testName testType percentage score totalQuestions completedAt weakAreas';
      const generalFilter = {
        userId,
        program: 'tahsili' as const,
        $or: [
          { subjectId: { $exists: false } },
          { subjectId: null },
          { subjectId: '' },
        ],
      };
      const subjectFilter = requestedSubjectId
        ? { userId, program: 'tahsili' as const, subjectId: requestedSubjectId }
        : null;
      const [subjectResults, generalResults, subjectResultCount, generalResultCount] = await Promise.all([
        requestedSubjectId
          ? TestResult.find(subjectFilter!).sort({ completedAt: -1 }).limit(20).select(projection).lean()
          : Promise.resolve([]),
        TestResult.find(generalFilter)
          .sort({ completedAt: -1 })
          .limit(20)
          .select(projection)
          .lean(),
        subjectFilter ? TestResult.countDocuments(subjectFilter) : Promise.resolve(0),
        TestResult.countDocuments(generalFilter),
      ]);
      const toSummary = (result: any, includeSubject: boolean) => ({
        id: String(result._id),
        title: String(result.testName || 'اختبار تحصيلي'),
        program: 'tahsili' as const,
        ...(includeSubject && typeof result.subjectId === 'string'
          ? { subjectId: result.subjectId }
          : {}),
        score: Number.isFinite(Number(result.percentage))
          ? Math.max(0, Math.min(100, Number(result.percentage)))
          : null,
        date: result.completedAt ? new Date(result.completedAt).toISOString() : null,
        totalQuestions: Number.isFinite(Number(result.totalQuestions))
          ? Math.max(0, Math.floor(Number(result.totalQuestions)))
          : null,
        weakAreas: Array.isArray(result.weakAreas)
          ? result.weakAreas.map((area: unknown) => String(area || '').trim()).filter(Boolean)
          : [],
      });
      return res.json({
        subjectId: requestedSubjectId || null,
        subjectResultCount,
        generalResultCount,
        subjectResults: (subjectResults as any[]).map((result) => toSummary(result, true)),
        generalResults: (generalResults as any[]).map((result) => toSummary(result, false)),
      });
    } catch (error) {
      req.log.error({ err: error, userId, subjectId: requestedSubjectId }, 'Unable to load Tahsili results by subject');
      return res.status(503).json({
        error: 'تعذر تحميل نتائج التحصيلي الآن.',
        code: 'TAHSILI_RESULTS_UNAVAILABLE',
      });
    }
  });

  app.get('/api/student/dashboard', requireAuth, async (req: Request, res: Response) => {
    const userId = studentOnly(req, res);
    if (!userId) return;
    const isDevelopmentDemo = process.env.NODE_ENV !== 'production'
      && String(userId).startsWith('development-');
    if (process.env.NODE_ENV !== 'production' && (mongoose.connection.readyState !== 1 || isDevelopmentDemo)) {
      return res.json({
        metricsAvailable: false,
        totals: { tests: 0, questions: 0, correct: 0, wrong: 0, skipped: 0, averagePercentage: 0 },
        studySeconds: 0,
        targetScore: null,
        progress: {
          overall: { percentage: 0, tests: 0, questions: 0 },
          qudrat: { percentage: 0, tests: 0, questions: 0 },
          verbal: { percentage: 0, tests: 0, questions: 0 },
          quantitative: { percentage: 0, tests: 0, questions: 0 },
          tahsili: { percentage: 0, tests: 0, questions: 0 },
        },
        recentTests: [],
        weaknesses: [],
        upcomingExam: null,
        recommendedPlan: { level: 'foundation', sessionsPerWeek: 4, focus: 'ابدأ بالتأسيس ثم انتقل إلى التدريب المحوسب.' },
        subscription: { state: 'none', type: 'free', status: 'active', endDate: null },
        library: { folders: 0, books: 0, savedQuestions: 0 },
      });
    }
    try {
      const { User, TestResult, ErrorLog, ExamBooking, Subscription, Folder, FolderQuestion } = await import('../mongodb/models');
      const now = new Date();
      const [user, testAggregate, recentTests, weakAreas, upcomingBooking, activeSubscription, folderCount, savedQuestionCount, progressAggregates] = await Promise.all([
        User.findById(userId).select('level targetExamDate targetScore trialUsed trialStartDate trialEndDate subscription officialScores academicTrack activeStudySeconds').lean(),
        TestResult.aggregate([{ $match: { userId } }, { $group: { _id: null, total: { $sum: 1 }, averagePercentage: { $avg: '$percentage' }, correct: { $sum: '$correctAnswers' }, wrong: { $sum: '$wrongAnswers' }, skipped: { $sum: '$skippedQuestions' }, questions: { $sum: '$totalQuestions' } } }]),
         TestResult.find({ userId }).sort({ completedAt: -1 }).limit(20).select('program subjectId testName testType percentage score totalQuestions completedAt weakAreas').lean(),
        ErrorLog.aggregate([{ $match: { userId } }, { $group: { _id: '$subcategory', count: { $sum: 1 } } }, { $sort: { count: -1, _id: 1 } }, { $limit: 5 }]),
        ExamBooking.findOne({ userId, scheduledAt: { $gte: now }, status: { $in: ['pending', 'active'] } }).sort({ scheduledAt: 1 }).select('scheduledAt status examType').lean(),
        Subscription.findOne({ userId: { $in: subscriptionIdentityCandidates(userId) }, status: 'active', startDate: { $lte: now }, endDate: { $gt: now } }).sort({ endDate: -1 }).lean(),
        Folder.countDocuments({ userId }),
        FolderQuestion.countDocuments({ folderId: { $in: (await Folder.find({ userId }).select('_id').lean()).map(folder => String(folder._id)) } }),
        TestResult.aggregate([
          { $match: { userId } },
          {
            $group: {
              _id: { program: '$program', testType: '$testType', subjectId: '$subjectId' },
              tests: { $sum: 1 },
              questions: { $sum: '$totalQuestions' },
              correct: { $sum: '$correctAnswers' },
            },
          },
        ]),
      ]);
      if (!user) return res.status(404).json({ error: 'المستخدم غير موجود' });
      const totals = testAggregate[0] || { total: 0, averagePercentage: 0, correct: 0, wrong: 0, skipped: 0, questions: 0 };
      const level = Math.max(1, Number(user.level || 1));
      const officialScores = (user as any).officialScores || null;
      const activeProgram = officialScores?.program === 'tahsili'
        ? 'tahsili'
        : officialScores?.program === 'qudrat'
          ? 'qudrat'
          : (user as any).academicTrack === 'tahsili' ? 'tahsili' : 'qudrat';
      const qudratScores = officialScores?.program === 'tahsili' ? null : officialScores;
      const weakestOfficialArea = qudratScores?.verbal !== undefined && qudratScores?.quantitative !== undefined
        ? (Number(qudratScores.verbal) <= Number(qudratScores.quantitative) ? 'verbal' : 'quantitative')
        : qudratScores?.verbal !== undefined ? 'verbal'
          : qudratScores?.quantitative !== undefined ? 'quantitative' : null;
      const recommendedPlan = weakestOfficialArea
        ? {
            level: 'practice',
            sessionsPerWeek: 5,
            focus: weakestOfficialArea === 'verbal'
              ? 'خطتك موجهة لتحسين اللفظي أولًا، ثم مراجعة الكمي أسبوعيًا.'
              : 'خطتك موجهة لتحسين الكمي أولًا، ثم مراجعة اللفظي أسبوعيًا.',
            focusSubject: weakestOfficialArea,
            program: 'qudrat',
            subjectId: `subject.qudrat.${weakestOfficialArea}`,
          }
        : level <= 2
        ? { level: 'foundation', sessionsPerWeek: 4, focus: activeProgram === 'tahsili'
          ? 'اختر مادة التحصيلي التي تدرسها لعرض التأسيس المناسب.'
          : 'إتقان الأساسيات وحل اختبارات قصيرة', program: activeProgram }
        : level <= 5
          ? { level: 'practice', sessionsPerWeek: 5, focus: activeProgram === 'tahsili'
            ? 'ابدأ اختبارًا حسب المادة وراجع أخطاءك.'
            : 'التدريب المركز على نقاط الضعف', program: activeProgram }
          : { level: 'mastery', sessionsPerWeek: 6, focus: activeProgram === 'tahsili'
            ? 'اختبر جاهزيتك في مركز اختبارات التحصيلي.'
            : 'محاكاة الاختبارات ومراجعة الأخطاء', program: activeProgram };
      const trialActive = Boolean(user.trialEndDate && new Date(user.trialEndDate) > now);
      const emptyProgress = () => ({ percentage: 0, tests: 0, questions: 0 });
      const progressBuckets: Record<string, { tests: number; questions: number; correct: number }> = {
        overall: { tests: 0, questions: 0, correct: 0 },
        qudrat: { tests: 0, questions: 0, correct: 0 },
        verbal: { tests: 0, questions: 0, correct: 0 },
        quantitative: { tests: 0, questions: 0, correct: 0 },
        tahsili: { tests: 0, questions: 0, correct: 0 },
      };
      for (const aggregate of progressAggregates as Array<any>) {
        const program = classifySavedTestProgram(aggregate._id?.program, aggregate._id?.testType);
        const testType = String(aggregate._id?.testType || '').toLowerCase();
        const isQudrat = program === 'qudrat';
        const isTahsili = program === 'tahsili';
        const bucket = isTahsili
          ? 'tahsili'
          : isQudrat && ['verbal', 'free-verbal'].includes(testType)
            ? 'verbal'
            : isQudrat && ['quantitative', 'free-quantitative'].includes(testType)
              ? 'quantitative'
              : isQudrat
                ? 'qudrat'
                : null;
        const values = {
          tests: Number(aggregate.tests || 0),
          questions: Number(aggregate.questions || 0),
          correct: Number(aggregate.correct || 0),
        };
        progressBuckets.overall.tests += values.tests;
        progressBuckets.overall.questions += values.questions;
        progressBuckets.overall.correct += values.correct;
        if (!bucket) continue;
        progressBuckets[bucket].tests += values.tests;
        progressBuckets[bucket].questions += values.questions;
        progressBuckets[bucket].correct += values.correct;
        if (bucket === 'verbal' || bucket === 'quantitative') {
          progressBuckets.qudrat.tests += values.tests;
          progressBuckets.qudrat.questions += values.questions;
          progressBuckets.qudrat.correct += values.correct;
        }
      }
      const toProgress = (bucket: { tests: number; questions: number; correct: number }) => ({
        percentage: bucket.questions > 0 ? Math.round((bucket.correct / bucket.questions) * 100) : 0,
        tests: bucket.tests,
        questions: bucket.questions,
      });
      const recentTestsWithProgram = (recentTests as Array<any>).map((test) => {
        return { ...test, program: classifySavedTestProgram(test.program, test.testType) };
      });
      return res.json({
        metricsAvailable: true,
        totals: { tests: totals.total, questions: totals.questions, correct: totals.correct, wrong: totals.wrong, skipped: totals.skipped, averagePercentage: Number((totals.averagePercentage || 0).toFixed(2)) },
        studySeconds: Math.max(0, Number((user as any).activeStudySeconds || 0)),
        targetScore: Number.isFinite(Number((user as any).targetScore))
          ? Math.max(0, Math.min(100, Number((user as any).targetScore)))
          : null,
        progress: Object.fromEntries(Object.entries(progressBuckets).map(([key, value]) => [key, toProgress(value)])),
        testTypeEvidence: (progressAggregates as Array<any>).map((aggregate) => ({
          program: classifySavedTestProgram(aggregate._id?.program, aggregate._id?.testType),
          testType: String(aggregate._id?.testType || ''),
          ...(typeof aggregate._id?.subjectId === 'string'
            ? { subjectId: aggregate._id.subjectId }
            : {}),
          tests: Number(aggregate.tests || 0),
        })),
        recentTests: recentTestsWithProgram,
        weaknesses: weakAreas.filter((area: any) => area._id).map((area: any) => ({ name: area._id, errorCount: area.count })),
        upcomingExam: upcomingBooking || (user.targetExamDate && new Date(user.targetExamDate) >= now ? { targetExamDate: user.targetExamDate } : null),
        recommendedPlan,
        officialScores,
        subscription: activeSubscription ? { state: 'active', type: activeSubscription.type, endDate: activeSubscription.endDate } : { state: trialActive ? 'trial' : 'none', trialUsed: Boolean(user.trialUsed), endDate: user.trialEndDate || null },
        library: { folders: folderCount, savedQuestions: savedQuestionCount, books: 0 },
      });
    } catch (error) {
      console.error('Student dashboard error:', error);
      return res.status(500).json({ error: 'فشل في جلب لوحة الطالب' });
    }
  });

  void (async () => {
    try {
      const models = await getPaperModelCatalog();
      const result = await paperModelPreparationCache.prewarm(
        models.map((model) => Number(model.modelNumber)),
      );
      logger.info(result, "Paper model question data prewarmed for fast student access");
    } catch (error) {
      logger.warn({ error }, "Could not prewarm paper model question data");
    }
  })();

  const httpServer = createServer(app);

  // Register Telegram bot webhook for phone OTP
  (async () => {
    try {
      const botToken = process.env.TELEGRAM_BOT_TOKEN;
      const appUrl = process.env.APP_URL?.replace(/\/$/, '');
      if (botToken && appUrl) {
        const webhookUrl = `${appUrl}/api/telegram/webhook`;
        const resp = await fetch(`https://api.telegram.org/bot${botToken}/setWebhook`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: webhookUrl, allowed_updates: ['message'] })
        });
        const json = await resp.json() as { ok: boolean; description?: string };
        if (json.ok) console.log('✅ Telegram webhook registered:', webhookUrl);
        else console.warn('⚠️ Telegram webhook setup failed:', json.description);
      }
    } catch (e) {
      console.warn('Telegram webhook setup error:', e);
    }
  })();

  // استعادة مراجعات الذكاء الاصطناعي المعلقة عند إعادة التشغيل
  setTimeout(() => recoverPendingAiReviews(), 5000);

  return httpServer;
}
