import { useState, useEffect, useContext, useLayoutEffect } from "react";
import { useExamQuestionTiming } from '@/lib/examTiming';
import { X, BookmarkCheck, Bookmark, Flag, AlertTriangle, CheckCircle2, LayoutGrid, ChevronRight, ChevronLeft, BookOpen, Calculator, NotebookPen } from "lucide-react";
import ImageZoom from "@/components/ImageZoom";
import { getQuestionImageUrls } from "@/lib/questionImages";
import { getFoundationQuestionThumbnailUrl, resolveFoundationAssetUrl } from "@/lib/foundationVideoUrl";
import { BrandMark } from "@/components/BrandMark";
import { StudentExamChromeContext } from "@/components/student/StudentExamChromeContext";
import { ExamStudyToolsDialog, type ExamStudyTool } from "@/components/ExamStudyTools";
import { isReadingComprehension } from "@/lib/verbalPassage";
import { EXAM_FOCUS_EVENT, enterExamFocus, exitExamFocus, isExamFocusMode, setExamPageFocus } from "@/lib/examDisplayMode";
import { ExamWorkspaceToolbar } from "@/components/exam/ExamWorkspaceToolbar";
import { ExamNotebook } from "@/components/exam/ExamNotebook";
import { ExamInkSurface } from "@/components/exam/ExamInkSurface";
import { shouldHideImageBackedQuantitativeQuestionText } from "@/lib/questionTextVisibility";

const OPTION_LABELS = ['أ', 'ب', 'ج', 'د'];

export interface QuestionStatus {
  answered: boolean;
  bookmarked: boolean;
}

export interface QiyasExamLayoutProps {
  examTitle?: string;

  questionNumber: number;
  totalQuestions: number;
  sectionLabel?: string;
  sectionNumber?: number;
  totalSections?: number;

  timeLeft: number;
  isTimeUrgent?: boolean;

  questionText: string;
  questionData?: unknown;
  questionTypeLabel?: string;
  questionImageUrl?: string;
  questionImageUrls?: string[];
  preloadQuestionImageUrls?: string[];
  hideQuestionTextWhenImageBacked?: boolean;
  options: string[];
  selectedAnswer: number | null;
  onSelectAnswer: (index: number) => void;
  questionsStatus?: QuestionStatus[];
  currentQuestionIndex?: number;
  onJumpToQuestion?: (index: number) => void;

  isBookmarked?: boolean;
  onToggleBookmark?: () => void;

  onPrev?: () => void;
  onNext?: () => void;
  onFinish?: () => void;
  onEndSection?: () => void;
  isFinishing?: boolean;
  canGoPrev?: boolean;
  canGoNext?: boolean;
  isLastQuestion?: boolean;

  topRightSlot?: React.ReactNode;
  answeredCount?: number;

  userName?: string;
  userId?: string;
  userAvatar?: string;

  sectionQuestionsCount?: number;
  onShowFormulas?: () => void;
  enableQuantitativeTools?: boolean;
  fullscreenRequired?: boolean;

  questionId?: number | string;
  annotationStorageKey?: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function nonEmptyString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

const prefetchedQuestionImages = new Map<string, HTMLImageElement>();
const MAX_PREFETCHED_QUESTION_IMAGES = 36;

function prefetchQuestionImage(rawUrl: string) {
  if (typeof window === "undefined") return;

  let src: string;
  try {
    src = resolveFoundationAssetUrl(getFoundationQuestionThumbnailUrl(rawUrl) ?? rawUrl);
  } catch {
    return;
  }

  if (!src || prefetchedQuestionImages.has(src)) return;

  const image = new window.Image();
  image.decoding = "async";
  image.fetchPriority = "low";
  image.addEventListener("error", () => {
    if (prefetchedQuestionImages.get(src) === image) prefetchedQuestionImages.delete(src);
  }, { once: true });
  prefetchedQuestionImages.set(src, image);
  image.src = src;

  if (prefetchedQuestionImages.size > MAX_PREFETCHED_QUESTION_IMAGES) {
    const oldestUrl = prefetchedQuestionImages.keys().next().value;
    if (oldestUrl) prefetchedQuestionImages.delete(oldestUrl);
  }
}

function getQuestionDisplayParts(questionData: unknown, originalQuestionText: string, typeLabel?: string) {
  const question = isRecord(questionData) ? questionData : {};
  const source = isRecord(question.source) ? question.source : {};
  const passageText = nonEmptyString(source.passageText) ?? nonEmptyString(question.passageText);
  const passageLabel = nonEmptyString(source.passageLabel) ?? nonEmptyString(question.passageLabel);

  let displayQuestionText = originalQuestionText;
  if (passageText) {
    let candidate = originalQuestionText.trimStart();
    candidate = candidate.replace(/^(?:النص المرتبط بالسؤال)(?:\s*[:：])?\s*/u, "");

    if (candidate.startsWith(passageText)) {
      displayQuestionText = candidate
        .slice(passageText.length)
        .replace(/^\s*السؤال\s*[:：]?\s*/u, "")
        .replace(/^[\s\-‐‑‒–—―>→]+/u, "")
        .trim();
    }
  }

  const reading = isReadingComprehension(question, typeLabel);
  return { passageText: reading ? passageText : undefined, passageLabel: reading ? passageLabel : undefined, displayQuestionText };
}

function formatTime(s: number): string {
  const m = Math.floor(Math.abs(s) / 60);
  const sec = Math.abs(s) % 60;
  return `${m.toString().padStart(2, '0')}:${sec.toString().padStart(2, '0')}`;
}

export function QiyasExamLayout({
  examTitle,
  questionNumber,
  totalQuestions,
  sectionLabel,
  sectionNumber = 1,
  totalSections = 1,
  timeLeft,
  isTimeUrgent,
  questionText,
  questionData,
  questionTypeLabel,
  questionImageUrl,
  questionImageUrls,
  preloadQuestionImageUrls,
  hideQuestionTextWhenImageBacked = false,
  options,
  selectedAnswer,
  onSelectAnswer,
  questionsStatus,
  currentQuestionIndex = 0,
  onJumpToQuestion,
  isBookmarked,
  onToggleBookmark,
  onPrev,
  onNext,
  onFinish,
  onEndSection,
  isFinishing = false,
  canGoPrev = true,
  canGoNext = true,
  isLastQuestion = false,
  topRightSlot,
  answeredCount,
  userName,
  userId,
  userAvatar,
  sectionQuestionsCount,
  onShowFormulas,
  enableQuantitativeTools = false,
  fullscreenRequired = false,
  questionId,
  annotationStorageKey,
}: QiyasExamLayoutProps) {
  const questionRecord = isRecord(questionData) ? questionData : {};
  const recordImageUrl =
    typeof questionRecord.imageUrl === "string" ? questionRecord.imageUrl :
      typeof questionRecord.image_url === "string" ? questionRecord.image_url : undefined;
  const recordImageUrls = Array.isArray(questionRecord.imageUrls)
    ? questionRecord.imageUrls.filter((url): url is string => typeof url === "string")
    : Array.isArray(questionRecord.image_urls)
      ? questionRecord.image_urls.filter((url): url is string => typeof url === "string")
      : undefined;
  const questionImages = getQuestionImageUrls({
    ...questionRecord,
    imageUrl: questionImageUrl || recordImageUrl,
    imageUrls: questionImageUrls ?? recordImageUrls,
  });
  const preloadImageKey = Array.from(new Set(
    (preloadQuestionImageUrls ?? []).filter((url) => typeof url === "string" && url.trim()),
  )).slice(0, 3).join("\u0000");
  useEffect(() => {
    if (!preloadImageKey) return;
    preloadImageKey.split("\u0000").forEach(prefetchQuestionImage);
  }, [preloadImageKey]);
  const hideImageBackedQuantitativeText =
    questionImages.length > 0 &&
    (hideQuestionTextWhenImageBacked ||
      shouldHideImageBackedQuantitativeQuestionText({
        ...questionRecord,
        imageUrl: questionImageUrl,
        imageUrls: questionImageUrls,
        category: questionRecord.category ?? questionTypeLabel ?? sectionLabel,
      }, enableQuantitativeTools));
  useExamQuestionTiming({
    ...(questionData && typeof questionData === 'object' ? questionData : {}),
    id: questionId ?? (questionData as any)?.id ?? `${sectionNumber}:${questionNumber}`,
    text: hideImageBackedQuantitativeText ? "" : questionText, options, imageUrl: questionImageUrl,
  }, selectedAnswer, !isFinishing, examTitle || 'اختبار');
  const { passageText, passageLabel, displayQuestionText } = getQuestionDisplayParts(questionData, questionText, questionTypeLabel);
  const { setActive: setStudentExamChromeActive } = useContext(StudentExamChromeContext);
  const resolvedAnnotationStorageKey = annotationStorageKey ??
    (userId ? `qiyasExamInk:v1:${userId}:${encodeURIComponent(examTitle || "اختبار")}` : undefined);
  const [fontSize, setFontSize] = useState<'sm' | 'base' | 'lg'>('base');
  const [visitedQuestions, setVisitedQuestions] = useState<Set<number>>(new Set([0]));
  const [showExamInstructions, setShowExamInstructions] = useState(false);
  const [showSectionInstructions, setShowSectionInstructions] = useState(false);
  const [activeStudyTool, setActiveStudyTool] = useState<ExamStudyTool | null>(null);
  const [showMobilePanel, setShowMobilePanel] = useState(false);
  const [isDisplayFullscreen, setIsDisplayFullscreen] = useState(isExamFocusMode);
  const [showNotebook, setShowNotebook] = useState(false);
  const [showDesktopGrid, setShowDesktopGrid] = useState(false);
  const [displayNotice, setDisplayNotice] = useState("");

  const [showReportDialog, setShowReportDialog] = useState(false);
  const [reportType, setReportType] = useState('');
  const [reportDesc, setReportDesc] = useState('');
  const [reportSent, setReportSent] = useState(false);
  const [reportLoading, setReportLoading] = useState(false);
  useLayoutEffect(() => {
    setStudentExamChromeActive(true);
    return () => setStudentExamChromeActive(false);
  }, [setStudentExamChromeActive]);

  useEffect(() => {
    const syncFullscreenState = () => {
      setIsDisplayFullscreen(isExamFocusMode());
      setDisplayNotice(document.documentElement.dataset.examFocusMode === "true" && !document.fullscreenElement
        ? "المتصفح لا يسمح بملء الشاشة؛ تم توسيع مساحة الاختبار داخل الصفحة وإخفاء القائمة الجانبية."
        : "");
    };
    const onNativeFullscreenChange = () => {
      if (!document.fullscreenElement) setExamPageFocus(false);
      syncFullscreenState();
    };

    syncFullscreenState();
    document.addEventListener("fullscreenchange", onNativeFullscreenChange);
    document.addEventListener(EXAM_FOCUS_EVENT, syncFullscreenState);
    return () => {
      document.removeEventListener("fullscreenchange", onNativeFullscreenChange);
      document.removeEventListener(EXAM_FOCUS_EVENT, syncFullscreenState);
      setExamPageFocus(false);
      if (document.fullscreenElement && document.exitFullscreen) {
        void document.exitFullscreen().catch(() => undefined);
      }
    };
  }, []);

  useEffect(() => {
    const media = window.matchMedia("(min-width: 768px)");
    const sync = () => { if (!media.matches) { setShowNotebook(false); setShowDesktopGrid(false); } };
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  const toggleFullscreen = async () => {
    if (isDisplayFullscreen && fullscreenRequired) return;
    try {
      if (isDisplayFullscreen) {
        await exitExamFocus();
        setDisplayNotice("");
      } else {
        const mode = await enterExamFocus();
        setDisplayNotice(mode === "page" ? "المتصفح لا يسمح بملء الشاشة؛ تم توسيع مساحة الاختبار داخل الصفحة وإخفاء القائمة الجانبية." : "");
      }
    } catch {
      setDisplayNotice("تعذر تغيير وضع الشاشة. يمكنك متابعة الاختبار والمحاولة مجددًا.");
    }
  };

  const handleSubmitReport = async () => {
    if (!reportType) return;
    setReportLoading(true);
    try {
      await fetch('/api/questions/report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          questionId: questionId ?? 0,
          questionText: hideImageBackedQuantitativeText ? "" : questionText.slice(0, 300),
          reportType,
          description: reportDesc,
        }),
      });
      setReportSent(true);
    } catch (_) {}
    setReportLoading(false);
  };

  const handleCloseReport = () => {
    setShowReportDialog(false);
    setReportType('');
    setReportDesc('');
    setReportSent(false);
  };

  useEffect(() => {
    setVisitedQuestions(prev => {
      const next = new Set(Array.from(prev));
      next.add(currentQuestionIndex);
      return next;
    });
  }, [currentQuestionIndex]);

  const fontClass =
    fontSize === 'sm' ? 'text-base' : fontSize === 'lg' ? 'text-xl' : 'text-lg';

  const answeredTotal = answeredCount ?? questionsStatus?.filter(q => q.answered).length ?? 0;
  const sectionTotal = sectionQuestionsCount ?? questionsStatus?.length ?? totalQuestions;
  const visitedCount = visitedQuestions.size;
  const notVisitedCount = sectionTotal - visitedCount;
  const remainingInSection = sectionTotal - answeredTotal;

  const gridQuestions = questionsStatus ?? Array.from({ length: sectionTotal }, () => ({ answered: false, bookmarked: false }));

  const openLaws = () => {
    if (onShowFormulas) {
      onShowFormulas();
      return;
    }
    setActiveStudyTool(current => current === "laws" ? null : "laws");
  };

  const openCalculator = () => {
    setActiveStudyTool(current => current === "calculator" ? null : "calculator");
  };

  useEffect(() => {
    if (!enableQuantitativeTools) setActiveStudyTool(null);
  }, [enableQuantitativeTools]);

  const QuestionGrid = () => (
    <div className="grid grid-cols-6 gap-1">
      {gridQuestions.map((status, idx) => (
        <button
          key={idx}
          onClick={() => { onJumpToQuestion?.(idx); setShowMobilePanel(false); setShowDesktopGrid(false); }}
          title={`سؤال ${idx + 1}`}
          className={`w-full aspect-square rounded text-xs font-bold transition-all hover:scale-105 active:scale-95 ${
            idx === currentQuestionIndex && (status as any).bookmarked
              ? 'bg-blue-600 text-white ring-2 ring-yellow-400 shadow-sm'
              : idx === currentQuestionIndex
              ? 'bg-blue-600 text-white shadow-sm'
              : (status as any).bookmarked && status.answered
              ? 'bg-green-500 text-white ring-2 ring-yellow-400'
              : (status as any).bookmarked
              ? 'bg-yellow-400 text-white hover:bg-yellow-500'
              : status.answered
              ? 'bg-green-500 text-white hover:bg-green-600'
              : visitedQuestions.has(idx)
              ? 'bg-orange-400 text-white hover:bg-orange-500'
              : 'bg-red-200 text-red-800 hover:bg-red-300'
          }`}
        >
          {idx + 1}
        </button>
      ))}
    </div>
  );

  return (
    <div className={`h-[100dvh] max-h-[100dvh] overflow-hidden bg-gray-100 flex flex-col md:flex-row ${isDisplayFullscreen ? "bg-white" : ""}`} dir="rtl" data-testid="qiyas-exam-layout">

      {/* ════════════════════════════════════════
          MOBILE TOP BAR (hidden on md+)
      ════════════════════════════════════════ */}
      <div className="md:hidden bg-white border-b border-gray-200 px-3 py-2 flex items-center justify-between shadow-sm sticky top-0 z-30">
        <div className="flex items-center gap-2">
          {!isDisplayFullscreen && <BrandMark tone="light" imageClassName="h-7 w-7" />}
          <button
            type="button"
            onClick={() => setShowNotebook(true)}
            aria-label="فتح مسودة الحل"
            title="اكتب وارسم بالقلم في مسودة الحل"
            aria-pressed={showNotebook}
            aria-controls="exam-notebook-panel"
            data-testid="button-exam-notebook-mobile"
            className={`inline-flex min-h-10 items-center gap-1.5 rounded-lg border px-2 text-xs font-bold ${
              showNotebook
                ? "border-blue-400 bg-blue-50 text-blue-800"
                : "border-gray-300 bg-white text-gray-700"
            }`}
          >
            <NotebookPen className="h-4 w-4" aria-hidden="true" />
            مسودة
          </button>
        </div>

        {/* Question number + section */}
        <div className="flex flex-col items-center">
          <span className="text-xs font-bold text-gray-700">
            سؤال {questionNumber} / {totalQuestions}
          </span>
          {sectionLabel && (
            <span className="text-[10px] text-gray-400">{sectionLabel}</span>
          )}
        </div>

        {/* Timer */}
        <div className={`flex items-center gap-1 px-2 py-1 rounded-lg ${isTimeUrgent ? 'bg-red-50' : 'bg-blue-50'}`}>
          <span className={`text-base font-mono font-bold ${isTimeUrgent ? 'text-red-600 animate-pulse' : 'text-blue-600'}`}>
            {formatTime(timeLeft)}
          </span>
          {topRightSlot && <div className="mr-1">{topRightSlot}</div>}
        </div>
      </div>

      {/* ════════════════════════════════════════
          MAIN CONTENT AREA
      ════════════════════════════════════════ */}
      <div className="flex-1 flex min-h-0 min-w-0 flex-col pb-[calc(4.5rem+env(safe-area-inset-bottom))] md:pb-0">
        <ExamWorkspaceToolbar focused={isDisplayFullscreen} fullscreenRequired={fullscreenRequired}
          notebookOpen={showNotebook} onFullscreen={() => void toggleFullscreen()}
          onNotebook={() => setShowNotebook(open => !open)} timeLabel={formatTime(timeLeft)} urgent={isTimeUrgent}
          questionNumber={questionNumber} totalQuestions={totalQuestions} showNavigation={isDisplayFullscreen || showNotebook}
          navigationOpen={showDesktopGrid} onNavigation={() => setShowDesktopGrid(open => !open)} questionGrid={<QuestionGrid />}
          notice={displayNotice} actions={topRightSlot}
          studyTools={enableQuantitativeTools && (isDisplayFullscreen || showNotebook) ? <>
            <button type="button" onClick={openLaws} className="min-h-11 rounded-lg border border-sky-200 bg-sky-50 px-3 text-sm font-bold text-sky-800">القوانين</button>
            <button type="button" onClick={openCalculator} className="min-h-11 rounded-lg border border-teal-200 bg-teal-50 px-3 text-sm font-bold text-teal-800">الحاسبة</button>
          </> : undefined} />

        {/* Desktop Top Bar (hidden on mobile) */}
        <div className={`hidden md:flex bg-white border-b border-gray-200 px-5 py-3 items-center justify-between shadow-sm ${isDisplayFullscreen ? "!hidden" : ""}`}>
          <div className="flex items-center gap-2 mr-3 pr-3 border-r border-gray-200 order-last">
            <BrandMark tone="light" imageClassName="h-8 w-8" />
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={() => setFontSize('lg')}
              className={`w-9 h-9 rounded font-bold text-base border transition-colors ${
                fontSize === 'lg'
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-100'
              }`}
            >
              A
            </button>
            <button
              onClick={() => setFontSize('base')}
              className={`w-9 h-9 rounded font-bold text-sm border transition-colors ${
                fontSize === 'base'
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-100'
              }`}
            >
              A
            </button>
            <button
              onClick={() => setFontSize('sm')}
              className={`w-9 h-9 rounded font-bold text-xs border transition-colors ${
                fontSize === 'sm'
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-100'
              }`}
            >
              'A
            </button>
          </div>

          <div className="flex items-center gap-3">
            {sectionLabel && (
              <span className="text-xs text-gray-500 bg-gray-100 px-2 py-1 rounded">{sectionLabel}</span>
            )}
            <span className="text-sm font-semibold text-gray-700">
              رقم السؤال {questionNumber}
            </span>
            {topRightSlot}
          </div>
        </div>

        {/* Question content */}
        <div className={`flex min-h-0 flex-1 flex-col overflow-hidden bg-white md:m-3 md:rounded-lg md:border md:border-gray-200 md:shadow-sm ${isDisplayFullscreen ? "md:m-0 md:rounded-none md:border-0 md:shadow-none" : ""}`}>
          <ExamInkSurface
            storageKey={resolvedAnnotationStorageKey}
            questionKey={`${sectionNumber}:${questionId ?? currentQuestionIndex}`}
            onSelectAnswer={onSelectAnswer}
          >
          <div className="p-3 sm:p-4 md:p-6">

            {/* Mobile font controls */}
            <div className="md:hidden flex items-center gap-2 mb-4" aria-label="حجم الخط">
              {(['sm', 'base', 'lg'] as const).map((size, i) => (
                <button
                  key={size}
                  type="button"
                  aria-pressed={fontSize === size}
                  aria-label={`حجم الخط ${['صغير', 'متوسط', 'كبير'][i]}`}
                  onClick={() => setFontSize(size)}
                  className={`min-h-9 px-3 rounded border text-xs font-bold transition-colors ${
                    fontSize === size
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                  }`}
                >
                  {['صغير', 'متوسط', 'كبير'][i]}
                </button>
              ))}
              <span className="text-xs font-medium text-gray-500">الخط</span>
            </div>

            {enableQuantitativeTools && isDisplayFullscreen && (
              <div className="md:hidden mb-4 flex gap-2" aria-label="أدوات الاختبار">
                <button
                  type="button"
                  onClick={openLaws}
                  aria-haspopup="dialog"
                  className="inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-xl border border-sky-200 bg-sky-50 px-3 text-sm font-bold text-sky-800"
                >
                  <BookOpen className="h-4 w-4" aria-hidden="true" />
                  القوانين
                </button>
                <button
                  type="button"
                  onClick={openCalculator}
                  aria-haspopup="dialog"
                  className="inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-xl border border-teal-200 bg-teal-50 px-3 text-sm font-bold text-teal-800"
                >
                  <Calculator className="h-4 w-4" />
                  الحاسبة
                </button>
              </div>
            )}

            {questionTypeLabel && (
              <div className="mb-3">
                <span className="inline-block bg-blue-50 text-blue-700 text-xs font-bold px-3 py-1 rounded-full border border-blue-100">
                  {questionTypeLabel}
                </span>
              </div>
            )}

            {passageText ? (
              <section
                dir="rtl"
                aria-label={passageLabel ? `نص القطعة: ${passageLabel}` : "نص القطعة"}
                className="mb-5 rounded-2xl border border-sky-200 bg-sky-50/80 p-4 dark:border-sky-900 dark:bg-sky-950/35 sm:p-5"
              >
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-extrabold text-sky-950 dark:text-sky-100">نص القطعة</h3>
                  {passageLabel && (
                    <span className="rounded-full bg-sky-100 px-2.5 py-1 text-xs font-bold text-sky-800 dark:bg-sky-900/70 dark:text-sky-200">
                      {passageLabel}
                    </span>
                  )}
                </div>
                <p className="whitespace-pre-line break-words text-sm leading-7 text-gray-800 dark:text-gray-100">
                  {passageText}
                </p>
              </section>
            ) : null}

            {questionImages.length > 0 ? (
              <div className="mb-4 flex justify-center">
                <div className="w-full space-y-3">
                  {questionImages.map((imageUrl, index) => (
                    <div key={`${imageUrl}-${index}`} className="flex justify-center">
                      <ImageZoom
                        src={resolveFoundationAssetUrl(imageUrl)}
                        previewSrc={
                          getFoundationQuestionThumbnailUrl(imageUrl)
                            ? resolveFoundationAssetUrl(getFoundationQuestionThumbnailUrl(imageUrl)!)
                            : undefined
                        }
                        paperBackground
                        loading="eager"
                        fetchPriority="high"
                        imgClassName="rounded-xl object-contain border border-gray-200 shadow-sm max-w-full"
                        imgStyle={{ maxHeight: '280px', maxWidth: '100%', width: 'auto' }}
                      />
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {!hideImageBackedQuantitativeText && (
              <p className={`whitespace-pre-line text-gray-800 leading-relaxed mb-5 ${fontClass}`}>
                {displayQuestionText}
              </p>
            )}

            <section
              aria-label="ورقة الإجابة"
              className="mb-4 rounded-xl border border-border bg-muted/30 p-3 text-foreground dark:bg-slate-900/60"
              data-testid="exam-answer-bubble-sheet"
            >
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <h3 className="text-sm font-black">ورقة الإجابة</h3>
                <p className="text-[11px] font-medium text-muted-foreground">
                  فعّل القلم وظلّل الدائرة بنفسك
                </p>
              </div>
              <div className="mx-auto mt-3 grid max-w-xs grid-cols-4 gap-3">
                {options.map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    data-answer-bubble-option={idx}
                    data-testid={`exam-answer-bubble-${idx}`}
                    aria-label={`تظليل الخيار ${OPTION_LABELS[idx]}`}
                    aria-pressed={selectedAnswer === idx}
                    onClick={() => onSelectAnswer(idx)}
                    className={`mx-auto grid h-11 w-11 place-items-center rounded-full border-2 text-sm font-black transition-colors ${
                      selectedAnswer === idx
                        ? "border-[#0D1B2A] bg-[#0D1B2A] text-white dark:border-[#FF8A70] dark:bg-[#FF8A70] dark:text-[#0D1B2A]"
                        : "border-slate-400 bg-background text-foreground hover:border-primary"
                    }`}
                  >
                    {OPTION_LABELS[idx] ?? idx + 1}
                  </button>
                ))}
              </div>
            </section>

            {/* Answer options */}
            <div className="flex flex-col divide-y divide-gray-100 border border-gray-200 rounded-xl overflow-hidden">
              {options.map((option, idx) => (
                <button
                  key={idx}
                  onClick={() => onSelectAnswer(idx)}
                  className={`flex min-w-0 items-center gap-0 text-right transition-colors ${
                    selectedAnswer === idx
                      ? 'bg-blue-50'
                      : 'bg-white hover:bg-gray-50 active:bg-gray-100'
                  }`}
                >
                  <span className={`flex-shrink-0 w-11 h-11 md:w-12 md:h-12 flex items-center justify-center text-sm font-bold border-l border-gray-100 transition-colors ${
                    selectedAnswer === idx
                      ? 'bg-blue-600 text-white'
                      : 'bg-gray-50 text-gray-600 hover:bg-gray-100'
                  }`}>
                    {OPTION_LABELS[idx]}
                  </span>
                  <span className={`min-w-0 flex-1 break-words px-3 py-3 md:px-4 ${fontClass} ${selectedAnswer === idx ? 'text-blue-700 font-medium' : 'text-gray-700'}`}>
                    {option}
                  </span>
                  {selectedAnswer === idx && (
                    <span className="ml-3 mr-3 w-5 h-5 rounded-full bg-blue-600 flex items-center justify-center flex-shrink-0">
                      <span className="text-white text-xs">✓</span>
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>
          </ExamInkSurface>

          {/* Desktop Bottom action bar */}
          <div className="hidden md:flex border-t border-gray-200 px-6 py-3 items-center justify-between bg-gray-50">
            <div className="flex items-center gap-3">
              {onPrev && (
                <button
                  onClick={onPrev}
                  disabled={!canGoPrev}
                  className="px-4 py-2 rounded-lg bg-white border border-gray-300 text-gray-700 text-sm font-medium hover:bg-gray-100 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  السابق
                </button>
              )}
              {isLastQuestion ? (
                <button
                  onClick={onFinish}
                  disabled={isFinishing}
                  aria-busy={isFinishing}
                  className="px-6 py-2 rounded-lg bg-teal-600 text-white text-sm font-bold hover:bg-teal-700 transition-colors shadow-sm disabled:cursor-wait disabled:opacity-60"
                >
                  {isFinishing ? "جارٍ التصحيح..." : "إنهاء القسم"}
                </button>
              ) : (
                <button
                  onClick={onNext}
                  disabled={!canGoNext}
                  className="px-6 py-2 rounded-lg bg-teal-600 text-white text-sm font-bold hover:bg-teal-700 transition-colors disabled:opacity-40 disabled:cursor-not-allowed shadow-sm"
                >
                  حفظ والتالي
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onToggleBookmark?.()}
                className={`flex items-center gap-2 px-3 py-2 rounded-lg border transition-all text-sm font-medium ${
                  isBookmarked
                    ? 'bg-yellow-50 border-yellow-300 text-yellow-700 hover:bg-yellow-100'
                    : 'bg-white border-gray-300 text-gray-600 hover:bg-gray-50'
                }`}
              >
                {isBookmarked ? (
                  <BookmarkCheck className="w-4 h-4 text-yellow-600" />
                ) : (
                  <Bookmark className="w-4 h-4" />
                )}
                <span className="hidden sm:inline">تمييز للمراجعة</span>
              </button>

              <button
                type="button"
                onClick={() => setShowReportDialog(true)}
                title="الإبلاغ عن خطأ في السؤال"
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-rose-200 text-rose-500 bg-rose-50 hover:bg-rose-100 transition-all text-sm font-medium"
              >
                <Flag className="w-4 h-4" />
                <span className="hidden sm:inline">إبلاغ</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ════════════════════════════════════════
          MOBILE BOTTOM NAVIGATION BAR (fixed)
      ════════════════════════════════════════ */}
      <div className="md:hidden fixed bottom-0 inset-x-0 z-[60] bg-white border-t border-gray-200 shadow-lg pb-[env(safe-area-inset-bottom)]" dir="rtl">
        <div className="flex h-16 items-center gap-1 px-2">
          {/* Previous */}
          <button
            onClick={onPrev}
            disabled={!canGoPrev}
            aria-label="السؤال السابق"
            className="flex-shrink-0 w-[58px] h-11 rounded-xl bg-gray-100 text-gray-700 flex flex-col items-center justify-center disabled:opacity-30 active:scale-95 transition-all"
          >
            <ChevronRight className="w-4 h-4" />
            <span className="text-[9px] font-bold leading-none">السابق</span>
          </button>

          {/* Bookmark */}
          <button
            type="button"
            onClick={() => onToggleBookmark?.()}
            aria-label="تمييز السؤال للمراجعة"
            className={`flex-shrink-0 w-11 h-11 rounded-xl flex items-center justify-center transition-all active:scale-95 ${
              isBookmarked
                ? 'bg-yellow-50 text-yellow-600 border border-yellow-200'
                : 'bg-gray-100 text-gray-500'
            }`}
          >
            {isBookmarked ? <BookmarkCheck className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}
          </button>

          {/* Center: Question grid button */}
          <button
            onClick={() => setShowMobilePanel(true)}
            className="flex-1 h-11 rounded-xl bg-blue-50 border border-blue-100 text-blue-700 flex items-center justify-center gap-2 text-xs font-semibold active:scale-95 transition-all"
          >
            <LayoutGrid className="w-4 h-4" />
            <span>{answeredTotal}/{sectionTotal} أُجيب</span>
          </button>

          {/* Report */}
          <button
            type="button"
            onClick={() => setShowReportDialog(true)}
            aria-label="الإبلاغ عن خطأ في السؤال"
            className="flex-shrink-0 w-11 h-11 rounded-xl bg-rose-50 text-rose-500 flex items-center justify-center active:scale-95 transition-all"
          >
            <Flag className="w-4 h-4" />
          </button>

          {/* Next / Finish */}
          {isLastQuestion ? (
            <button
              onClick={onFinish}
              disabled={isFinishing}
              aria-busy={isFinishing}
              className="flex-shrink-0 min-h-11 px-4 rounded-xl bg-teal-600 text-white text-xs font-bold active:scale-95 transition-all shadow-sm disabled:cursor-wait disabled:opacity-60"
            >
              {isFinishing ? "جارٍ التصحيح..." : "إنهاء"}
            </button>
          ) : (
            <button
              onClick={onNext}
              disabled={!canGoNext}
              aria-label="السؤال التالي"
              className="flex-shrink-0 w-[58px] h-11 rounded-xl bg-teal-600 text-white flex flex-col items-center justify-center disabled:opacity-30 active:scale-95 transition-all shadow-sm"
            >
              <ChevronLeft className="w-4 h-4" />
              <span className="text-[9px] font-bold leading-none">التالي</span>
            </button>
          )}
        </div>
      </div>

      {/* ════════════════════════════════════════
          MOBILE SLIDE-UP PANEL (Questions Grid)
      ════════════════════════════════════════ */}
      {showMobilePanel && (
        <div
          className="md:hidden fixed inset-0 z-[70] flex flex-col justify-end"
          dir="rtl"
          onClick={() => setShowMobilePanel(false)}
        >
          <div className="absolute inset-0 bg-black/40" />
          <div
            className="relative bg-white rounded-t-2xl shadow-2xl max-h-[80vh] overflow-y-auto"
            onClick={e => e.stopPropagation()}
          >
            {/* Handle */}
            <div className="flex justify-center pt-3 pb-1">
              <div className="w-10 h-1.5 bg-gray-200 rounded-full" />
            </div>

            <div className="px-4 pb-4 pt-2 space-y-4">
              {/* Stats row */}
              <div className="grid grid-cols-4 gap-2">
                <div className="bg-gray-50 border border-gray-200 rounded-xl p-2 text-center">
                  <p className="text-base font-bold text-gray-600">{notVisitedCount}</p>
                  <p className="text-[10px] text-gray-400">لم تُزَر</p>
                </div>
                <div className="bg-orange-50 border border-orange-100 rounded-xl p-2 text-center">
                  <p className="text-base font-bold text-orange-500">{visitedCount}</p>
                  <p className="text-[10px] text-orange-400">زُرت</p>
                </div>
                <div className="bg-green-50 border border-green-100 rounded-xl p-2 text-center">
                  <p className="text-base font-bold text-green-600">{answeredTotal}</p>
                  <p className="text-[10px] text-green-500">أُجيب</p>
                </div>
                <div className="bg-red-50 border border-red-100 rounded-xl p-2 text-center">
                  <p className="text-base font-bold text-red-500">{remainingInSection}</p>
                  <p className="text-[10px] text-red-400">متبقية</p>
                </div>
              </div>

              {/* Timer (mobile panel) */}
              <div className={`flex items-center justify-between rounded-xl px-4 py-2.5 ${isTimeUrgent ? 'bg-red-50 border border-red-200' : 'bg-blue-50 border border-blue-100'}`}>
                <span className="text-xs text-gray-500 font-medium">الوقت المتبقي</span>
                <span className={`text-xl font-mono font-bold ${isTimeUrgent ? 'text-red-600 animate-pulse' : 'text-blue-600'}`}>
                  {formatTime(timeLeft)}
                </span>
              </div>

              {/* Question grid */}
              <div>
                <p className="text-xs text-gray-500 mb-2 font-medium">الأسئلة — اضغط للانتقال</p>
                <QuestionGrid />
              </div>

              {/* Legend */}
              <div className="flex flex-wrap gap-3">
                {[
                  { color: 'bg-green-500', label: 'أُجيب عنه' },
                  { color: 'bg-yellow-400', label: 'مُميَّز' },
                  { color: 'bg-orange-400', label: 'تمت الزيارة' },
                  { color: 'bg-red-200', label: 'لم يُزَر' },
                ].map(({ color, label }) => (
                  <div key={label} className="flex items-center gap-1.5 text-xs text-gray-500">
                    <span className={`w-3 h-3 rounded ${color} inline-block flex-shrink-0`} />
                    <span>{label}</span>
                  </div>
                ))}
              </div>

              {/* Action buttons (mobile) */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => { setShowExamInstructions(true); setShowMobilePanel(false); }}
                  className="py-2.5 px-1 text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200 rounded-xl hover:bg-blue-100 transition-colors"
                >
                  تعليمات الاختبار
                </button>
                <button
                  onClick={() => { setShowSectionInstructions(true); setShowMobilePanel(false); }}
                  className="py-2.5 px-1 text-xs font-semibold bg-green-100 text-green-700 border border-green-400 rounded-xl hover:bg-green-100 transition-colors"
                >
                  تعليمات القسم
                </button>
                {enableQuantitativeTools && (
                  <>
                    <button
                      type="button"
                      onClick={() => { openLaws(); setShowMobilePanel(false); }}
                      aria-haspopup="dialog"
                      className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-2 py-2.5 text-xs font-semibold text-sky-800 transition-colors hover:bg-sky-100"
                    >
                      <BookOpen className="h-4 w-4" aria-hidden="true" />
                      القوانين
                    </button>
                    <button
                      type="button"
                      onClick={() => { openCalculator(); setShowMobilePanel(false); }}
                      aria-haspopup="dialog"
                      className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 px-2 py-2.5 text-xs font-semibold text-teal-800 transition-colors hover:bg-teal-100"
                    >
                      <Calculator className="h-4 w-4" />
                      الحاسبة
                    </button>
                  </>
                )}
                <button
                  onClick={() => { setShowMobilePanel(false); (onEndSection ?? onFinish)?.(); }}
                  disabled={isFinishing}
                  aria-busy={isFinishing}
                  className="py-2.5 px-1 text-xs font-semibold bg-red-50 text-red-700 border border-red-200 rounded-xl hover:bg-red-100 transition-colors disabled:cursor-wait disabled:opacity-60"
                >
                  {isFinishing ? "جارٍ التصحيح..." : "إنهاء القسم"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════
          REPORT DIALOG
      ════════════════════════════════════════ */}
      {showReportDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm" dir="rtl">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md mx-4 overflow-hidden">
            <div className="bg-gradient-to-r from-rose-500 to-orange-500 px-6 py-4 flex items-center justify-between">
              <h3 className="text-white font-bold flex items-center gap-2">
                <AlertTriangle className="w-5 h-5" /> الإبلاغ عن خطأ في السؤال
              </h3>
              <button onClick={handleCloseReport} className="text-white/70 hover:text-white transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6">
              {reportSent ? (
                <div className="text-center py-6">
                  <CheckCircle2 className="w-16 h-16 text-emerald-500 mx-auto mb-3" />
                  <h4 className="font-bold text-gray-800 text-lg mb-1">شكراً على إبلاغك!</h4>
                  <p className="text-gray-500 text-sm">تم إرسال بلاغك وسيقوم فريقنا بمراجعة السؤال.</p>
                  <button onClick={handleCloseReport} className="mt-4 px-6 py-2 bg-emerald-600 text-white rounded-xl text-sm font-medium hover:bg-emerald-700 transition-colors">
                    حسناً
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  <p className="text-xs text-gray-400 bg-gray-50 rounded-lg p-3 line-clamp-2">السؤال: {questionText.slice(0, 120)}...</p>
                  <div>
                    <p className="text-sm font-semibold text-gray-700 mb-2">نوع الخطأ *</p>
                    <div className="grid grid-cols-1 gap-2">
                      {[
                        { value: 'wrong_answer', label: '❌ الإجابة الصحيحة خاطئة' },
                        { value: 'typo', label: '🔤 خطأ إملائي أو نحوي' },
                        { value: 'unclear', label: '❓ السؤال غير واضح' },
                        { value: 'missing_image', label: '🖼 صورة مفقودة' },
                        { value: 'other', label: '📝 ملاحظة أخرى' },
                      ].map(opt => (
                        <button
                          key={opt.value}
                          onClick={() => setReportType(opt.value)}
                          className={`text-right px-4 py-2.5 rounded-xl border text-sm transition-all ${
                            reportType === opt.value
                              ? 'border-rose-400 bg-rose-50 text-rose-700 font-semibold'
                              : 'border-gray-200 text-gray-600 hover:border-gray-300 hover:bg-gray-50'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-gray-700 mb-1">تفاصيل إضافية (اختياري)</p>
                    <textarea
                      value={reportDesc}
                      onChange={e => setReportDesc(e.target.value)}
                      placeholder="اكتب أي تفاصيل إضافية هنا..."
                      rows={3}
                      className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm text-gray-700 resize-none focus:outline-none focus:ring-2 focus:ring-rose-300"
                    />
                  </div>
                  <div className="flex gap-3 pt-1">
                    <button
                      onClick={handleSubmitReport}
                      disabled={!reportType || reportLoading}
                      className="flex-1 px-4 py-2.5 bg-gradient-to-r from-rose-500 to-orange-500 text-white rounded-xl text-sm font-bold hover:opacity-90 transition-all disabled:opacity-40"
                    >
                      {reportLoading ? 'جارٍ الإرسال...' : 'إرسال البلاغ'}
                    </button>
                    <button onClick={handleCloseReport} className="px-4 py-2.5 border border-gray-200 text-gray-600 rounded-xl text-sm hover:bg-gray-50 transition-colors">
                      إلغاء
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════
          DESKTOP SIDEBAR (hidden on mobile)
      ════════════════════════════════════════ */}
      <div className={`hidden md:flex w-56 flex-shrink-0 bg-white border-r border-gray-200 flex-col overflow-y-auto shadow-sm ${isDisplayFullscreen || showNotebook ? "!hidden" : ""}`} data-testid="exam-question-sidebar">
        {/* Timer */}
        <div className={`p-3 border-b text-center ${isTimeUrgent ? 'bg-red-50 border-red-200' : 'border-gray-200'}`}>
          <p className="text-xs text-gray-500 mb-1">الوقت المتبقي</p>
          <p className={`text-2xl font-mono font-bold ${
            isTimeUrgent ? 'text-red-600 animate-pulse' : 'text-blue-600'
          }`}>
            {formatTime(timeLeft)}
          </p>
          {isTimeUrgent && (
            <p className="text-xs text-red-500 font-medium mt-1">⚠️ الوقت ينفد</p>
          )}
        </div>

        {/* User info */}
        <div className="p-3 border-b border-gray-200">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-full bg-gradient-to-br from-blue-500 to-emerald-600 flex-shrink-0 overflow-hidden flex items-center justify-center">
              {userAvatar ? (
                <img src={userAvatar} alt="avatar" className="w-full h-full object-cover" />
              ) : (
                <span className="text-white text-sm font-bold">
                  {userName ? userName.charAt(0).toUpperCase() : '?'}
                </span>
              )}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-gray-800 truncate">{userName ?? 'مستخدم'}</p>
              {userId && <p className="text-xs text-gray-400">#{userId.slice(-4)}</p>}
            </div>
          </div>
        </div>

        {/* Section info */}
        <div className="p-3 border-b border-gray-200">
          <div className="flex items-center justify-between text-xs text-gray-600 mb-1">
            <span>القسم الحالي</span>
            <span className="font-bold text-blue-600">{sectionNumber}/{totalSections}</span>
          </div>
          {totalSections > 1 && (
            <div className="w-full bg-gray-100 rounded-full h-1.5 mt-2">
              <div
                className="bg-blue-500 h-1.5 rounded-full transition-all"
                style={{ width: `${(sectionNumber / totalSections) * 100}%` }}
              />
            </div>
          )}
        </div>

        {/* Stats */}
        <div className="p-3 border-b border-gray-200 grid grid-cols-2 gap-2">
          <div className="bg-gray-50 border border-gray-200 rounded-lg p-2 text-center">
            <p className="text-base font-bold text-gray-600">{notVisitedCount}</p>
            <p className="text-xs text-gray-400 leading-tight">لم تُزَر</p>
          </div>
          <div className="bg-orange-50 border border-orange-100 rounded-lg p-2 text-center">
            <p className="text-base font-bold text-orange-500">{visitedCount}</p>
            <p className="text-xs text-orange-400 leading-tight">زُرت</p>
          </div>
          <div className="bg-green-50 border border-green-100 rounded-lg p-2 text-center">
            <p className="text-base font-bold text-green-600">{answeredTotal}</p>
            <p className="text-xs text-green-500 leading-tight">أُجيب عنها</p>
          </div>
          <div className="bg-red-50 border border-red-100 rounded-lg p-2 text-center">
            <p className="text-base font-bold text-red-500">{remainingInSection}</p>
            <p className="text-xs text-red-400 leading-tight">متبقية</p>
          </div>
        </div>

        {/* Question grid */}
        <div className="p-3 border-b border-gray-200 flex-1">
          <p className="text-xs text-gray-500 mb-2 font-medium">الأسئلة</p>
          <QuestionGrid />
          {/* Legend */}
          <div className="mt-3 space-y-1">
            <div className="flex items-center gap-1.5 text-xs text-gray-500">
              <span className="w-3 h-3 rounded bg-green-500 inline-block flex-shrink-0"></span>
              <span>أُجيب عنه</span>
            </div>
            <div className="flex items-center gap-1.5 text-xs text-gray-500">
              <span className="w-3 h-3 rounded bg-yellow-400 inline-block flex-shrink-0"></span>
              <span>مُميَّز للمراجعة</span>
            </div>
            <div className="flex items-center gap-1.5 text-xs text-gray-500">
              <span className="w-3 h-3 rounded bg-orange-400 inline-block flex-shrink-0"></span>
              <span>تمت الزيارة</span>
            </div>
            <div className="flex items-center gap-1.5 text-xs text-gray-500">
              <span className="w-3 h-3 rounded bg-red-200 inline-block flex-shrink-0"></span>
              <span>لم يُزَر</span>
            </div>
          </div>
        </div>

        {/* Action buttons */}
        <div className="p-3 grid grid-cols-2 gap-2">
          <button
            onClick={() => setShowExamInstructions(true)}
            className="py-2 px-1 text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200 rounded-lg hover:bg-blue-100 transition-colors"
          >
            تعليمات الاختبار
          </button>
          <button
            onClick={() => setShowSectionInstructions(true)}
            className="py-2 px-1 text-xs font-semibold bg-green-100 text-green-700 border border-green-400 rounded-lg hover:bg-green-100 transition-colors"
          >
            تعليمات القسم
          </button>
          <button
            onClick={onEndSection ?? onFinish}
            disabled={isFinishing}
            aria-busy={isFinishing}
            className="py-2 px-1 text-xs font-semibold bg-red-50 text-red-700 border border-red-200 rounded-lg hover:bg-red-100 transition-colors disabled:cursor-wait disabled:opacity-60"
          >
            {isFinishing ? "جارٍ التصحيح..." : "إنهاء القسم"}
          </button>
          {enableQuantitativeTools && (
            <>
              <button
                type="button"
                onClick={openLaws}
                aria-haspopup="dialog"
                aria-expanded={activeStudyTool === "laws"}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs font-semibold text-sky-800 transition-colors hover:bg-sky-100"
              >
                <BookOpen className="h-4 w-4" aria-hidden="true" />
                القوانين
              </button>
              <button
                type="button"
                onClick={openCalculator}
                aria-haspopup="dialog"
                aria-expanded={activeStudyTool === "calculator"}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50 px-3 py-2 text-xs font-semibold text-teal-800 transition-colors hover:bg-teal-100"
              >
                <Calculator className="h-4 w-4" />
                الحاسبة
              </button>
            </>
          )}
        </div>
      </div>

      {/* Exam Instructions Modal */}
      {showExamInstructions && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={() => setShowExamInstructions(false)}>
          <div className="bg-white rounded-2xl p-6 max-w-md w-full shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-5">
              <h3 className="text-base font-bold text-gray-800">تعليمات الاختبار</h3>
              <button onClick={() => setShowExamInstructions(false)} className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center text-gray-500 hover:bg-gray-200 transition-colors">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="text-sm text-gray-600 leading-relaxed space-y-3">
              {[
                'اقرأ كل سؤال بعناية قبل الإجابة.',
                'يمكنك التنقل بين الأسئلة باستخدام الأرقام في الشريط الجانبي.',
                'اضغط على زر تمييز للمراجعة لحفظ السؤال للمراجعة لاحقاً.',
                'سيتوقف الاختبار تلقائياً عند انتهاء الوقت.',
                'لا يمكن الرجوع بعد إنهاء القسم الحالي.',
              ].map((item, i) => (
                <div key={i} className="flex items-start gap-2">
                  <span className="w-5 h-5 rounded-full bg-blue-100 text-blue-700 text-xs font-bold flex items-center justify-center flex-shrink-0 mt-0.5">{i+1}</span>
                  <p>{item}</p>
                </div>
              ))}
            </div>
            <button
              onClick={() => setShowExamInstructions(false)}
              className="mt-5 w-full py-2.5 bg-blue-600 text-white rounded-xl text-sm font-bold hover:bg-blue-700 transition-colors"
            >
              فهمت
            </button>
          </div>
        </div>
      )}

      {/* Section Instructions Modal */}
      {showSectionInstructions && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={() => setShowSectionInstructions(false)}>
          <div className="bg-white rounded-2xl p-6 max-w-md w-full shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-5">
              <h3 className="text-base font-bold text-gray-800">تعليمات القسم الحالي</h3>
              <button onClick={() => setShowSectionInstructions(false)} className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center text-gray-500 hover:bg-gray-200 transition-colors">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="text-sm text-gray-600 leading-relaxed space-y-3">
              {[
                `هذا القسم (${sectionLabel || `القسم ${sectionNumber}`}) يحتوي على ${sectionTotal} سؤال.`,
                'يُرجى الإجابة على جميع الأسئلة قبل انتهاء الوقت.',
                'يمكنك تغيير إجابتك في أي وقت خلال هذا القسم.',
                'استخدم الشبكة الجانبية للتنقل السريع بين الأسئلة.',
                'بعد إنهاء القسم لا يمكن العودة إليه.',
              ].map((item, i) => (
                <div key={i} className="flex items-start gap-2">
                  <span className="w-5 h-5 rounded-full bg-green-100 text-green-700 text-xs font-bold flex items-center justify-center flex-shrink-0 mt-0.5">{i+1}</span>
                  <p>{item}</p>
                </div>
              ))}
            </div>
            <button
              onClick={() => setShowSectionInstructions(false)}
              className="mt-5 w-full py-2.5 bg-green-100 text-white rounded-xl text-sm font-bold hover:bg-green-100 transition-colors"
            >
              فهمت
            </button>
          </div>
        </div>
      )}

      <ExamNotebook open={showNotebook} questionKey={`${sectionNumber}:${questionId ?? questionNumber}`}
        questionLabel={`السؤال ${questionNumber}`} onClose={() => setShowNotebook(false)} />
      {activeStudyTool && (
      <ExamStudyToolsDialog
          tool={activeStudyTool}
          onClose={() => setActiveStudyTool(null)}
        />
      )}
    </div>
  );
}
