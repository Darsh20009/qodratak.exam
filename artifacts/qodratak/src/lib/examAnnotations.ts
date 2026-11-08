import { emptySketch, type NotebookPoint, type NotebookSketch, type NotebookStroke } from "./examNotebook";

export interface ExamAnnotationStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

type StoredAnnotations = {
  version: 1;
  questions: Record<string, NotebookStroke[]>;
};

export interface AnnotationRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface AnswerBubbleRect {
  index: number;
  questionNumber?: number;
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface AnswerBubbleHit {
  index: number;
  questionNumber?: number;
}

const MAX_STROKES_PER_QUESTION = 1500;
const MAX_POINTS_PER_STROKE = 2000;

function validPoint(value: unknown): value is NotebookPoint {
  if (!value || typeof value !== "object") return false;
  const point = value as Partial<NotebookPoint>;
  return Number.isFinite(point.x) && Number.isFinite(point.y) &&
    (point.x as number) >= 0 && (point.x as number) <= 1 &&
    (point.y as number) >= 0 && (point.y as number) <= 1;
}

function validStroke(value: unknown): value is NotebookStroke {
  if (!value || typeof value !== "object") return false;
  const stroke = value as Partial<NotebookStroke>;
  return typeof stroke.color === "string" && stroke.color.length <= 32 &&
    Number.isFinite(stroke.size) && (stroke.size as number) > 0 && (stroke.size as number) <= 32 &&
    typeof stroke.erase === "boolean" && Array.isArray(stroke.points) &&
    stroke.points.length > 0 && stroke.points.length <= MAX_POINTS_PER_STROKE &&
    stroke.points.every(validPoint);
}

function parseStoredAnnotations(raw: string | null): StoredAnnotations {
  if (!raw || raw.length > 3_000_000) return { version: 1, questions: {} };
  try {
    const parsed = JSON.parse(raw) as Partial<StoredAnnotations>;
    if (parsed.version !== 1 || !parsed.questions || typeof parsed.questions !== "object") {
      return { version: 1, questions: {} };
    }
    const questions: Record<string, NotebookStroke[]> = {};
    for (const [key, strokes] of Object.entries(parsed.questions)) {
      if (Array.isArray(strokes)) {
        questions[key] = strokes.filter(validStroke).slice(-MAX_STROKES_PER_QUESTION);
      }
    }
    return { version: 1, questions };
  } catch {
    return { version: 1, questions: {} };
  }
}

export function getExamAnnotationStorage(): ExamAnnotationStorage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function readExamQuestionAnnotations(
  storage: ExamAnnotationStorage | null,
  storageKey: string | undefined,
  questionKey: string,
): NotebookSketch {
  if (!storage || !storageKey) return emptySketch();
  try {
    const record = parseStoredAnnotations(storage.getItem(storageKey));
    return {
      strokes: record.questions[questionKey] ?? [],
      undo: [],
      redo: [],
    };
  } catch {
    return emptySketch();
  }
}

export function saveExamQuestionAnnotations(
  storage: ExamAnnotationStorage | null,
  storageKey: string | undefined,
  questionKey: string,
  sketch: NotebookSketch,
): boolean {
  if (!storage || !storageKey) return false;
  try {
    const record = parseStoredAnnotations(storage.getItem(storageKey));
    record.questions[questionKey] = sketch.strokes.slice(-MAX_STROKES_PER_QUESTION);
    storage.setItem(storageKey, JSON.stringify(record));
    return true;
  } catch {
    return false;
  }
}

/** A pen stroke over a printed answer bubble selects that answer as well. */
export function findAnswerBubbleHitTarget(
  points: NotebookPoint[],
  surface: AnnotationRect,
  bubbles: AnswerBubbleRect[],
): AnswerBubbleHit | null {
  if (surface.width <= 0 || surface.height <= 0) return null;
  const screenPoints = points.map((point) => ({
    x: surface.left + point.x * surface.width,
    y: surface.top + point.y * surface.height,
  }));

  const segmentHitsRect = (
    start: { x: number; y: number },
    end: { x: number; y: number },
    left: number,
    top: number,
    right: number,
    bottom: number,
  ) => {
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    let minT = 0;
    let maxT = 1;
    const edges: Array<[number, number, number]> = [
      [-dx, start.x - left, left],
      [dx, right - start.x, right],
      [-dy, start.y - top, top],
      [dy, bottom - start.y, bottom],
    ];

    for (const [direction, distance] of edges) {
      if (direction === 0) {
        if (distance < 0) return false;
        continue;
      }
      const t = distance / direction;
      if (direction < 0) minT = Math.max(minT, t);
      else maxT = Math.min(maxT, t);
      if (minT > maxT) return false;
    }
    return true;
  };

  for (const bubble of bubbles) {
    const padding = 3;
    const left = bubble.left - padding;
    const top = bubble.top - padding;
    const right = bubble.right + padding;
    const bottom = bubble.bottom + padding;
    const hit = screenPoints.some((point) =>
      point.x >= left && point.x <= right && point.y >= top && point.y <= bottom
    ) || screenPoints.slice(1).some((point, index) =>
      segmentHitsRect(screenPoints[index], point, left, top, right, bottom)
    );
    if (hit) {
      return {
        index: bubble.index,
        ...(bubble.questionNumber === undefined ? {} : { questionNumber: bubble.questionNumber }),
      };
    }
  }
  return null;
}

export function findAnswerBubbleHit(
  points: NotebookPoint[],
  surface: AnnotationRect,
  bubbles: AnswerBubbleRect[],
): number | null {
  return findAnswerBubbleHitTarget(points, surface, bubbles)?.index ?? null;
}
