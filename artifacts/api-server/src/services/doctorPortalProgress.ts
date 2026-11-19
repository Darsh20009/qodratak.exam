export type DoctorPortalQuizSummary = {
  lessonId: string;
  score: number;
  total: number;
  attemptedAt: string;
};

export type DoctorPortalQuizHistoryEntry = DoctorPortalQuizSummary & {
  attemptId: string;
};

type RawProgress = {
  completedLessonIds?: unknown;
  quizResults?: unknown;
  quizHistory?: unknown;
};

function entriesOf(value: unknown): Array<[string, any]> {
  if (value instanceof Map) return Array.from(value.entries());
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return Object.entries(value);
  }
  return [];
}

function normalizeSummary(lessonId: string, value: any): DoctorPortalQuizSummary | null {
  if (!lessonId || !value || typeof value !== "object") return null;
  const score = Number(value.score);
  const total = Number(value.total);
  const attemptedAtDate = new Date(value.attemptedAt);
  if (
    !Number.isFinite(score) ||
    !Number.isFinite(total) ||
    total < 1 ||
    !Number.isFinite(attemptedAtDate.getTime())
  ) {
    return null;
  }
  return { lessonId, score, total, attemptedAt: attemptedAtDate.toISOString() };
}

function summaryKey(summary: DoctorPortalQuizSummary) {
  return `${summary.lessonId}\u0000${summary.attemptedAt}`;
}

function normalizeHistory(value: unknown): DoctorPortalQuizHistoryEntry[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry: any) => {
    const summary = normalizeSummary(entry?.lessonId, entry);
    if (!summary) return [];
    const attemptId = String(entry?.attemptId || `legacy:${summary.lessonId}:${summary.attemptedAt}`);
    return [{ ...summary, attemptId }];
  });
}

export function toDoctorPortalProgressResponse(progress?: RawProgress | null) {
  const quizResults = entriesOf(progress?.quizResults)
    .map(([lessonId, value]) => normalizeSummary(lessonId, value))
    .filter((summary): summary is DoctorPortalQuizSummary => Boolean(summary));
  const historyById = new Map<string, DoctorPortalQuizHistoryEntry>();
  for (const entry of normalizeHistory(progress?.quizHistory)) {
    if (!historyById.has(entry.attemptId)) historyById.set(entry.attemptId, entry);
  }
  const quizHistory = Array.from(historyById.values());
  const knownAttempts = new Set(quizHistory.map(summaryKey));

  // Old progress documents only kept the latest attempt per lesson. Preserve
  // that known result in the visible history without inventing earlier tries.
  for (const summary of quizResults) {
    if (knownAttempts.has(summaryKey(summary))) continue;
    quizHistory.push({
      ...summary,
      attemptId: `legacy:${summary.lessonId}:${summary.attemptedAt}`,
    });
    knownAttempts.add(summaryKey(summary));
  }

  return {
    completedLessonIds: Array.isArray(progress?.completedLessonIds)
      ? progress.completedLessonIds.filter((value): value is string => typeof value === "string")
      : [],
    quizResults,
    quizHistory,
  };
}

export function buildDoctorPortalQuizHistoryAppend(
  previousProgress: RawProgress | null | undefined,
  currentAttempt: DoctorPortalQuizHistoryEntry,
): DoctorPortalQuizHistoryEntry[] {
  const rawHistory = normalizeHistory(previousProgress?.quizHistory);
  const rawHistoryKeys = new Set(rawHistory.map(summaryKey));
  const progress = toDoctorPortalProgressResponse(previousProgress);
  const previousLatest = progress.quizResults.find(
    (result) => result.lessonId === currentAttempt.lessonId,
  );
  const additions: DoctorPortalQuizHistoryEntry[] = [];

  if (previousLatest && !rawHistoryKeys.has(summaryKey(previousLatest))) {
    additions.push({
      ...previousLatest,
      attemptId: `legacy:${previousLatest.lessonId}:${previousLatest.attemptedAt}`,
    });
  }

  additions.push(currentAttempt);
  return additions;
}
