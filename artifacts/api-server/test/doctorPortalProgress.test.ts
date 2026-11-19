import assert from "node:assert/strict";
import test from "node:test";
import {
  buildDoctorPortalQuizHistoryAppend,
  toDoctorPortalProgressResponse,
} from "../src/services/doctorPortalProgress.ts";

const oldAttempt = {
  score: 2,
  total: 4,
  attemptedAt: new Date("2026-11-20T09:00:00.000Z"),
};

test("legacy latest medical quiz results remain visible without fabricated attempts", () => {
  const result = toDoctorPortalProgressResponse({
    completedLessonIds: ["cell-membrane-lesson-02"],
    quizResults: new Map([["cell-membrane-lesson-02", oldAttempt]]),
  });

  assert.deepEqual(result.quizHistory, [{
    attemptId: "legacy:cell-membrane-lesson-02:2026-11-20T09:00:00.000Z",
    lessonId: "cell-membrane-lesson-02",
    score: 2,
    total: 4,
    attemptedAt: "2026-11-20T09:00:00.000Z",
  }]);
});

test("submitting again preserves the prior latest result and appends the new medical attempt", () => {
  const currentAttempt = {
    attemptId: "attempt-new",
    lessonId: "cell-membrane-lesson-02",
    score: 4,
    total: 4,
    attemptedAt: "2026-11-20T10:00:00.000Z",
  };
  const additions = buildDoctorPortalQuizHistoryAppend({
    quizResults: { "cell-membrane-lesson-02": oldAttempt },
    quizHistory: [],
  }, currentAttempt);

  assert.equal(additions.length, 2);
  assert.equal(additions[0].score, 2);
  assert.equal(additions[1].score, 4);
  assert.equal(additions[1].attemptId, "attempt-new");
});

test("stored medical history is kept and only the new attempt is appended", () => {
  const stored = {
    attemptId: "attempt-old",
    lessonId: "cell-membrane-lesson-02",
    ...oldAttempt,
  };
  const additions = buildDoctorPortalQuizHistoryAppend({
    quizResults: { "cell-membrane-lesson-02": oldAttempt },
    quizHistory: [stored],
  }, {
    attemptId: "attempt-new",
    lessonId: "cell-membrane-lesson-02",
    score: 3,
    total: 4,
    attemptedAt: "2026-11-20T10:00:00.000Z",
  });

  assert.deepEqual(additions.map((attempt) => attempt.attemptId), ["attempt-new"]);
});
