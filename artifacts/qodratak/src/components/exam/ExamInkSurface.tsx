import { useCallback, useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { Eraser, Lock, PenLine, Redo2, Trash2, Undo2, Unlock } from "lucide-react";
import {
  clearSketch,
  commitStroke,
  drawStroke,
  emptySketch,
  normalizePoint,
  redoSketch,
  undoSketch,
  type NotebookSketch,
  type NotebookStroke,
} from "@/lib/examNotebook";
import {
  findAnswerBubbleHitTarget,
  getExamAnnotationStorage,
  readExamQuestionAnnotations,
  saveExamQuestionAnnotations,
  type AnswerBubbleRect,
} from "@/lib/examAnnotations";

type InkMode = "locked" | "pen" | "eraser";

interface ExamInkSurfaceProps {
  storageKey?: string;
  questionKey: string;
  onSelectAnswer: (index: number, questionNumber?: number) => void;
  children: ReactNode;
  showToolbar?: boolean;
}

interface ActiveStroke {
  pointerId: number;
  questionKey: string;
  storageKey?: string;
  stroke: NotebookStroke;
}

const controlBase = "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg border px-2 text-xs font-bold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

function getInkColor() {
  if (typeof window === "undefined") return "#C2410C";
  return getComputedStyle(document.documentElement).getPropertyValue("--exam-ink").trim() || "#C2410C";
}

function currentBubbleRects(container: HTMLDivElement | null): AnswerBubbleRect[] {
  if (!container) return [];
  return Array.from(container.querySelectorAll<HTMLElement>("[data-answer-bubble-option]"))
    .map((element) => {
      const rect = element.getBoundingClientRect();
      const index = Number(element.dataset.answerBubbleOption);
      return {
        index,
        questionNumber: element.dataset.answerBubbleQuestion
          ? Number(element.dataset.answerBubbleQuestion)
          : undefined,
        left: rect.left,
        top: rect.top,
        right: rect.right,
        bottom: rect.bottom,
      };
    })
    .filter((rect) => Number.isInteger(rect.index));
}

export function ExamInkSurface({
  storageKey,
  questionKey,
  onSelectAnswer,
  children,
  showToolbar = true,
}: ExamInkSurfaceProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const activeStrokeRef = useRef<ActiveStroke | null>(null);
  const sketchRef = useRef<NotebookSketch>(emptySketch());
  const selectAnswerRef = useRef(onSelectAnswer);
  selectAnswerRef.current = onSelectAnswer;

  const activeKey = `${storageKey ?? "temporary"}::${questionKey}`;
  const [loadedKey, setLoadedKey] = useState("");
  const [sketch, setSketch] = useState<NotebookSketch>(emptySketch());
  const [mode, setMode] = useState<InkMode>("locked");
  const [inkColor, setInkColor] = useState("#C2410C");
  const [saved, setSaved] = useState<boolean | null>(null);

  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const dpr = window.devicePixelRatio || 1;
    const width = Math.max(1, Math.round(rect.width * dpr));
    const height = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const context = canvas.getContext("2d");
    if (!context) return;
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.clearRect(0, 0, rect.width, rect.height);
    for (const stroke of sketchRef.current.strokes) {
      drawStroke(context, stroke, rect.width, rect.height);
    }
    const active = activeStrokeRef.current;
    if (active?.questionKey === questionKey && active.storageKey === storageKey) {
      drawStroke(context, active.stroke, rect.width, rect.height);
    }
  }, [questionKey, storageKey]);

  const measureSurface = useCallback(() => {
    const canvas = canvasRef.current;
    const content = contentRef.current;
    const scroll = scrollRef.current;
    if (!canvas || !content || !scroll) return;
    canvas.style.width = `${Math.max(content.clientWidth, scroll.clientWidth)}px`;
    canvas.style.height = `${Math.max(content.scrollHeight, content.clientHeight, scroll.clientHeight)}px`;
    requestAnimationFrame(redraw);
  }, [redraw]);

  const finishStroke = useCallback(() => {
    const active = activeStrokeRef.current;
    if (!active) return;
    activeStrokeRef.current = null;
    const canvas = canvasRef.current;
    if (canvas?.hasPointerCapture?.(active.pointerId)) {
      try {
        canvas.releasePointerCapture(active.pointerId);
      } catch {
        // The browser may already have released this pointer.
      }
    }
    if (!active.stroke.points.length) return;
    const next = commitStroke(sketchRef.current, active.stroke);
    sketchRef.current = next;
    setSketch(next);
    setSaved(saveExamQuestionAnnotations(
      getExamAnnotationStorage(),
      active.storageKey,
      active.questionKey,
      next,
    ));
    requestAnimationFrame(redraw);
  }, [redraw]);

  useEffect(() => {
    finishStroke();
    const next = readExamQuestionAnnotations(getExamAnnotationStorage(), storageKey, questionKey);
    sketchRef.current = next;
    setSketch(next);
    setLoadedKey(activeKey);
    setSaved(storageKey ? getExamAnnotationStorage() !== null : false);
    requestAnimationFrame(redraw);
    return () => finishStroke();
  }, [activeKey, finishStroke, questionKey, redraw, storageKey]);

  useEffect(() => {
    setInkColor(getInkColor());
    const observer = new MutationObserver(() => setInkColor(getInkColor()));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-theme"] });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const content = contentRef.current;
    const scroll = scrollRef.current;
    if (!canvas || !content || !scroll) return;
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measureSurface);
    observer?.observe(content);
    observer?.observe(scroll);
    window.addEventListener("resize", measureSurface);
    measureSurface();
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", measureSurface);
    };
  }, [measureSurface]);

  const updateSketch = (update: (current: NotebookSketch) => NotebookSketch) => {
    finishStroke();
    const next = update(sketchRef.current);
    sketchRef.current = next;
    setSketch(next);
    setSaved(saveExamQuestionAnnotations(getExamAnnotationStorage(), storageKey, questionKey, next));
    requestAnimationFrame(redraw);
  };

  const onPointerDown = (event: PointerEvent<HTMLCanvasElement>) => {
    if (mode === "locked" || loadedKey !== activeKey || activeStrokeRef.current) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const canvas = event.currentTarget;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
      // Continue without capture if a browser/device refuses it.
    }
    event.preventDefault();
    const stroke: NotebookStroke = {
      color: inkColor,
      size: mode === "eraser" ? 6 : 4,
      erase: mode === "eraser",
      points: [normalizePoint(event.clientX, event.clientY, rect)],
    };
    activeStrokeRef.current = {
      pointerId: event.pointerId,
      questionKey,
      storageKey,
      stroke,
    };
    const context = canvas.getContext("2d");
    if (context) drawStroke(context, stroke, rect.width, rect.height);
  };

  const onPointerMove = (event: PointerEvent<HTMLCanvasElement>) => {
    const active = activeStrokeRef.current;
    if (!active || active.pointerId !== event.pointerId) return;
    const canvas = event.currentTarget;
    const rect = canvas.getBoundingClientRect();
    const from = active.stroke.points.length;
    const coalesced = typeof event.nativeEvent.getCoalescedEvents === "function"
      ? event.nativeEvent.getCoalescedEvents()
      : [];
    const pointerEvents = coalesced.length ? coalesced : [event.nativeEvent];
    for (const pointerEvent of pointerEvents) {
      if (active.stroke.points.length >= 2000) break;
      active.stroke.points.push(normalizePoint(pointerEvent.clientX, pointerEvent.clientY, rect));
    }
    const context = canvas.getContext("2d");
    if (context) drawStroke(context, active.stroke, rect.width, rect.height, from);
  };

  const onPointerUp = (event: PointerEvent<HTMLCanvasElement>) => {
    const active = activeStrokeRef.current;
    if (!active || active.pointerId !== event.pointerId) return;
    if (!active.stroke.erase) {
      const canvasRect = event.currentTarget.getBoundingClientRect();
      const hit = findAnswerBubbleHitTarget(
        active.stroke.points,
        canvasRect,
        currentBubbleRects(contentRef.current),
      );
      if (hit !== null) selectAnswerRef.current(hit.index, hit.questionNumber);
    }
    finishStroke();
  };

  const isReady = loadedKey === activeKey;
  const selectedToolClass = "border-primary bg-primary text-primary-foreground";
  const idleToolClass = "border-border bg-background text-foreground hover:bg-muted";

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden" data-testid="exam-ink-surface">
      {showToolbar && <div
        role="toolbar"
        aria-label="أدوات الكتابة على السؤال"
        dir="rtl"
        className="z-20 flex shrink-0 flex-wrap items-center gap-1.5 border-b border-border bg-background px-2 py-1.5 text-foreground"
        data-testid="exam-ink-toolbar"
      >
        <button
          type="button"
          aria-pressed={mode === "pen"}
          aria-label={mode === "pen" ? "القلم مفعّل" : "تفعيل القلم"}
          title={mode === "pen" ? "القلم مفعّل" : "فعّل القلم للرسم على السؤال وتظليل الإجابة"}
          data-testid="button-exam-ink-pen"
          onClick={() => setMode((current) => current === "pen" ? "locked" : "pen")}
          className={`${controlBase} ${mode === "pen" ? selectedToolClass : idleToolClass}`}
        >
          <PenLine className="h-4 w-4" style={{ color: mode === "pen" ? undefined : inkColor }} />
          قلم
        </button>
        <button
          type="button"
          aria-pressed={mode === "eraser"}
          aria-label={mode === "eraser" ? "الممحاة مفعّلة" : "تفعيل الممحاة"}
          title="امسح أجزاء من الكتابة"
          data-testid="button-exam-ink-eraser"
          onClick={() => setMode((current) => current === "eraser" ? "locked" : "eraser")}
          className={`${controlBase} ${mode === "eraser" ? selectedToolClass : idleToolClass}`}
        >
          <Eraser className="h-4 w-4" />
          ممحاة
        </button>
        <button
          type="button"
          aria-pressed={mode === "locked"}
          aria-label={mode === "locked" ? "الرسم مقفول" : "قفل القلم"}
          title="أوقف الرسم لتتمكن من التمرير واختيار الإجابة"
          data-testid="button-exam-ink-lock"
          onClick={() => setMode("locked")}
          className={`${controlBase} ${mode === "locked" ? idleToolClass : "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300"}`}
        >
          {mode === "locked" ? <Lock className="h-4 w-4" /> : <Unlock className="h-4 w-4" />}
          قفل
        </button>
        <button
          type="button"
          aria-label="تراجع عن آخر خط"
          title="تراجع"
          data-testid="button-exam-ink-undo"
          disabled={!sketch.undo.length || !isReady}
          onClick={() => updateSketch(undoSketch)}
          className={`${controlBase} ${idleToolClass} disabled:cursor-not-allowed disabled:opacity-40`}
        >
          <Undo2 className="h-4 w-4" />
        </button>
        <button
          type="button"
          aria-label="إعادة آخر خط"
          title="إعادة"
          data-testid="button-exam-ink-redo"
          disabled={!sketch.redo.length || !isReady}
          onClick={() => updateSketch(redoSketch)}
          className={`${controlBase} ${idleToolClass} disabled:cursor-not-allowed disabled:opacity-40`}
        >
          <Redo2 className="h-4 w-4" />
        </button>
        <button
          type="button"
          aria-label="مسح كتابة هذا السؤال"
          title="مسح كتابة هذا السؤال"
          data-testid="button-exam-ink-clear"
          disabled={!sketch.strokes.length || !isReady}
          onClick={() => updateSketch(clearSketch)}
          className={`${controlBase} border-rose-500/30 bg-background text-rose-700 hover:bg-rose-500/10 dark:text-rose-300 disabled:cursor-not-allowed disabled:opacity-40`}
        >
          <Trash2 className="h-4 w-4" />
          مسح
        </button>
        <span
          role="status"
          aria-live="polite"
          className="mr-auto text-[10px] font-bold text-muted-foreground"
          data-testid="exam-ink-save-status"
        >
          {saved === false
            ? "تعذر الحفظ"
            : saved === true
              ? <>محفوظ على الجهاز<span className="hidden sm:inline"> · يحفظ تلقائيًا</span></>
              : "جارٍ تحميل الكتابة"}
        </span>
        <p className="w-full border-t border-border/70 px-1 pt-1 text-[10px] font-semibold leading-4 text-muted-foreground sm:text-[11px]">
          {mode === "locked"
            ? "اضغط «قلم» ثم اسحب على السؤال أو دائرة الإجابة؛ اضغط «قفل» للتمرير والاختيار."
            : mode === "pen"
              ? "القلم يعمل: اسحب بإصبعك أو الماوس على السؤال أو داخل دائرة الإجابة."
              : "الممحاة تعمل: اسحب فوق الخطوط التي تريد حذفها."}
        </p>
      </div>}

      <div ref={scrollRef} className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div ref={contentRef} className="relative min-h-full">
          {children}
          <canvas
            ref={canvasRef}
            aria-label="مساحة الكتابة على السؤال"
            data-testid="exam-ink-canvas"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={finishStroke}
            onLostPointerCapture={finishStroke}
            className={`absolute left-0 top-0 z-20 block max-w-none ${
              mode === "locked" || !isReady ? "pointer-events-none" : "pointer-events-auto"
            } ${mode === "eraser" ? "cursor-cell" : "cursor-crosshair"}`}
            style={{
              touchAction: mode === "locked" ? "pan-y" : "none",
              visibility: isReady ? "visible" : "hidden",
            }}
          />
        </div>
      </div>
    </div>
  );
}
