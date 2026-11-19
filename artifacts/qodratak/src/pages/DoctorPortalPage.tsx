import { useEffect, useMemo, useState } from "react";
import type { CSSProperties } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { useQueryClient } from "@tanstack/react-query";
import { useLocation, useSearch } from "wouter";
import {
  useGetDoctorPortal,
  getGetDoctorPortalQueryKey,
  useUpdateDoctorPortalLessonProgress,
  useSubmitDoctorPortalQuiz,
} from "@workspace/api-client-react";
import type { DoctorPortalQuizResult } from "@workspace/api-client-react";
import {
  doctorPortalEnglish,
  getEnglishLesson,
  getEnglishModule,
  type DoctorPortalLanguage,
} from "./doctorPortalEnglish";
import { DoctorPortalIllustration } from "./DoctorPortalIllustration";
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  BookOpen,
  Check,
  CheckCircle2,
  ClipboardCheck,
  ChevronDown,
  ChevronLeft,
  Clock3,
  FileDown,
  ExternalLink,
  FileText,
  GraduationCap,
  House,
  LockKeyhole,
  RefreshCw,
  ShieldCheck,
  Stethoscope,
  X,
} from "lucide-react";

const doctorThemeStyle = {
  "--doctor-teal": "164 32% 31%",
  "--doctor-lime": "76 48% 76%",
} as CSSProperties;

const doctorPortalArabicUi: Record<keyof typeof doctorPortalEnglish.ui, string> = {
  pageTitle: "مساحة الطب لدكتورة هنا",
  pageSubtitle: "رحلتك في تعلّم الطب",
  privateSpace: "مساحة خاصة",
  navDashboard: "لوحة التحكم",
  navCurriculum: "المقررات الطبية",
  navCourseLessons: "حصص الكورس",
  navNotes: "ملفات الشرح",
  navTests: "الاختبارات",
  navProgress: "تقدمي",
  navLabel: "صفحات التعلّم الطبي",
  dashboardBadge: "لوحة دكتورة هنا",
  dashboardTitle: "لوحتك الطبية",
  dashboardDescription: "مساحتك الخاصة لمقررات الطب وملفات الشرح والاختبارات ومتابعة التقدم.",
  dashboardCurriculum: "استكشفي المقررات",
  completedLessons: "الدروس المكتملة",
  quizAttempts: "محاولات الاختبار",
  averageScore: "متوسط النتائج",
  currentProgress: "إنجاز المسار الحالي",
  resumeLabel: "واصلي من حيث توقفتِ",
  startFirstLesson: "ابدئي أول درس",
  openCurriculum: "افتحي المقررات الطبية لبدء رحلتك.",
  resumeLesson: "متابعة الدرس",
  quickReview: "مراجعة سريعة",
  yourQuizzes: "اختباراتك الطبية",
  quizOverview: "اختاري درسًا وابدئي أسئلته، وستُحفظ نتيجتك في صفحة التقدم.",
  showQuizzes: "عرض الاختبارات",
  notesEyebrow: "مكتبة دكتورة هنا",
  notesTitle: "ملفات الشرح",
  notesDescription: "نزّلي شرح أي درس للمراجعة دون اتصال، مع مراجع الدرس.",
  downloadNotes: "تحميل الشرح",
  downloadLessonAria: "تحميل ملف شرح",
  testsEyebrow: "تقييم الفهم",
  testsTitle: "الاختبارات الطبية",
  testsDescription: "اختبارات قصيرة مرتبطة بكل درس. تظهر الإجابات والتفسير بعد الإرسال.",
  questions: "أسئلة",
  lastScore: "آخر نتيجة",
  notAttempted: "لم يُجرَ بعد",
  startQuiz: "ابدئي الاختبار",
  progressEyebrow: "متابعة تعلّمك",
  progressTitle: "تقدم دكتورة هنا",
  progressDescription: "ملخص محفوظ للدروس التي أنهيتِها ونتائج اختباراتك.",
  resultsHistoryTitle: "سجل نتائج الاختبارات الطبية",
  resultsHistoryDescription: "كل محاولة أُرسلت وحُفظت، من الأحدث إلى الأقدم.",
  noSavedResults: "لم تُسجّل نتيجة طبية بعد. ستظهر المحاولات هنا بعد إرسال الاختبار.",
  attemptLabel: "محاولة",
  scoreLabel: "النتيجة",
  completed: "مكتملة",
  noResults: "لا توجد نتيجة بعد",
  courseBadge: "الطب البشري · مسار ست سنوات",
  courseLessonsBadge: "حصة الكورس · الحصة ٢",
  courseLessonsTitle: "حصص الكورس",
  courseLessonsDescription: "الحصة ٢ من Biology Pathway: Cell Membrane. اقرئي الشرح المبسّط ثم أجيبي عن أسئلة الملف كاملة.",
  downloadCourseFile: "تحميل ملف الحصة",
  courseProgress: "دروس مكتملة",
  pathPercent: "من المسار",
  progressBarLabel: "نسبة إنجاز المسار",
  learningMap: "خريطة التعلّم",
  whereToStart: "من أين نبدأ؟",
  lessons: "دروس",
  safeSpace: "مساحة آمنة للتعلّم",
  takeYourTime: "ابدئي من الأساس، وخذي وقتك. كل درس يبني على ما قبله.",
  minutes: "دقائق",
  references: "مراجع للتوسّع",
  license: "الترخيص",
  lessonCompleteQuestion: "أنهيتِ هذا الدرس؟",
  progressUpdate: "يمكنك تحديث تقدمك في أي وقت.",
  markComplete: "تحديد كمكتمل",
  undoComplete: "تم إكمال الدرس · تراجع",
  progressSaveError: "لم يُحفظ التقدم. حاولي مرة أخرى.",
  progressSaved: "تم حفظ تقدمك.",
  quizSection: "تثبيت الفهم",
  reviewQuestions: "أسئلة مراجعة قصيرة",
  quizDirections: "اختاري إجابة لكل سؤال، ثم أرسليها لتصحيحها.",
  answered: "أُجيب عنها",
  result: "نتيجتك",
  previousAttempt: "آخر محاولة",
  correctAnswersAfterSubmit: "الإجابات الصحيحة تظهر بعد الإرسال فقط.",
  retake: "محاولة جديدة",
  submitAnswers: "إرسال الإجابات",
  grading: "جارٍ التصحيح…",
  quizError: "تعذّر إرسال الإجابات. تحققي من الاتصال ثم حاولي مجددًا.",
  noLessons: "لا توجد دروس في هذا المسار حتى الآن.",
  quizSaved: "تم حفظ نتيجة المحاولة.",
  sidebarDoctor: "دكتورة هنا",
  disclaimerTitle: "تنويه مهم",
  disclaimer: "هذه مواد دراسية للتعلّم فقط، وليست رعايةً للمرضى.",
  welcomeEyebrow: "مساحتك الخاصة · بداية جديدة",
  welcomeTitle: "مرحبًا دكتورة هنا",
  welcomeDescription: "سعداء بعودتكِ. مساحتك جاهزة لتكملي رحلتك الطبية خطوةً خطوة، من البداية وبالسرعة التي تناسبك.",
  enterPortal: "ادخلي إلى مساحتك",
  closeWelcome: "إغلاق رسالة الترحيب",
  switchToArabic: "العربية",
  switchToEnglish: "English",
  switchLanguage: "تغيير اللغة",
  accessPrivateTitle: "هذه المساحة خاصة",
  accessPrivateDescription: "لا يتوفر لهذا الحساب إذن الوصول إلى هذه المساحة.",
  serviceUnavailableTitle: "المساحة غير مهيأة بعد",
  serviceUnavailableDescription: "خدمة التعلّم غير متاحة الآن. يمكنك المحاولة مرة أخرى بعد قليل.",
  portalErrorTitle: "تعذّر تحميل مساحة التعلّم",
  portalErrorDescription: "حدثت مشكلة مؤقتة أثناء الاتصال. لم نعرض أي محتوى دراسي.",
  personalLearning: "مساحة تعلّم شخصية",
  retry: "إعادة المحاولة",
  loading: "جارٍ تحميل لوحة الطب…",
};

const doctorViews = [
  { id: "dashboard", labelKey: "navDashboard", icon: House },
  { id: "curriculum", labelKey: "navCurriculum", icon: Stethoscope },
  { id: "course-lessons", labelKey: "navCourseLessons", icon: BookOpen },
  { id: "notes", labelKey: "navNotes", icon: FileDown },
  { id: "tests", labelKey: "navTests", icon: ClipboardCheck },
  { id: "progress", labelKey: "navProgress", icon: BarChart3 },
] as const;

type DoctorView = (typeof doctorViews)[number]["id"];

function readDoctorView(search: string): DoctorView {
  const requested = new URLSearchParams(search).get("view");
  return doctorViews.some((view) => view.id === requested)
    ? (requested as DoctorView)
    : "dashboard";
}

function readSavedDoctorLanguage(): DoctorPortalLanguage {
  if (typeof window === "undefined") return "ar";
  try {
    return window.localStorage.getItem("doctor-hana-language") === "en" ? "en" : "ar";
  } catch {
    return "ar";
  }
}

function errorStatus(error: unknown) {
  if (error && typeof error === "object" && "status" in error) {
    return Number((error as { status?: unknown }).status);
  }
  return undefined;
}

function downloadLessonNotes(lesson: {
  id: string;
  title: string;
  summary: string;
  sections: { heading: string; body: string }[];
  questions: { id: string; prompt: string; options: string[] }[];
  references: { title: string; url: string; license: string }[];
}, language: DoctorPortalLanguage) {
  const translated = language === "en" ? getEnglishLesson(lesson.id) : undefined;
  const title = translated?.title ?? lesson.title;
  const summary = translated?.summary ?? lesson.summary;
  const sections = translated?.sections ?? lesson.sections;
  const quizLines = lesson.questions.flatMap((question, index) => {
    const translatedQuestion = translated?.questions[question.id];
    return [
      `${index + 1}. ${translatedQuestion?.prompt ?? question.prompt}`,
      ...(translatedQuestion?.options ?? question.options).map(
        (option, optionIndex) => `   ${String.fromCharCode(65 + optionIndex)}. ${option}`,
      ),
      "",
    ];
  });
  const lines = [
    language === "en" ? "Study notes — Dr. Hana's medical space" : "ملف شرح — مساحة دكتورة هنا",
    `${language === "en" ? "Lesson" : "الدرس"}: ${title}`,
    "",
    summary,
    "",
    ...sections.flatMap((section) => [
      section.heading,
      section.body,
      "",
    ]),
    language === "en" ? "Lesson quiz (answer key is not included):" : "اختبار الحصة (مفتاح الإجابات غير مرفق):",
    "",
    ...quizLines,
    language === "en" ? "Further reading:" : "للتوسع والمراجعة:",
    ...lesson.references.flatMap((reference) => [
      `- ${reference.title}`,
      `  ${reference.url}`,
      `  ${language === "en" ? "License" : "الترخيص"}: ${language === "en" ? "External CC BY-NC-SA 4.0 reference; linked for reading only. Text and images are not republished." : reference.license}`,
    ]),
    "",
    language === "en"
      ? "Educational study material only; not diagnosis, medical advice, or patient care."
      : "هذه مادة تعليمية للمذاكرة، وليست تشخيصًا أو إرشادًا لعلاج المرضى.",
  ];
  const blob = new Blob([`\uFEFF${lines.join("\n")}`], {
    type: "text/plain;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `doctor-hana-${lesson.id}-${language}-notes.txt`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function DoctorPortalPage() {
  const [, setLocation] = useLocation();
  const search = useSearch();
  const [language, setLanguage] = useState<DoctorPortalLanguage>(readSavedDoctorLanguage);
  const copy = language === "en" ? doctorPortalEnglish.ui : doctorPortalArabicUi;
  const direction = language === "en" ? "ltr" : "rtl";
  const DirectionArrow = language === "en" ? ArrowRight : ArrowLeft;
  const queryClient = useQueryClient();
  const portalQuery = useGetDoctorPortal({
    query: { queryKey: getGetDoctorPortalQueryKey(), retry: false },
  });
  const updateProgress = useUpdateDoctorPortalLessonProgress();
  const submitQuiz = useSubmitDoctorPortalQuiz();
  const [activeLessonId, setActiveLessonId] = useState<string | null>(
    () => new URLSearchParams(search).get("lesson"),
  );
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [quizOutcome, setQuizOutcome] = useState<DoctorPortalQuizResult | null>(null);
  const [expandedModules, setExpandedModules] = useState<Record<string, boolean>>({});
  const [welcomeOpen, setWelcomeOpen] = useState(true);
  const activeView = readDoctorView(search);
  const requestedLessonId = new URLSearchParams(search).get("lesson");

  useEffect(() => {
    try {
      window.localStorage.setItem("doctor-hana-language", language);
    } catch {
      // Keep the selected language for this visit even if storage is unavailable.
    }
  }, [language]);

  useEffect(() => {
    if (requestedLessonId) setActiveLessonId(requestedLessonId);
  }, [requestedLessonId]);

  const portal = portalQuery.data;
  const lessonIndex = useMemo(
    () => portal?.course.modules.flatMap((module) => module.lessons) ?? [],
    [portal],
  );
  const courseLessonsModule = portal?.course.modules.find((module) => module.id === "course-lessons");
  const currentLesson =
    lessonIndex.find((lesson) => lesson.id === activeLessonId) ??
    (activeView === "course-lessons" ? courseLessonsModule?.lessons[0] : lessonIndex[0]);
  const visibleModules =
    activeView === "course-lessons"
      ? courseLessonsModule
        ? [courseLessonsModule]
        : []
      : portal?.course.modules ?? [];
  const activeModule = portal?.course.modules.find((module) =>
    module.lessons.some((lesson) => lesson.id === currentLesson?.id),
  );
  const completedIds = portal?.progress.completedLessonIds ?? [];
  const completedCount = completedIds.length;
  const totalLessons = lessonIndex.length;
  const completionPercent = totalLessons ? Math.round((completedCount / totalLessons) * 100) : 0;
  const latestResult = portal?.progress.quizResults.find(
    (result) => result.lessonId === currentLesson?.id,
  );
  const currentQuizOutcome =
    quizOutcome?.lessonId === currentLesson?.id ? quizOutcome : null;
  const answeredCount = currentLesson
    ? currentLesson.questions.filter((question) => answers[question.id] !== undefined).length
    : 0;
  const quizResults = portal?.progress.quizResults ?? [];
  const quizHistory = [...(portal?.progress.quizHistory ?? [])].sort(
    (left, right) =>
      new Date(right.attemptedAt).getTime() - new Date(left.attemptedAt).getTime(),
  );
  const averageQuizPercent = quizHistory.length
    ? Math.round(
        quizHistory.reduce(
          (sum, result) => sum + (result.total ? (result.score / result.total) * 100 : 0),
          0,
        ) / quizHistory.length,
      )
    : null;
  const moduleTitle = (module: { id: string; title: string }) =>
    language === "en" ? getEnglishModule(module.id)?.title ?? module.title : module.title;
  const lessonTitle = (lesson: { id: string; title: string }) =>
    language === "en" ? getEnglishLesson(lesson.id)?.title ?? lesson.title : lesson.title;
  const lessonSummary = (lesson: { id: string; summary: string }) =>
    language === "en" ? getEnglishLesson(lesson.id)?.summary ?? lesson.summary : lesson.summary;
  const lessonSections = (lesson: { id: string; sections: { heading: string; body: string }[] }) =>
    language === "en" ? getEnglishLesson(lesson.id)?.sections ?? lesson.sections : lesson.sections;
  const questionTranslation = (lessonId: string, questionId: string) =>
    language === "en" ? getEnglishLesson(lessonId)?.questions[questionId] : undefined;
  const formatAttemptDate = (attemptedAt: string) => {
    const date = new Date(attemptedAt);
    if (!Number.isFinite(date.getTime())) return attemptedAt;
    return new Intl.DateTimeFormat(language === "en" ? "en-US" : "ar-SA", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(date);
  };

  const navigateDoctorView = (view: DoctorView, lessonId?: string) => {
    const resolvedLessonId =
      view === "course-lessons"
        ? lessonId ?? courseLessonsModule?.lessons[0]?.id
        : lessonId;
    const params = new URLSearchParams();
    if (view !== "dashboard") params.set("view", view);
    if (resolvedLessonId) params.set("lesson", resolvedLessonId);
    const query = params.toString();
    setLocation(query ? `/doctor-hana?${query}` : "/doctor-hana");
    if (resolvedLessonId) setActiveLessonId(resolvedLessonId);
  };

  const selectLesson = (lessonId: string) => {
    setActiveLessonId(lessonId);
    setAnswers({});
    setQuizOutcome(null);
    const lessonView = courseLessonsModule?.lessons.some((lesson) => lesson.id === lessonId)
      ? "course-lessons"
      : "curriculum";
    navigateDoctorView(lessonView, lessonId);
    window.setTimeout(() => {
      document.getElementById("doctor-lesson-content")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 180);
  };

  const openLessonQuiz = (lessonId: string) => {
    setAnswers({});
    setQuizOutcome(null);
    const lessonView = courseLessonsModule?.lessons.some((lesson) => lesson.id === lessonId)
      ? "course-lessons"
      : "curriculum";
    navigateDoctorView(lessonView, lessonId);
    window.setTimeout(() => {
      document.getElementById("doctor-quiz")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 180);
  };

  const saveCompletion = (completed: boolean) => {
    if (!currentLesson) return;
    updateProgress.mutate(
      { lessonId: currentLesson.id, data: { completed } },
      {
        onSuccess: (progress) => {
          queryClient.setQueryData(getGetDoctorPortalQueryKey(), (old: typeof portal) =>
            old ? { ...old, progress } : old,
          );
        },
      },
    );
  };

  const handleSubmitQuiz = () => {
    if (!currentLesson || answeredCount !== currentLesson.questions.length) return;
    submitQuiz.mutate(
      {
        lessonId: currentLesson.id,
        data: {
          answers: currentLesson.questions.map((question) => ({
            questionId: question.id,
            selectedOptionIndex: answers[question.id],
          })),
        },
      },
      {
        onSuccess: (result) => {
          setQuizOutcome(result);
          setAnswers({});
          queryClient.setQueryData(getGetDoctorPortalQueryKey(), (old: typeof portal) =>
            old ? { ...old, progress: result.progress } : old,
          );
        },
      },
    );
  };

  const errorCode = errorStatus(portalQuery.error);

  if (portalQuery.isLoading) {
    return (
      <div className="doctor-portal min-h-[100dvh] px-4 py-8 sm:px-8" style={doctorThemeStyle} dir={direction} lang={language} data-testid="status-portal-loading">
        <div className="mx-auto flex max-w-6xl justify-between gap-4">
          <p className="text-sm font-semibold text-muted-foreground">{copy.loading}</p>
          <button type="button" onClick={() => setLanguage(language === "ar" ? "en" : "ar")} className="min-h-10 rounded-xl border border-border bg-card px-3 text-sm font-bold text-foreground">
            {language === "ar" ? copy.switchToEnglish : copy.switchToArabic}
          </button>
        </div>
        <div className="mx-auto max-w-6xl animate-pulse">
          <div className="h-6 w-40 rounded-full bg-muted" />
          <div className="mt-8 h-48 rounded-[2rem] bg-muted" />
          <div className="mt-7 grid gap-5 lg:grid-cols-[280px_1fr]">
            <div className="h-96 rounded-3xl bg-muted" />
            <div className="h-[34rem] rounded-3xl bg-muted" />
          </div>
        </div>
      </div>
    );
  }

  if (portalQuery.error) {
    const denied = errorCode === 403 || errorCode === 404;
    const unavailable = errorCode === 503;
    return (
      <main className="doctor-portal flex min-h-[100dvh] flex-col items-center justify-center px-5 py-12" style={doctorThemeStyle} dir={direction} lang={language}>
        <button type="button" onClick={() => setLanguage(language === "ar" ? "en" : "ar")} className="mb-5 min-h-10 rounded-xl border border-border bg-card px-3 text-sm font-bold text-foreground">
          {language === "ar" ? copy.switchToEnglish : copy.switchToArabic}
        </button>
        <section className="w-full max-w-lg rounded-[2rem] border border-border bg-card p-8 text-center shadow-sm sm:p-10"
          data-testid={denied ? "status-access-denied" : unavailable ? "status-service-unavailable" : "status-portal-error"}>
          <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-[hsl(var(--doctor-teal)/.1)] text-[hsl(var(--doctor-teal))]">
            {denied ? <LockKeyhole size={24} /> : <RefreshCw size={24} />}
          </div>
          <p className="mt-6 text-xs font-bold tracking-[.16em] text-[hsl(var(--doctor-teal))]">{copy.personalLearning}</p>
          <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-foreground">
            {denied ? copy.accessPrivateTitle : unavailable ? copy.serviceUnavailableTitle : copy.portalErrorTitle}
          </h1>
          <p className="mx-auto mt-3 max-w-sm text-sm leading-7 text-muted-foreground" data-testid="text-portal-error">
            {denied
              ? copy.accessPrivateDescription
              : unavailable
                ? copy.serviceUnavailableDescription
                : copy.portalErrorDescription}
          </p>
          {!denied && (
            <button type="button" onClick={() => void portalQuery.refetch()}
              data-testid="button-retry-portal"
              className="mt-7 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[hsl(var(--doctor-teal))] px-5 text-sm font-bold text-white transition-transform hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[hsl(var(--doctor-teal))]">
              <RefreshCw size={16} /> {copy.retry}
            </button>
          )}
          <p className="mt-8 border-t border-border pt-5 text-xs leading-6 text-muted-foreground">
            {copy.disclaimer}
          </p>
        </section>
      </main>
    );
  }

  // No course text is rendered until the server has returned an authorized state.
  if (!portal) return null;

  return (
    <main className="doctor-portal min-h-[100dvh] pb-12" style={doctorThemeStyle} dir={direction} lang={language} data-testid="doctor-portal-content">
      <div className="mx-auto max-w-7xl px-4 pt-5 sm:px-7 lg:px-10">
        <header className="flex flex-wrap items-center justify-between gap-3 py-2">
          <div className="flex min-w-0 items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-2xl bg-[hsl(var(--doctor-teal))] text-white">
              <BookOpen size={19} strokeWidth={2.2} />
            </div>
            <div className="min-w-0">
               <p className="break-words text-sm font-extrabold tracking-tight text-foreground">{copy.pageTitle}</p>
              <p className="mt-0.5 break-words text-[11px] font-medium text-muted-foreground">{copy.pageSubtitle}</p>
            </div>
          </div>
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setLanguage(language === "ar" ? "en" : "ar")}
              aria-label={copy.switchLanguage}
              data-testid="button-doctor-language"
              className="min-h-10 rounded-xl border border-border bg-card px-3 text-sm font-extrabold text-foreground transition-colors hover:bg-muted"
            >
              {language === "ar" ? copy.switchToEnglish : copy.switchToArabic}
            </button>
            <div className="flex max-w-full items-center gap-2 rounded-full border border-border bg-card px-3 py-2 text-xs font-semibold text-muted-foreground" data-testid="status-private-learning">
              <ShieldCheck size={15} className="text-[hsl(var(--doctor-teal))]" />
              {copy.privateSpace}
            </div>
          </div>
        </header>

        <div className="mt-5 grid items-start gap-5 lg:grid-cols-[250px_minmax(0,1fr)]">
          <aside className="rounded-[1.6rem] border border-border bg-card p-3 sm:p-4 lg:sticky lg:top-5" data-testid="doctor-dashboard-navigation">
            <div className="mb-3 hidden items-center gap-3 rounded-2xl bg-[hsl(var(--doctor-teal)/.07)] p-3 lg:flex">
              <div className="grid h-10 w-10 place-items-center rounded-xl bg-[hsl(var(--doctor-teal))] text-white">
                <Stethoscope size={19} />
              </div>
              <div>
                <p className="text-sm font-extrabold text-foreground">{copy.sidebarDoctor}</p>
                <p className="mt-0.5 text-[11px] font-semibold text-muted-foreground">{copy.privateSpace}</p>
              </div>
            </div>
            <nav aria-label={copy.navLabel} className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:pb-0">
              {doctorViews.map(({ id, labelKey, icon: Icon }) => {
                const selected = activeView === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => navigateDoctorView(id)}
                    aria-current={selected ? "page" : undefined}
                    data-testid={`doctor-nav-${id}`}
                    className={`inline-flex min-h-11 max-w-[78vw] shrink-0 items-center gap-2 rounded-xl px-3 text-sm font-bold transition-colors lg:max-w-none lg:w-full ${selected ? "bg-[hsl(var(--doctor-teal))] text-white" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}
                  >
                    <Icon size={17} aria-hidden="true" />
                    <span className="break-words">{copy[labelKey]}</span>
                  </button>
                );
              })}
            </nav>
          </aside>

          <div className="min-w-0 space-y-6">
            {activeView === "dashboard" && (
              <section className="space-y-5" data-testid="doctor-dashboard-home">
                <div
                  className="relative overflow-hidden rounded-[1.5rem] px-5 py-7 text-white shadow-sm sm:rounded-[2rem] sm:px-9 sm:py-10"
                  style={{ background: "linear-gradient(125deg, hsl(164 32% 19%), hsl(164 32% 29%) 58%, hsl(168 36% 37%))" }}
                >
                  <div className="pointer-events-none absolute -left-16 -top-24 h-72 w-72 rounded-full border border-white/10" aria-hidden="true">
                    <div className="absolute inset-8 rounded-full border border-white/10" />
                    <div className="absolute inset-16 rounded-full border border-white/10" />
                  </div>
                  <div className="relative max-w-2xl">
                    <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-bold">
                      <Stethoscope size={15} /> {copy.dashboardBadge}
                    </span>
                    <h1 className="mt-5 break-words text-3xl font-black leading-tight sm:text-4xl">{copy.dashboardTitle}</h1>
                    <p className="mt-3 max-w-xl break-words text-sm leading-7 text-white/80 sm:text-base">
                      {copy.dashboardDescription}
                    </p>
                    <button
                      type="button"
                      onClick={() => navigateDoctorView("curriculum")}
                      data-testid="button-dashboard-curriculum"
                      className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-xl bg-[hsl(var(--doctor-lime))] px-4 text-sm font-extrabold text-[hsl(164_32%_18%)] transition-transform hover:-translate-y-0.5"
                    >
                      {copy.dashboardCurriculum} <DirectionArrow size={16} />
                    </button>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  <article className="rounded-2xl border border-border bg-card p-4">
                    <p className="text-xs font-bold text-muted-foreground">{copy.completedLessons}</p>
                    <p className="mt-2 text-2xl font-black text-foreground">{completedCount}<span className="ms-1 text-sm font-semibold text-muted-foreground">/ {totalLessons}</span></p>
                  </article>
                  <article className="rounded-2xl border border-border bg-card p-4">
                    <p className="text-xs font-bold text-muted-foreground">{copy.quizAttempts}</p>
                    <p className="mt-2 text-2xl font-black text-foreground">{quizHistory.length}</p>
                  </article>
                  <article className="rounded-2xl border border-border bg-card p-4">
                    <p className="text-xs font-bold text-muted-foreground">{copy.averageScore}</p>
                    <p className="mt-2 text-2xl font-black text-foreground">{averageQuizPercent === null ? "—" : `${averageQuizPercent}%`}</p>
                  </article>
                  <article className="rounded-2xl border border-border bg-card p-4">
                    <p className="text-xs font-bold text-muted-foreground">{copy.currentProgress}</p>
                    <p className="mt-2 text-2xl font-black text-foreground">{completionPercent}%</p>
                  </article>
                </div>

                <div className="grid gap-4 xl:grid-cols-2">
                  <article className="rounded-[1.6rem] border border-border bg-card p-5 sm:p-6">
                    <div className="flex items-start gap-3">
                      <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[hsl(var(--doctor-teal)/.09)] text-[hsl(var(--doctor-teal))]"><BookOpen size={19} /></div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-muted-foreground">{copy.resumeLabel}</p>
                  <h2 className="mt-1 break-words text-lg font-extrabold text-foreground">{currentLesson ? lessonTitle(currentLesson) : copy.startFirstLesson}</h2>
                        <p className="mt-2 line-clamp-2 text-sm leading-6 text-muted-foreground">{currentLesson ? lessonSummary(currentLesson) : copy.openCurriculum}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => currentLesson && selectLesson(currentLesson.id)}
                      data-testid="button-dashboard-resume-lesson"
                      className="mt-5 inline-flex min-h-10 items-center gap-2 rounded-xl bg-[hsl(var(--doctor-teal))] px-4 text-sm font-bold text-white"
                    >
                      {copy.resumeLesson} <DirectionArrow size={15} />
                    </button>
                  </article>
                  <article className="rounded-[1.6rem] border border-border bg-card p-5 sm:p-6">
                    <div className="flex items-start gap-3">
                      <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[hsl(var(--doctor-lime)/.28)] text-[hsl(var(--doctor-teal))]"><ClipboardCheck size={19} /></div>
                      <div>
                        <p className="text-xs font-bold text-muted-foreground">{copy.quickReview}</p>
                        <h2 className="mt-1 text-lg font-extrabold text-foreground">{copy.yourQuizzes}</h2>
                        <p className="mt-2 text-sm leading-6 text-muted-foreground">{copy.quizOverview}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigateDoctorView("tests")}
                      data-testid="button-dashboard-tests"
                      className="mt-5 inline-flex min-h-10 items-center gap-2 rounded-xl border border-border px-4 text-sm font-bold text-foreground hover:bg-muted"
                    >
                      {copy.showQuizzes} <DirectionArrow size={15} />
                    </button>
                  </article>
                </div>
              </section>
            )}

            {activeView === "notes" && (
              <section className="space-y-4" data-testid="doctor-notes-page">
                <header className="rounded-[1.6rem] border border-border bg-card p-5 sm:p-7">
                  <p className="text-xs font-extrabold tracking-wider text-[hsl(var(--doctor-teal))]">{copy.notesEyebrow}</p>
                  <h1 className="mt-2 text-2xl font-black text-foreground">{copy.notesTitle}</h1>
                  <p className="mt-2 text-sm leading-7 text-muted-foreground">{copy.notesDescription}</p>
                </header>
                <div className="grid gap-3 xl:grid-cols-2">
                  {lessonIndex.map((lesson) => {
                    const module = portal.course.modules.find((item) => item.lessons.some((entry) => entry.id === lesson.id));
                    return (
                      <article key={lesson.id} className="flex flex-col justify-between gap-4 rounded-2xl border border-border bg-card p-4 sm:flex-row sm:items-center sm:p-5">
                        <div className="min-w-0">
                          <p className="text-[11px] font-bold text-[hsl(var(--doctor-teal))]">{module ? moduleTitle(module) : ""}</p>
                          <h2 className="mt-1 text-base font-extrabold text-foreground">{lessonTitle(lesson)}</h2>
                          <p className="mt-1 line-clamp-2 text-xs leading-6 text-muted-foreground">{lessonSummary(lesson)}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => downloadLessonNotes(lesson, language)}
                          data-testid={`button-notes-download-${lesson.id}`}
                          className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-xl border border-border px-3 text-xs font-bold text-foreground hover:bg-muted"
                        >
                          <FileDown size={15} /> {copy.downloadNotes}
                        </button>
                      </article>
                    );
                  })}
                </div>
              </section>
            )}

            {activeView === "tests" && (
              <section className="space-y-4" data-testid="doctor-tests-page">
                <header className="rounded-[1.6rem] border border-border bg-card p-5 sm:p-7">
                  <p className="text-xs font-extrabold tracking-wider text-[hsl(var(--doctor-teal))]">{copy.testsEyebrow}</p>
                  <h1 className="mt-2 text-2xl font-black text-foreground">{copy.testsTitle}</h1>
                  <p className="mt-2 text-sm leading-7 text-muted-foreground">{copy.testsDescription}</p>
                </header>
                <div className="space-y-3">
                  {lessonIndex.map((lesson) => {
                    const attempts = quizResults.filter((result) => result.lessonId === lesson.id);
                    const latest = attempts[attempts.length - 1];
                    return (
                      <article key={lesson.id} className="flex flex-col justify-between gap-4 rounded-2xl border border-border bg-card p-4 sm:flex-row sm:items-center sm:p-5">
                        <div>
                          <h2 className="break-words font-extrabold text-foreground">{lessonTitle(lesson)}</h2>
                          <p className="mt-1 text-xs text-muted-foreground">
                            {lesson.questions.length} {copy.questions} · {latest
                              ? `${copy.lastScore} ${latest.score} ${language === "en" ? "of" : "من"} ${latest.total}`
                              : copy.notAttempted}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => openLessonQuiz(lesson.id)}
                          data-testid={`button-open-quiz-${lesson.id}`}
                          className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-[hsl(var(--doctor-teal))] px-4 text-xs font-bold text-white"
                        >
                          {copy.startQuiz} <DirectionArrow size={15} />
                        </button>
                      </article>
                    );
                  })}
                </div>
              </section>
            )}

            {activeView === "progress" && (
              <section className="space-y-4" data-testid="doctor-progress-page">
                <header className="rounded-[1.6rem] border border-border bg-card p-5 sm:p-7">
                  <p className="text-xs font-extrabold tracking-wider text-[hsl(var(--doctor-teal))]">{copy.progressEyebrow}</p>
                  <h1 className="mt-2 text-2xl font-black text-foreground">{copy.progressTitle}</h1>
                  <p className="mt-2 text-sm leading-7 text-muted-foreground">{copy.progressDescription}</p>
                </header>
                <div className="grid gap-3 sm:grid-cols-3">
                  <article className="rounded-2xl border border-border bg-card p-4"><p className="text-xs font-bold text-muted-foreground">{copy.completedLessons}</p><p className="mt-2 text-2xl font-black text-foreground">{completedCount} / {totalLessons}</p></article>
                  <article className="rounded-2xl border border-border bg-card p-4"><p className="text-xs font-bold text-muted-foreground">{copy.quizAttempts}</p><p className="mt-2 text-2xl font-black text-foreground">{quizHistory.length}</p></article>
                  <article className="rounded-2xl border border-border bg-card p-4"><p className="text-xs font-bold text-muted-foreground">{copy.averageScore}</p><p className="mt-2 text-2xl font-black text-foreground">{averageQuizPercent === null ? copy.noResults : `${averageQuizPercent}%`}</p></article>
                </div>
                <div className="space-y-3">
                  {portal.course.modules.map((module) => {
                    const done = module.lessons.filter((lesson) => completedIds.includes(lesson.id)).length;
                    const percent = module.lessons.length ? Math.round((done / module.lessons.length) * 100) : 0;
                    return (
                      <article key={module.id} className="rounded-2xl border border-border bg-card p-4 sm:p-5">
                        <div className="flex items-center justify-between gap-3">
                          <h2 className="font-extrabold text-foreground">{moduleTitle(module)}</h2>
                          <span className="text-xs font-bold text-muted-foreground">{done} / {module.lessons.length} {copy.completed}</span>
                        </div>
                        <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label={`إنجاز ${module.title}`} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
                          <div className="h-full rounded-full bg-[hsl(var(--doctor-teal))] transition-all" style={{ width: `${percent}%` }} />
                        </div>
                      </article>
                    );
                  })}
                </div>
                <section
                  className="space-y-3 rounded-[1.6rem] border border-border bg-card p-4 sm:p-5"
                  data-testid="doctor-medical-results-history"
                >
                  <header>
                    <h2 className="text-lg font-extrabold text-foreground">{copy.resultsHistoryTitle}</h2>
                    <p className="mt-1 text-sm leading-6 text-muted-foreground">{copy.resultsHistoryDescription}</p>
                  </header>
                  {quizHistory.length === 0 ? (
                    <p className="rounded-xl bg-muted/60 p-4 text-sm leading-6 text-muted-foreground">
                      {copy.noSavedResults}
                    </p>
                  ) : (
                    <ol className="space-y-2">
                      {quizHistory.map((attempt) => {
                        const lesson = lessonIndex.find((item) => item.id === attempt.lessonId);
                        const percent = attempt.total
                          ? Math.round((attempt.score / attempt.total) * 100)
                          : 0;
                        return (
                          <li
                            key={attempt.attemptId}
                            className="flex flex-col justify-between gap-2 rounded-xl border border-border bg-background p-3 sm:flex-row sm:items-center"
                          >
                            <div className="min-w-0">
                              <p className="break-words font-bold text-foreground">
                                {lesson ? lessonTitle(lesson) : attempt.lessonId}
                              </p>
                              <p className="mt-1 text-xs text-muted-foreground">
                                {copy.attemptLabel} · {formatAttemptDate(attempt.attemptedAt)}
                              </p>
                            </div>
                            <span className="shrink-0 text-sm font-black text-[hsl(var(--doctor-teal))]">
                              {copy.scoreLabel}: {attempt.score} / {attempt.total} · {percent}%
                            </span>
                          </li>
                        );
                      })}
                    </ol>
                  )}
                </section>
              </section>
            )}

            {(activeView === "curriculum" || activeView === "course-lessons") && (
              <>
        <section className="relative mt-5 overflow-hidden rounded-[2rem] px-6 py-8 text-white sm:px-10 sm:py-10"
          style={{ background: "linear-gradient(122deg, hsl(164 32% 24%), hsl(168 36% 35%) 58%, hsl(177 31% 40%))" }}
          data-testid="content-course-overview">
          <div className="pointer-events-none absolute -left-16 -top-28 h-80 w-80 rounded-full border border-white/10" aria-hidden="true">
            <div className="absolute inset-7 rounded-full border border-white/10" />
            <div className="absolute inset-14 rounded-full border border-white/10" />
          </div>
          <div className="relative z-10 max-w-3xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-bold text-white/90">
              <GraduationCap size={15} /> {activeView === "course-lessons" ? copy.courseLessonsBadge : copy.courseBadge}
            </div>
            <h2 className="mt-5 text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl" data-testid="text-course-title">
              {activeView === "course-lessons"
                ? copy.courseLessonsTitle
                : language === "en"
                  ? doctorPortalEnglish.course.title
                  : portal.course.title}
            </h2>
            <p className="mt-3 max-w-2xl text-sm leading-7 text-white/75 sm:text-base">
              {activeView === "course-lessons"
                ? copy.courseLessonsDescription
                : language === "en"
                  ? doctorPortalEnglish.course.description
                  : portal.course.description}
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3 text-sm">
              <span className="inline-flex items-center gap-2 text-white/85" data-testid="text-progress-summary">
                <CheckCircle2 size={17} />
                {language === "en"
                  ? `${completedCount} of ${totalLessons} lessons completed`
                  : `${completedCount} من ${totalLessons} دروس مكتملة`}
              </span>
              <span className="text-white/55">{completionPercent}% {copy.pathPercent}</span>
            </div>
            <div className="mt-3 h-1.5 max-w-md overflow-hidden rounded-full bg-white/15" role="progressbar"
              aria-label={copy.progressBarLabel} aria-valuenow={completionPercent} aria-valuemin={0} aria-valuemax={100}
              data-testid="progress-course">
              <div className="h-full rounded-full bg-[hsl(var(--doctor-lime))] transition-all duration-500"
                style={{ width: `${completionPercent}%` }} />
            </div>
          </div>
          <div className="pointer-events-none absolute bottom-7 left-10 hidden h-24 w-24 items-center justify-center rounded-full border border-white/20 text-5xl font-light text-white/35 lg:flex" aria-hidden="true">
            <span className="absolute h-12 w-px bg-white/35" /><span className="absolute h-px w-12 bg-white/35" />
          </div>
          <div className="absolute bottom-0 left-0 right-0 h-px bg-gradient-to-l from-transparent via-white/30 to-transparent" />
        </section>

        <div className="mt-6 grid items-start gap-6 lg:grid-cols-[300px_minmax(0,1fr)]">
          <aside className="rounded-[1.7rem] border border-border bg-card p-4 sm:p-5" data-testid="content-course-outline">
            <div className="flex items-end justify-between gap-2 px-1 pb-4">
              <div>
              <p className="text-[11px] font-extrabold tracking-[.12em] text-[hsl(var(--doctor-teal))]">{copy.learningMap}</p>
              <h2 className="mt-1 text-lg font-extrabold text-foreground">{copy.whereToStart}</h2>
              </div>
            <span className="pb-1 text-xs font-semibold text-muted-foreground">{totalLessons} {copy.lessons}</span>
            </div>
            <div className="space-y-2">
              {visibleModules.map((module, moduleIndex) => {
                const open = expandedModules[module.id] ?? moduleIndex === 0;
                const moduleDone = module.lessons.filter((lesson) => completedIds.includes(lesson.id)).length;
                return (
                  <section key={module.id} className="overflow-hidden rounded-2xl border border-border/80" data-testid={`module-${module.id}`}>
                    <button type="button" onClick={() => setExpandedModules((previous) => ({ ...previous, [module.id]: !open }))}
                      aria-expanded={open} data-testid={`button-toggle-module-${module.id}`}
                          className={`flex w-full items-center justify-between gap-3 px-3.5 py-3 transition-colors hover:bg-muted/60 ${language === "en" ? "text-left" : "text-right"}`}>
                      <span className="flex min-w-0 items-center gap-3">
                        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-[hsl(var(--doctor-teal)/.09)] text-xs font-extrabold text-[hsl(var(--doctor-teal))]">{String(moduleIndex + 1).padStart(2, "0")}</span>
                        <span className="min-w-0">
              <span className="block break-words text-sm font-bold text-foreground">{moduleTitle(module)}</span>
                          <span className="mt-0.5 block text-[11px] text-muted-foreground">{moduleDone}/{module.lessons.length} {copy.completed}</span>
                        </span>
                      </span>
                      <ChevronDown size={16} className={`shrink-0 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} />
                    </button>
                    {open && (
                      <div className="space-y-1 px-2 pb-2">
                        {module.lessons.map((lesson, lessonIndex) => {
                          const selected = lesson.id === currentLesson?.id;
                          const isDone = completedIds.includes(lesson.id);
                          return (
                            <button key={lesson.id} type="button" onClick={() => selectLesson(lesson.id)}
                              aria-current={selected ? "page" : undefined} data-testid={`button-select-lesson-${lesson.id}`}
                              className={`flex w-full items-start gap-2.5 rounded-xl px-2.5 py-2.5 transition-colors ${language === "en" ? "text-left" : "text-right"} ${selected ? "bg-[hsl(var(--doctor-teal)/.1)]" : "hover:bg-muted/70"}`}>
                              <span className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border text-[10px] ${isDone ? "border-[hsl(var(--doctor-teal))] bg-[hsl(var(--doctor-teal))] text-white" : selected ? "border-[hsl(var(--doctor-teal))] text-[hsl(var(--doctor-teal))]" : "border-border text-muted-foreground"}`}>
                                {isDone ? <Check size={12} /> : lessonIndex + 1}
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className={`block break-words text-xs font-bold leading-5 ${selected ? "text-[hsl(var(--doctor-teal))]" : "text-foreground"}`}>{lessonTitle(lesson)}</span>
                                <span className="mt-0.5 flex items-center gap-1 text-[10px] text-muted-foreground"><Clock3 size={11} /> {lesson.estimatedMinutes} {copy.minutes}</span>
                              </span>
                              {selected && <ChevronLeft size={15} className="mt-1 shrink-0 text-[hsl(var(--doctor-teal))]" />}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </section>
                );
              })}
            </div>
            <div className="mt-4 rounded-2xl bg-muted/60 p-4" data-testid="content-learning-note">
              <div className="flex items-center gap-2 text-xs font-extrabold text-foreground"><ShieldCheck size={15} className="text-[hsl(var(--doctor-teal))]" /> {copy.safeSpace}</div>
              <p className="mt-2 text-xs leading-6 text-muted-foreground">{copy.takeYourTime}</p>
            </div>
          </aside>

          <div id="doctor-lesson-content" className="min-w-0 scroll-mt-4">
            {currentLesson ? (
              <>
                <article className="rounded-[1.7rem] border border-border bg-card p-5 sm:p-8" data-testid={`content-lesson-${currentLesson.id}`}>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="inline-flex items-center gap-2 rounded-full bg-[hsl(var(--doctor-teal)/.09)] px-3 py-1.5 text-xs font-bold text-[hsl(var(--doctor-teal))]">
                      <BookOpen size={14} /> {activeModule ? moduleTitle(activeModule) : ""}
                    </span>
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground"><Clock3 size={14} /> {currentLesson.estimatedMinutes} {copy.minutes}</span>
                      <button
                        type="button"
                        onClick={() => downloadLessonNotes(currentLesson, language)}
                        aria-label={`${copy.downloadLessonAria} ${lessonTitle(currentLesson)}`}
                        data-testid={`button-download-notes-${currentLesson.id}`}
                        className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-border bg-background px-3 text-xs font-bold text-foreground transition-colors hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[hsl(var(--doctor-teal))]"
                      >
                        <FileDown size={15} /> {currentLesson.id === "cell-membrane-lesson-02" ? copy.downloadCourseFile : copy.downloadNotes}
                      </button>
                    </div>
                  </div>
                  <h2 className="mt-5 break-words text-2xl font-extrabold leading-tight tracking-tight text-foreground sm:text-3xl" data-testid={`text-lesson-title-${currentLesson.id}`}>{lessonTitle(currentLesson)}</h2>
                  <p className="mt-3 max-w-3xl text-sm leading-7 text-muted-foreground" data-testid={`text-lesson-summary-${currentLesson.id}`}>{lessonSummary(currentLesson)}</p>
                  <DoctorPortalIllustration lessonId={currentLesson.id} language={language} />
                  <div className="my-7 h-px bg-border" />
                  <div className="space-y-7">
                    {lessonSections(currentLesson).map((section, index) => (
                      <section key={`${section.heading}-${index}`} data-testid={`content-lesson-section-${currentLesson.id}-${index}`}>
                        <h3 className="flex items-center gap-3 text-lg font-extrabold text-foreground">
                          <span className="h-6 w-1 rounded-full bg-[hsl(var(--doctor-teal))]" />
                          {section.heading}
                        </h3>
                        <p className="mt-3 whitespace-pre-line break-words text-[15px] leading-8 text-foreground/80">{section.body}</p>
                      </section>
                    ))}
                  </div>
                  {currentLesson.references.length > 0 && (
                    <section className="mt-8 rounded-2xl bg-muted/55 p-4 sm:p-5" data-testid={`content-references-${currentLesson.id}`}>
                      <div className="flex items-center gap-2 text-sm font-extrabold text-foreground"><FileText size={16} className="text-[hsl(var(--doctor-teal))]" /> {copy.references}</div>
                      <ul className="mt-3 space-y-2">
                        {currentLesson.references.map((reference, index) => (
                          <li key={`${reference.url}-${index}`}>
                            <a href={reference.url} target="_blank" rel="noopener noreferrer"
                              data-testid={`link-reference-${currentLesson.id}-${index}`}
                              className="group inline-flex items-start gap-2 text-sm font-semibold leading-6 text-[hsl(var(--doctor-teal))] hover:underline">
                              <ExternalLink size={14} className="mt-1 shrink-0" />
                              <span className="min-w-0 break-words">{reference.title}<span className="mt-0.5 block break-words text-[11px] font-medium text-muted-foreground">{copy.license}: {language === "en" ? "External CC BY-NC-SA 4.0 reference; linked for reading only. Text and images are not republished." : reference.license}</span></span>
                            </a>
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}
                  <div className="mt-8 flex flex-col justify-between gap-4 border-t border-border pt-5 sm:flex-row sm:items-center">
                    <div>
                      <p className="text-sm font-bold text-foreground">{copy.lessonCompleteQuestion}</p>
                      <p className="mt-1 text-xs text-muted-foreground">{copy.progressUpdate}</p>
                    </div>
                    <button type="button" onClick={() => saveCompletion(!completedIds.includes(currentLesson.id))}
                      disabled={updateProgress.isPending} data-testid={`button-toggle-completion-${currentLesson.id}`}
                      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold transition-transform hover:-translate-y-0.5 disabled:cursor-wait disabled:opacity-60 ${completedIds.includes(currentLesson.id) ? "border border-[hsl(var(--doctor-teal)/.28)] bg-[hsl(var(--doctor-teal)/.08)] text-[hsl(var(--doctor-teal))]" : "bg-[hsl(var(--doctor-teal))] text-white"}`}>
                      {updateProgress.isPending ? <RefreshCw size={16} className="animate-spin" /> : <CheckCircle2 size={17} />}
                      {completedIds.includes(currentLesson.id) ? copy.undoComplete : copy.markComplete}
                    </button>
                  </div>
                  {updateProgress.isError && <p role="status" className="mt-3 text-xs font-semibold text-destructive" data-testid="status-progress-error">{copy.progressSaveError}</p>}
                  {updateProgress.isSuccess && <p role="status" className="mt-3 text-xs font-semibold text-[hsl(var(--doctor-teal))]" data-testid="status-progress-saved">{copy.progressSaved}</p>}
                </article>

                {currentLesson.questions.length > 0 && (
                  <section id="doctor-quiz" className="mt-5 scroll-mt-5 rounded-[1.7rem] border border-border bg-card p-5 sm:p-8" data-testid={`content-quiz-${currentLesson.id}`}>
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-[11px] font-extrabold tracking-[.12em] text-[hsl(var(--doctor-teal))]">{copy.quizSection}</p>
                        <h2 className="mt-1 text-xl font-extrabold text-foreground">{copy.reviewQuestions}</h2>
                        <p className="mt-2 text-sm leading-6 text-muted-foreground">{copy.quizDirections}</p>
                      </div>
                      <span className="rounded-full bg-muted px-3 py-1.5 text-xs font-bold text-muted-foreground" data-testid="status-quiz-answered">
                        {answeredCount} / {currentLesson.questions.length} {copy.answered}
                      </span>
                    </div>
                    {currentLesson.questions.map((question, questionIndex) => {
                      const graded = currentQuizOutcome?.results.find((result) => result.questionId === question.id);
                      const translatedQuestion = questionTranslation(currentLesson.id, question.id);
                      return (
                        <fieldset key={question.id} className="mt-6 border-t border-border pt-5" data-testid={`content-question-${question.id}`}>
                          <legend className={`mb-3 text-sm font-extrabold leading-7 text-foreground ${language === "en" ? "text-left" : "text-right"}`}>
                            <span className="me-2 text-[hsl(var(--doctor-teal))]">{String(questionIndex + 1).padStart(2, "0")}</span>{translatedQuestion?.prompt ?? question.prompt}
                          </legend>
                          <div className="grid gap-2 sm:grid-cols-2">
                            {(translatedQuestion?.options ?? question.options).map((option, optionIndex) => {
                              const selected = answers[question.id] === optionIndex;
                              const isCorrect = graded?.correctOptionIndex === optionIndex;
                              const isIncorrectSelected = graded?.selectedOptionIndex === optionIndex && !graded.isCorrect;
                              return (
                                <label key={`${question.id}-${optionIndex}`}
                                  className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-3 text-sm leading-6 transition-colors ${graded && isCorrect ? "border-emerald-600/40 bg-emerald-600/10" : graded && isIncorrectSelected ? "border-rose-500/40 bg-rose-500/10" : selected ? "border-[hsl(var(--doctor-teal))] bg-[hsl(var(--doctor-teal)/.08)]" : "border-border hover:bg-muted/60"}`}>
                                  <input type="radio" name={`answer-${question.id}`} value={optionIndex}
                                    checked={selected} disabled={Boolean(currentQuizOutcome) || submitQuiz.isPending}
                                    onChange={() => setAnswers((previous) => ({ ...previous, [question.id]: optionIndex }))}
                                    data-testid={`input-answer-${question.id}-${optionIndex}`}
                                    className="h-4 w-4 accent-[hsl(var(--doctor-teal))]" />
                                  <span className="flex-1 text-foreground">{option}</span>
                                  {graded && isCorrect && <CheckCircle2 size={16} className="text-emerald-700" />}
                                </label>
                              );
                            })}
                          </div>
                          {graded && <p className="mt-3 rounded-xl bg-muted/60 px-4 py-3 text-sm leading-7 text-foreground/80" data-testid={`text-explanation-${question.id}`}>{translatedQuestion?.explanation ?? graded.explanation}</p>}
                        </fieldset>
                      );
                    })}
                    <div className="mt-6 flex flex-col gap-3 border-t border-border pt-5 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        {currentQuizOutcome ? (
                          <p className="text-sm font-extrabold text-[hsl(var(--doctor-teal))]" data-testid="status-quiz-result">
                            {copy.result}: {currentQuizOutcome.score} {language === "en" ? "of" : "من"} {currentQuizOutcome.total}
                          </p>
                        ) : latestResult ? (
                          <p className="text-xs font-semibold text-muted-foreground" data-testid="status-previous-quiz-result">
                            {copy.previousAttempt}: {latestResult.score} {language === "en" ? "of" : "من"} {latestResult.total}
                          </p>
                        ) : (
                          <p className="text-xs text-muted-foreground">{copy.correctAnswersAfterSubmit}</p>
                        )}
                      </div>
                      {currentQuizOutcome ? (
                        <button type="button" onClick={() => { setQuizOutcome(null); setAnswers({}); }}
                          data-testid={`button-retake-quiz-${currentLesson.id}`}
                          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-border px-4 text-sm font-bold text-foreground transition-colors hover:bg-muted">
                          <RefreshCw size={15} /> {copy.retake}
                        </button>
                      ) : (
                        <button type="button" onClick={handleSubmitQuiz}
                          disabled={answeredCount !== currentLesson.questions.length || submitQuiz.isPending}
                          data-testid={`button-submit-quiz-${currentLesson.id}`}
                          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[hsl(var(--doctor-teal))] px-5 text-sm font-bold text-white transition-transform hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-45">
                          {submitQuiz.isPending ? <RefreshCw size={16} className="animate-spin" /> : <DirectionArrow size={16} />}
                          {submitQuiz.isPending ? copy.grading : copy.submitAnswers}
                        </button>
                      )}
                    </div>
                    {submitQuiz.isError && <p role="status" className="mt-3 text-xs font-semibold text-destructive" data-testid="status-quiz-error">{copy.quizError}</p>}
                    {submitQuiz.isSuccess && currentQuizOutcome && <p role="status" className="sr-only" data-testid="status-quiz-saved">{copy.quizSaved}</p>}
                  </section>
                )}
              </>
            ) : (
              <div className="rounded-[1.7rem] border border-dashed border-border bg-card p-10 text-center" data-testid="content-no-lessons">
                <BookOpen className="mx-auto text-[hsl(var(--doctor-teal))]" size={26} />
                <p className="mt-3 text-sm font-bold text-foreground">{copy.noLessons}</p>
              </div>
            )}
          </div>
        </div>
              </>
            )}
          </div>
        </div>

        <footer className="mt-7 rounded-2xl border border-[hsl(var(--doctor-teal)/.18)] bg-[hsl(var(--doctor-teal)/.055)] px-5 py-4 sm:flex sm:items-center sm:justify-between sm:gap-5" data-testid="content-study-disclaimer">
          <div className="flex items-start gap-3">
            <ShieldCheck size={19} className="mt-0.5 shrink-0 text-[hsl(var(--doctor-teal))]" />
            <div>
              <p className="text-sm font-extrabold text-foreground">{copy.disclaimerTitle}</p>
              <p className="mt-1 text-xs leading-6 text-muted-foreground">{copy.disclaimer}</p>
            </div>
          </div>
          <p className="mt-3 text-[11px] font-semibold text-muted-foreground sm:mt-0" data-testid="text-welcome-name">
             {language === "en" ? "Welcome, Dr. Hana" : "أهلاً بكِ، دكتورة هنا"}
          </p>
        </footer>
      </div>
      <DialogPrimitive.Root open={welcomeOpen} onOpenChange={setWelcomeOpen}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay
            className="fixed inset-0 z-[110] bg-slate-950/55 backdrop-blur-md data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:fade-in-0 data-[state=closed]:fade-out-0"
            data-testid="doctor-welcome-backdrop"
          />
          <DialogPrimitive.Content
            className="fixed left-1/2 top-1/2 z-[111] w-[calc(100vw-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-[2rem] border border-white/20 p-0 text-white shadow-[0_30px_100px_-24px_rgba(0,0,0,.65)] focus:outline-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:fade-in-0 data-[state=closed]:fade-out-0 data-[state=open]:zoom-in-95 data-[state=closed]:zoom-out-95"
            style={doctorThemeStyle}
            aria-describedby="doctor-login-welcome-description"
            data-testid="dialog-doctor-login-welcome"
            dir={direction}
            lang={language}
          >
            <div className="relative overflow-hidden bg-gradient-to-br from-[hsl(164_32%_18%)] via-[hsl(164_32%_27%)] to-[hsl(168_36%_37%)] px-6 py-8 sm:px-10 sm:py-10">
              <div className="pointer-events-none absolute -left-16 -top-20 h-56 w-56 rounded-full border border-white/10" aria-hidden="true">
                <div className="absolute inset-7 rounded-full border border-white/10" />
                <div className="absolute inset-14 rounded-full border border-white/10" />
              </div>
              <DialogPrimitive.Close asChild>
                <button
                  type="button"
                  aria-label={copy.closeWelcome}
                  className="absolute left-4 top-4 z-10 grid h-10 w-10 place-items-center rounded-full border border-white/20 bg-white/10 text-white/90 transition-colors hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  <X size={18} />
                </button>
              </DialogPrimitive.Close>
              <div className="relative text-center">
                <div className="mx-auto grid h-16 w-16 place-items-center rounded-[1.4rem] border border-white/20 bg-white/10 text-[hsl(var(--doctor-lime))] shadow-inner">
                  <BookOpen size={29} strokeWidth={1.7} aria-hidden="true" />
                </div>
                <p className="mt-5 text-xs font-extrabold tracking-[.18em] text-[hsl(var(--doctor-lime))]">
                  {copy.welcomeEyebrow}
                </p>
                <DialogPrimitive.Title className="mt-3 text-3xl font-black tracking-tight sm:text-4xl">
                  {copy.welcomeTitle}
                </DialogPrimitive.Title>
                <DialogPrimitive.Description
                  id="doctor-login-welcome-description"
                  className="mx-auto mt-4 max-w-sm text-sm leading-7 text-white/80 sm:text-base"
                >
                  {copy.welcomeDescription}
                </DialogPrimitive.Description>
                <DialogPrimitive.Close asChild>
                  <button
                    type="button"
                    data-testid="button-enter-doctor-portal"
                    className="mt-7 inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[hsl(var(--doctor-lime))] px-6 text-sm font-extrabold text-[hsl(164_32%_18%)] transition-transform hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                  >
                    {copy.enterPortal} <DirectionArrow size={17} />
                  </button>
                </DialogPrimitive.Close>
              </div>
            </div>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </main>
  );
}
