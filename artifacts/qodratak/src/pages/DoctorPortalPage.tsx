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
  ArrowLeft,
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

const doctorViews = [
  { id: "dashboard", label: "لوحة التحكم", icon: House },
  { id: "curriculum", label: "المقررات الطبية", icon: Stethoscope },
  { id: "notes", label: "ملفات الشرح", icon: FileDown },
  { id: "tests", label: "الاختبارات", icon: ClipboardCheck },
  { id: "progress", label: "تقدمي", icon: BarChart3 },
] as const;

type DoctorView = (typeof doctorViews)[number]["id"];

function readDoctorView(search: string): DoctorView {
  const requested = new URLSearchParams(search).get("view");
  return doctorViews.some((view) => view.id === requested)
    ? (requested as DoctorView)
    : "dashboard";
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
  references: { title: string; url: string; license: string }[];
}) {
  const lines = [
    "ملف شرح تأسيسي — مساحة دكتورة هنا",
    `الدرس: ${lesson.title}`,
    "",
    lesson.summary,
    "",
    ...lesson.sections.flatMap((section) => [
      section.heading,
      section.body,
      "",
    ]),
    "للتوسع والمراجعة:",
    ...lesson.references.flatMap((reference) => [
      `- ${reference.title}`,
      `  ${reference.url}`,
      `  الترخيص: ${reference.license}`,
    ]),
    "",
    "هذه مادة تعليمية للمذاكرة، وليست تشخيصًا أو إرشادًا لعلاج المرضى.",
  ];
  const blob = new Blob([`\uFEFF${lines.join("\n")}`], {
    type: "text/plain;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `doctor-hana-${lesson.id}-notes.txt`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function DoctorPortalPage() {
  const [, setLocation] = useLocation();
  const search = useSearch();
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
    if (requestedLessonId) setActiveLessonId(requestedLessonId);
  }, [requestedLessonId]);

  const portal = portalQuery.data;
  const lessonIndex = useMemo(
    () => portal?.course.modules.flatMap((module) => module.lessons) ?? [],
    [portal],
  );
  const currentLesson =
    lessonIndex.find((lesson) => lesson.id === activeLessonId) ?? lessonIndex[0];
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
  const averageQuizPercent = quizResults.length
    ? Math.round(
        quizResults.reduce(
          (sum, result) => sum + (result.total ? (result.score / result.total) * 100 : 0),
          0,
        ) / quizResults.length,
      )
    : null;

  const navigateDoctorView = (view: DoctorView, lessonId?: string) => {
    const params = new URLSearchParams();
    if (view !== "dashboard") params.set("view", view);
    if (lessonId) params.set("lesson", lessonId);
    const query = params.toString();
    setLocation(query ? `/doctor-hana?${query}` : "/doctor-hana");
    if (lessonId) setActiveLessonId(lessonId);
  };

  const selectLesson = (lessonId: string) => {
    setActiveLessonId(lessonId);
    setAnswers({});
    setQuizOutcome(null);
    navigateDoctorView("curriculum", lessonId);
    window.setTimeout(() => {
      document.getElementById("doctor-lesson-content")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 180);
  };

  const openLessonQuiz = (lessonId: string) => {
    setAnswers({});
    setQuizOutcome(null);
    navigateDoctorView("curriculum", lessonId);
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
      <div className="doctor-portal min-h-[100dvh] px-4 py-8 sm:px-8" style={doctorThemeStyle} dir="rtl" data-testid="status-portal-loading">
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
      <main className="doctor-portal flex min-h-[100dvh] items-center justify-center px-5 py-12" style={doctorThemeStyle} dir="rtl">
        <section className="w-full max-w-lg rounded-[2rem] border border-border bg-card p-8 text-center shadow-sm sm:p-10"
          data-testid={denied ? "status-access-denied" : unavailable ? "status-service-unavailable" : "status-portal-error"}>
          <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-[hsl(var(--doctor-teal)/.1)] text-[hsl(var(--doctor-teal))]">
            {denied ? <LockKeyhole size={24} /> : <RefreshCw size={24} />}
          </div>
          <p className="mt-6 text-xs font-bold tracking-[.16em] text-[hsl(var(--doctor-teal))]">مساحة تعلّم شخصية</p>
          <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-foreground">
            {denied ? "هذه المساحة خاصة" : unavailable ? "المساحة غير مهيأة بعد" : "تعذّر تحميل مساحة التعلّم"}
          </h1>
          <p className="mx-auto mt-3 max-w-sm text-sm leading-7 text-muted-foreground" data-testid="text-portal-error">
            {denied
              ? "لا يتوفر لهذا الحساب إذن الوصول إلى هذه المساحة."
              : unavailable
                ? "خدمة التعلّم غير متاحة الآن. يمكنك المحاولة مرة أخرى بعد قليل."
                : "حدثت مشكلة مؤقتة أثناء الاتصال. لم نعرض أي محتوى دراسي."}
          </p>
          {!denied && (
            <button type="button" onClick={() => void portalQuery.refetch()}
              data-testid="button-retry-portal"
              className="mt-7 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[hsl(var(--doctor-teal))] px-5 text-sm font-bold text-white transition-transform hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[hsl(var(--doctor-teal))]">
              <RefreshCw size={16} /> إعادة المحاولة
            </button>
          )}
          <p className="mt-8 border-t border-border pt-5 text-xs leading-6 text-muted-foreground">
            هذه مساحة تعليمية خاصة، وليست أداة تشخيص أو رعاية طبية.
          </p>
        </section>
      </main>
    );
  }

  // No course text is rendered until the server has returned an authorized state.
  if (!portal) return null;

  return (
    <main className="doctor-portal min-h-[100dvh] pb-12" style={doctorThemeStyle} dir="rtl" data-testid="doctor-portal-content">
      <div className="mx-auto max-w-7xl px-4 pt-5 sm:px-7 lg:px-10">
        <header className="flex items-center justify-between gap-4 py-2">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-2xl bg-[hsl(var(--doctor-teal))] text-white">
              <BookOpen size={19} strokeWidth={2.2} />
            </div>
            <div>
               <p className="text-sm font-extrabold tracking-tight text-foreground">مساحة دكتورة هنا</p>
              <p className="mt-0.5 text-[11px] font-medium text-muted-foreground">تعلّمك يبدأ من الأساس</p>
            </div>
          </div>
          <div className="flex items-center gap-2 rounded-full border border-border bg-card px-3 py-2 text-xs font-semibold text-muted-foreground" data-testid="status-private-learning">
            <ShieldCheck size={15} className="text-[hsl(var(--doctor-teal))]" />
            مساحة خاصة
          </div>
        </header>

        <div className="mt-5 grid items-start gap-5 lg:grid-cols-[250px_minmax(0,1fr)]">
          <aside className="rounded-[1.6rem] border border-border bg-card p-3 sm:p-4 lg:sticky lg:top-5" data-testid="doctor-dashboard-navigation">
            <div className="mb-3 hidden items-center gap-3 rounded-2xl bg-[hsl(var(--doctor-teal)/.07)] p-3 lg:flex">
              <div className="grid h-10 w-10 place-items-center rounded-xl bg-[hsl(var(--doctor-teal))] text-white">
                <Stethoscope size={19} />
              </div>
              <div>
                <p className="text-sm font-extrabold text-foreground">دكتورة هنا</p>
                <p className="mt-0.5 text-[11px] font-semibold text-muted-foreground">مساحة الطب البشري</p>
              </div>
            </div>
            <nav aria-label="صفحات مساحة الطب" className="flex gap-2 overflow-x-auto lg:flex-col">
              {doctorViews.map(({ id, label, icon: Icon }) => {
                const selected = activeView === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => navigateDoctorView(id)}
                    aria-current={selected ? "page" : undefined}
                    data-testid={`doctor-nav-${id}`}
                    className={`inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl px-3 text-sm font-bold transition-colors lg:w-full ${selected ? "bg-[hsl(var(--doctor-teal))] text-white" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}
                  >
                    <Icon size={17} aria-hidden="true" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>

          <div className="min-w-0 space-y-6">
            {activeView === "dashboard" && (
              <section className="space-y-5" data-testid="doctor-dashboard-home">
                <div
                  className="relative overflow-hidden rounded-[2rem] px-6 py-8 text-white shadow-sm sm:px-9 sm:py-10"
                  style={{ background: "linear-gradient(125deg, hsl(164 32% 19%), hsl(164 32% 29%) 58%, hsl(168 36% 37%))" }}
                >
                  <div className="pointer-events-none absolute -left-16 -top-24 h-72 w-72 rounded-full border border-white/10" aria-hidden="true">
                    <div className="absolute inset-8 rounded-full border border-white/10" />
                    <div className="absolute inset-16 rounded-full border border-white/10" />
                  </div>
                  <div className="relative max-w-2xl">
                    <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-bold">
                      <Stethoscope size={15} /> لوحة دكتورة هنا
                    </span>
                    <h1 className="mt-5 text-3xl font-black leading-tight sm:text-4xl">لوحتك الطبية</h1>
                    <p className="mt-3 max-w-xl text-sm leading-7 text-white/80 sm:text-base">
                      مساحة مستقلة لمقررات الطب، ملفات الشرح، الاختبارات، ومتابعة تقدمك.
                    </p>
                    <button
                      type="button"
                      onClick={() => navigateDoctorView("curriculum")}
                      data-testid="button-dashboard-curriculum"
                      className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-xl bg-[hsl(var(--doctor-lime))] px-4 text-sm font-extrabold text-[hsl(164_32%_18%)] transition-transform hover:-translate-y-0.5"
                    >
                      متابعة المقررات <ArrowLeft size={16} />
                    </button>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  <article className="rounded-2xl border border-border bg-card p-4">
                    <p className="text-xs font-bold text-muted-foreground">الدروس المكتملة</p>
                    <p className="mt-2 text-2xl font-black text-foreground">{completedCount}<span className="ms-1 text-sm font-semibold text-muted-foreground">/ {totalLessons}</span></p>
                  </article>
                  <article className="rounded-2xl border border-border bg-card p-4">
                    <p className="text-xs font-bold text-muted-foreground">محاولات الاختبار</p>
                    <p className="mt-2 text-2xl font-black text-foreground">{quizResults.length}</p>
                  </article>
                  <article className="rounded-2xl border border-border bg-card p-4">
                    <p className="text-xs font-bold text-muted-foreground">متوسط نتائجك</p>
                    <p className="mt-2 text-2xl font-black text-foreground">{averageQuizPercent === null ? "—" : `${averageQuizPercent}%`}</p>
                  </article>
                  <article className="rounded-2xl border border-border bg-card p-4">
                    <p className="text-xs font-bold text-muted-foreground">إنجاز المسار الحالي</p>
                    <p className="mt-2 text-2xl font-black text-foreground">{completionPercent}%</p>
                  </article>
                </div>

                <div className="grid gap-4 xl:grid-cols-2">
                  <article className="rounded-[1.6rem] border border-border bg-card p-5 sm:p-6">
                    <div className="flex items-start gap-3">
                      <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[hsl(var(--doctor-teal)/.09)] text-[hsl(var(--doctor-teal))]"><BookOpen size={19} /></div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-muted-foreground">واصلي من حيث توقفتِ</p>
                        <h2 className="mt-1 text-lg font-extrabold text-foreground">{currentLesson?.title ?? "ابدئي أول درس"}</h2>
                        <p className="mt-2 line-clamp-2 text-sm leading-6 text-muted-foreground">{currentLesson?.summary ?? "افتحي المقررات الطبية لبدء رحلتك."}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => currentLesson && selectLesson(currentLesson.id)}
                      data-testid="button-dashboard-resume-lesson"
                      className="mt-5 inline-flex min-h-10 items-center gap-2 rounded-xl bg-[hsl(var(--doctor-teal))] px-4 text-sm font-bold text-white"
                    >
                      متابعة الدرس <ArrowLeft size={15} />
                    </button>
                  </article>
                  <article className="rounded-[1.6rem] border border-border bg-card p-5 sm:p-6">
                    <div className="flex items-start gap-3">
                      <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[hsl(var(--doctor-lime)/.28)] text-[hsl(var(--doctor-teal))]"><ClipboardCheck size={19} /></div>
                      <div>
                        <p className="text-xs font-bold text-muted-foreground">مراجعة سريعة</p>
                        <h2 className="mt-1 text-lg font-extrabold text-foreground">اختباراتك الطبية</h2>
                        <p className="mt-2 text-sm leading-6 text-muted-foreground">اختاري درسًا وابدئي أسئلته، وستُحفظ نتيجتك في صفحة التقدم.</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigateDoctorView("tests")}
                      data-testid="button-dashboard-tests"
                      className="mt-5 inline-flex min-h-10 items-center gap-2 rounded-xl border border-border px-4 text-sm font-bold text-foreground hover:bg-muted"
                    >
                      عرض الاختبارات <ArrowLeft size={15} />
                    </button>
                  </article>
                </div>
              </section>
            )}

            {activeView === "notes" && (
              <section className="space-y-4" data-testid="doctor-notes-page">
                <header className="rounded-[1.6rem] border border-border bg-card p-5 sm:p-7">
                  <p className="text-xs font-extrabold tracking-wider text-[hsl(var(--doctor-teal))]">مكتبة دكتورة هنا</p>
                  <h1 className="mt-2 text-2xl font-black text-foreground">ملفات الشرح</h1>
                  <p className="mt-2 text-sm leading-7 text-muted-foreground">نزّلي شرح أي درس للمراجعة دون اتصال، مع مراجع الدرس.</p>
                </header>
                <div className="grid gap-3 xl:grid-cols-2">
                  {lessonIndex.map((lesson) => {
                    const module = portal.course.modules.find((item) => item.lessons.some((entry) => entry.id === lesson.id));
                    return (
                      <article key={lesson.id} className="flex flex-col justify-between gap-4 rounded-2xl border border-border bg-card p-4 sm:flex-row sm:items-center sm:p-5">
                        <div className="min-w-0">
                          <p className="text-[11px] font-bold text-[hsl(var(--doctor-teal))]">{module?.title}</p>
                          <h2 className="mt-1 text-base font-extrabold text-foreground">{lesson.title}</h2>
                          <p className="mt-1 line-clamp-2 text-xs leading-6 text-muted-foreground">{lesson.summary}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => downloadLessonNotes(lesson)}
                          data-testid={`button-notes-download-${lesson.id}`}
                          className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-xl border border-border px-3 text-xs font-bold text-foreground hover:bg-muted"
                        >
                          <FileDown size={15} /> تنزيل الشرح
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
                  <p className="text-xs font-extrabold tracking-wider text-[hsl(var(--doctor-teal))]">تقييم الفهم</p>
                  <h1 className="mt-2 text-2xl font-black text-foreground">الاختبارات الطبية</h1>
                  <p className="mt-2 text-sm leading-7 text-muted-foreground">اختبارات قصيرة مرتبطة بكل درس. تظهر الإجابات والتفسير بعد الإرسال.</p>
                </header>
                <div className="space-y-3">
                  {lessonIndex.map((lesson) => {
                    const attempts = quizResults.filter((result) => result.lessonId === lesson.id);
                    const latest = attempts[attempts.length - 1];
                    return (
                      <article key={lesson.id} className="flex flex-col justify-between gap-4 rounded-2xl border border-border bg-card p-4 sm:flex-row sm:items-center sm:p-5">
                        <div>
                          <h2 className="font-extrabold text-foreground">{lesson.title}</h2>
                          <p className="mt-1 text-xs text-muted-foreground">{lesson.questions.length} أسئلة · {latest ? `آخر نتيجة ${latest.score} من ${latest.total}` : "لم يُجرَ بعد"}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => openLessonQuiz(lesson.id)}
                          data-testid={`button-open-quiz-${lesson.id}`}
                          className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-[hsl(var(--doctor-teal))] px-4 text-xs font-bold text-white"
                        >
                          ابدئي الاختبار <ArrowLeft size={15} />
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
                  <p className="text-xs font-extrabold tracking-wider text-[hsl(var(--doctor-teal))]">متابعة تعلّمك</p>
                  <h1 className="mt-2 text-2xl font-black text-foreground">تقدم دكتورة هنا</h1>
                  <p className="mt-2 text-sm leading-7 text-muted-foreground">ملخص محفوظ للدروس التي أنهيتِها ونتائج اختباراتك.</p>
                </header>
                <div className="grid gap-3 sm:grid-cols-3">
                  <article className="rounded-2xl border border-border bg-card p-4"><p className="text-xs font-bold text-muted-foreground">الدروس المكتملة</p><p className="mt-2 text-2xl font-black text-foreground">{completedCount} / {totalLessons}</p></article>
                  <article className="rounded-2xl border border-border bg-card p-4"><p className="text-xs font-bold text-muted-foreground">الاختبارات المنجزة</p><p className="mt-2 text-2xl font-black text-foreground">{quizResults.length}</p></article>
                  <article className="rounded-2xl border border-border bg-card p-4"><p className="text-xs font-bold text-muted-foreground">متوسط النتائج</p><p className="mt-2 text-2xl font-black text-foreground">{averageQuizPercent === null ? "لا توجد نتيجة بعد" : `${averageQuizPercent}%`}</p></article>
                </div>
                <div className="space-y-3">
                  {portal.course.modules.map((module) => {
                    const done = module.lessons.filter((lesson) => completedIds.includes(lesson.id)).length;
                    const percent = module.lessons.length ? Math.round((done / module.lessons.length) * 100) : 0;
                    return (
                      <article key={module.id} className="rounded-2xl border border-border bg-card p-4 sm:p-5">
                        <div className="flex items-center justify-between gap-3">
                          <h2 className="font-extrabold text-foreground">{module.title}</h2>
                          <span className="text-xs font-bold text-muted-foreground">{done} / {module.lessons.length}</span>
                        </div>
                        <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label={`إنجاز ${module.title}`} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
                          <div className="h-full rounded-full bg-[hsl(var(--doctor-teal))] transition-all" style={{ width: `${percent}%` }} />
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            )}

            {activeView === "curriculum" && (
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
              <GraduationCap size={15} /> الطب البشري · خطوة بخطوة
            </div>
            <h2 className="mt-5 text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl" data-testid="text-course-title">
              {portal.course.title}
            </h2>
            <p className="mt-3 max-w-2xl text-sm leading-7 text-white/75 sm:text-base">{portal.course.description}</p>
            <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3 text-sm">
              <span className="inline-flex items-center gap-2 text-white/85" data-testid="text-progress-summary">
                <CheckCircle2 size={17} /> {completedCount} من {totalLessons} دروس مكتملة
              </span>
              <span className="text-white/55">{completionPercent}% من المسار</span>
            </div>
            <div className="mt-3 h-1.5 max-w-md overflow-hidden rounded-full bg-white/15" role="progressbar"
              aria-label="نسبة إنجاز المسار" aria-valuenow={completionPercent} aria-valuemin={0} aria-valuemax={100}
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
                <p className="text-[11px] font-extrabold tracking-[.12em] text-[hsl(var(--doctor-teal))]">خريطة التعلّم</p>
                <h2 className="mt-1 text-lg font-extrabold text-foreground">من أين نبدأ؟</h2>
              </div>
              <span className="pb-1 text-xs font-semibold text-muted-foreground">{totalLessons} دروس</span>
            </div>
            <div className="space-y-2">
              {portal.course.modules.map((module, moduleIndex) => {
                const open = expandedModules[module.id] ?? moduleIndex === 0;
                const moduleDone = module.lessons.filter((lesson) => completedIds.includes(lesson.id)).length;
                return (
                  <section key={module.id} className="overflow-hidden rounded-2xl border border-border/80" data-testid={`module-${module.id}`}>
                    <button type="button" onClick={() => setExpandedModules((previous) => ({ ...previous, [module.id]: !open }))}
                      aria-expanded={open} data-testid={`button-toggle-module-${module.id}`}
                      className="flex w-full items-center justify-between gap-3 px-3.5 py-3 text-right transition-colors hover:bg-muted/60">
                      <span className="flex min-w-0 items-center gap-3">
                        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-[hsl(var(--doctor-teal)/.09)] text-xs font-extrabold text-[hsl(var(--doctor-teal))]">{String(moduleIndex + 1).padStart(2, "0")}</span>
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-bold text-foreground">{module.title}</span>
                          <span className="mt-0.5 block text-[11px] text-muted-foreground">{moduleDone}/{module.lessons.length} مكتملة</span>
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
                              className={`flex w-full items-start gap-2.5 rounded-xl px-2.5 py-2.5 text-right transition-colors ${selected ? "bg-[hsl(var(--doctor-teal)/.1)]" : "hover:bg-muted/70"}`}>
                              <span className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border text-[10px] ${isDone ? "border-[hsl(var(--doctor-teal))] bg-[hsl(var(--doctor-teal))] text-white" : selected ? "border-[hsl(var(--doctor-teal))] text-[hsl(var(--doctor-teal))]" : "border-border text-muted-foreground"}`}>
                                {isDone ? <Check size={12} /> : lessonIndex + 1}
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className={`block text-xs font-bold leading-5 ${selected ? "text-[hsl(var(--doctor-teal))]" : "text-foreground"}`}>{lesson.title}</span>
                                <span className="mt-0.5 flex items-center gap-1 text-[10px] text-muted-foreground"><Clock3 size={11} /> {lesson.estimatedMinutes} دقائق</span>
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
              <div className="flex items-center gap-2 text-xs font-extrabold text-foreground"><ShieldCheck size={15} className="text-[hsl(var(--doctor-teal))]" /> مساحة آمنة للتعلّم</div>
              <p className="mt-2 text-xs leading-6 text-muted-foreground">ابدئي من الأساس، وخذي وقتك. كل درس يبني على ما قبله.</p>
            </div>
          </aside>

          <div id="doctor-lesson-content" className="min-w-0 scroll-mt-4">
            {currentLesson ? (
              <>
                <article className="rounded-[1.7rem] border border-border bg-card p-5 sm:p-8" data-testid={`content-lesson-${currentLesson.id}`}>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="inline-flex items-center gap-2 rounded-full bg-[hsl(var(--doctor-teal)/.09)] px-3 py-1.5 text-xs font-bold text-[hsl(var(--doctor-teal))]">
                      <BookOpen size={14} /> {activeModule?.title}
                    </span>
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground"><Clock3 size={14} /> {currentLesson.estimatedMinutes} دقائق</span>
                      <button
                        type="button"
                        onClick={() => downloadLessonNotes(currentLesson)}
                        aria-label={`تحميل ملف شرح ${currentLesson.title}`}
                        data-testid={`button-download-notes-${currentLesson.id}`}
                        className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-border bg-background px-3 text-xs font-bold text-foreground transition-colors hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[hsl(var(--doctor-teal))]"
                      >
                        <FileDown size={15} /> تحميل ملف الشرح
                      </button>
                    </div>
                  </div>
                  <h2 className="mt-5 text-2xl font-extrabold leading-tight tracking-tight text-foreground sm:text-3xl" data-testid={`text-lesson-title-${currentLesson.id}`}>{currentLesson.title}</h2>
                  <p className="mt-3 max-w-3xl text-sm leading-7 text-muted-foreground" data-testid={`text-lesson-summary-${currentLesson.id}`}>{currentLesson.summary}</p>
                  <div className="my-7 h-px bg-border" />
                  <div className="space-y-7">
                    {currentLesson.sections.map((section, index) => (
                      <section key={`${section.heading}-${index}`} data-testid={`content-lesson-section-${currentLesson.id}-${index}`}>
                        <h3 className="flex items-center gap-3 text-lg font-extrabold text-foreground">
                          <span className="h-6 w-1 rounded-full bg-[hsl(var(--doctor-teal))]" />
                          {section.heading}
                        </h3>
                        <p className="mt-3 whitespace-pre-line text-[15px] leading-8 text-foreground/80">{section.body}</p>
                      </section>
                    ))}
                  </div>
                  {currentLesson.references.length > 0 && (
                    <section className="mt-8 rounded-2xl bg-muted/55 p-4 sm:p-5" data-testid={`content-references-${currentLesson.id}`}>
                      <div className="flex items-center gap-2 text-sm font-extrabold text-foreground"><FileText size={16} className="text-[hsl(var(--doctor-teal))]" /> مراجع للتوسّع</div>
                      <ul className="mt-3 space-y-2">
                        {currentLesson.references.map((reference, index) => (
                          <li key={`${reference.url}-${index}`}>
                            <a href={reference.url} target="_blank" rel="noopener noreferrer"
                              data-testid={`link-reference-${currentLesson.id}-${index}`}
                              className="group inline-flex items-start gap-2 text-sm font-semibold leading-6 text-[hsl(var(--doctor-teal))] hover:underline">
                              <ExternalLink size={14} className="mt-1 shrink-0" />
                              <span>{reference.title}<span className="mt-0.5 block text-[11px] font-medium text-muted-foreground">الترخيص: {reference.license}</span></span>
                            </a>
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}
                  <div className="mt-8 flex flex-col justify-between gap-4 border-t border-border pt-5 sm:flex-row sm:items-center">
                    <div>
                      <p className="text-sm font-bold text-foreground">أنهيتِ هذا الدرس؟</p>
                      <p className="mt-1 text-xs text-muted-foreground">يمكنك تحديث تقدمك في أي وقت.</p>
                    </div>
                    <button type="button" onClick={() => saveCompletion(!completedIds.includes(currentLesson.id))}
                      disabled={updateProgress.isPending} data-testid={`button-toggle-completion-${currentLesson.id}`}
                      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold transition-transform hover:-translate-y-0.5 disabled:cursor-wait disabled:opacity-60 ${completedIds.includes(currentLesson.id) ? "border border-[hsl(var(--doctor-teal)/.28)] bg-[hsl(var(--doctor-teal)/.08)] text-[hsl(var(--doctor-teal))]" : "bg-[hsl(var(--doctor-teal))] text-white"}`}>
                      {updateProgress.isPending ? <RefreshCw size={16} className="animate-spin" /> : <CheckCircle2 size={17} />}
                      {completedIds.includes(currentLesson.id) ? "تم إكمال الدرس · تراجع" : "تحديد كمكتمل"}
                    </button>
                  </div>
                  {updateProgress.isError && <p role="status" className="mt-3 text-xs font-semibold text-destructive" data-testid="status-progress-error">لم يُحفظ التقدم. حاولي مرة أخرى.</p>}
                  {updateProgress.isSuccess && <p role="status" className="mt-3 text-xs font-semibold text-[hsl(var(--doctor-teal))]" data-testid="status-progress-saved">تم حفظ تقدمك.</p>}
                </article>

                {currentLesson.questions.length > 0 && (
                  <section id="doctor-quiz" className="mt-5 scroll-mt-5 rounded-[1.7rem] border border-border bg-card p-5 sm:p-8" data-testid={`content-quiz-${currentLesson.id}`}>
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-[11px] font-extrabold tracking-[.12em] text-[hsl(var(--doctor-teal))]">تثبيت الفهم</p>
                        <h2 className="mt-1 text-xl font-extrabold text-foreground">أسئلة مراجعة قصيرة</h2>
                        <p className="mt-2 text-sm leading-6 text-muted-foreground">اختاري إجابة لكل سؤال، ثم أرسليها لتصحيحها.</p>
                      </div>
                      <span className="rounded-full bg-muted px-3 py-1.5 text-xs font-bold text-muted-foreground" data-testid="status-quiz-answered">
                        {answeredCount} / {currentLesson.questions.length} أُجيب عنها
                      </span>
                    </div>
                    {currentLesson.questions.map((question, questionIndex) => {
                      const graded = currentQuizOutcome?.results.find((result) => result.questionId === question.id);
                      return (
                        <fieldset key={question.id} className="mt-6 border-t border-border pt-5" data-testid={`content-question-${question.id}`}>
                          <legend className="mb-3 text-sm font-extrabold leading-7 text-foreground">
                            <span className="me-2 text-[hsl(var(--doctor-teal))]">{String(questionIndex + 1).padStart(2, "0")}</span>{question.prompt}
                          </legend>
                          <div className="grid gap-2 sm:grid-cols-2">
                            {question.options.map((option, optionIndex) => {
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
                          {graded && <p className="mt-3 rounded-xl bg-muted/60 px-4 py-3 text-sm leading-7 text-foreground/80" data-testid={`text-explanation-${question.id}`}>{graded.explanation}</p>}
                        </fieldset>
                      );
                    })}
                    <div className="mt-6 flex flex-col gap-3 border-t border-border pt-5 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        {currentQuizOutcome ? (
                          <p className="text-sm font-extrabold text-[hsl(var(--doctor-teal))]" data-testid="status-quiz-result">
                            نتيجتك: {currentQuizOutcome.score} من {currentQuizOutcome.total}
                          </p>
                        ) : latestResult ? (
                          <p className="text-xs font-semibold text-muted-foreground" data-testid="status-previous-quiz-result">
                            آخر محاولة: {latestResult.score} من {latestResult.total}
                          </p>
                        ) : (
                          <p className="text-xs text-muted-foreground">الإجابات الصحيحة تظهر بعد الإرسال فقط.</p>
                        )}
                      </div>
                      {currentQuizOutcome ? (
                        <button type="button" onClick={() => { setQuizOutcome(null); setAnswers({}); }}
                          data-testid={`button-retake-quiz-${currentLesson.id}`}
                          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-border px-4 text-sm font-bold text-foreground transition-colors hover:bg-muted">
                          <RefreshCw size={15} /> محاولة جديدة
                        </button>
                      ) : (
                        <button type="button" onClick={handleSubmitQuiz}
                          disabled={answeredCount !== currentLesson.questions.length || submitQuiz.isPending}
                          data-testid={`button-submit-quiz-${currentLesson.id}`}
                          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[hsl(var(--doctor-teal))] px-5 text-sm font-bold text-white transition-transform hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-45">
                          {submitQuiz.isPending ? <RefreshCw size={16} className="animate-spin" /> : <ArrowLeft size={16} />}
                          {submitQuiz.isPending ? "جارٍ التصحيح…" : "إرسال الإجابات"}
                        </button>
                      )}
                    </div>
                    {submitQuiz.isError && <p role="status" className="mt-3 text-xs font-semibold text-destructive" data-testid="status-quiz-error">تعذّر إرسال الإجابات. تحققي من الاتصال ثم حاولي مجددًا.</p>}
                    {submitQuiz.isSuccess && currentQuizOutcome && <p role="status" className="sr-only" data-testid="status-quiz-saved">تم حفظ نتيجة المحاولة.</p>}
                  </section>
                )}
              </>
            ) : (
              <div className="rounded-[1.7rem] border border-dashed border-border bg-card p-10 text-center" data-testid="content-no-lessons">
                <BookOpen className="mx-auto text-[hsl(var(--doctor-teal))]" size={26} />
                <p className="mt-3 text-sm font-bold text-foreground">لا توجد دروس في هذا المسار حتى الآن.</p>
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
              <p className="text-sm font-extrabold text-foreground">تنويه مهم</p>
              <p className="mt-1 text-xs leading-6 text-muted-foreground">هذه مواد دراسية للتعلّم فقط، وليست رعايةً للمرضى. Study material, not patient care.</p>
            </div>
          </div>
          <p className="mt-3 text-[11px] font-semibold text-muted-foreground sm:mt-0" data-testid="text-welcome-name">
             أهلاً بكِ، دكتورة هنا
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
            dir="rtl"
          >
            <div className="relative overflow-hidden bg-gradient-to-br from-[hsl(164_32%_18%)] via-[hsl(164_32%_27%)] to-[hsl(168_36%_37%)] px-6 py-8 sm:px-10 sm:py-10">
              <div className="pointer-events-none absolute -left-16 -top-20 h-56 w-56 rounded-full border border-white/10" aria-hidden="true">
                <div className="absolute inset-7 rounded-full border border-white/10" />
                <div className="absolute inset-14 rounded-full border border-white/10" />
              </div>
              <DialogPrimitive.Close asChild>
                <button
                  type="button"
                  aria-label="إغلاق رسالة الترحيب"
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
                  مساحتك الخاصة · بداية جديدة
                </p>
                <DialogPrimitive.Title className="mt-3 text-3xl font-black tracking-tight sm:text-4xl">
                  مرحبًا دكتورة هنا
                </DialogPrimitive.Title>
                <DialogPrimitive.Description
                  id="doctor-login-welcome-description"
                  className="mx-auto mt-4 max-w-sm text-sm leading-7 text-white/80 sm:text-base"
                >
                  سعداء بعودتكِ. مساحتك جاهزة لتكملي رحلتك الطبية خطوةً خطوة، من الأساس وبالسرعة التي تناسبك.
                </DialogPrimitive.Description>
                <DialogPrimitive.Close asChild>
                  <button
                    type="button"
                    data-testid="button-enter-doctor-portal"
                    className="mt-7 inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[hsl(var(--doctor-lime))] px-6 text-sm font-extrabold text-[hsl(164_32%_18%)] transition-transform hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                  >
                    ادخلي إلى مساحتك <ArrowLeft size={17} />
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
