import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const examLayout = await readFile(new URL("../src/components/QiyasExamLayout.tsx", import.meta.url), "utf8");
const inkSurface = await readFile(new URL("../src/components/exam/ExamInkSurface.tsx", import.meta.url), "utf8");
const qiyasExam = await readFile(new URL("../src/pages/QiyasExamPage.tsx", import.meta.url), "utf8");

test("Qiyas mock exams include saved drawing tools and hand-shaded answer bubbles", () => {
  assert.match(examLayout, /<ExamInkSurface[\s\S]*?storageKey=\{resolvedAnnotationStorageKey\}/);
  assert.match(examLayout, /data-testid="exam-answer-bubble-sheet"/);
  assert.match(examLayout, /data-answer-bubble-option=\{idx\}/);
  assert.match(inkSurface, /data-testid="exam-ink-canvas"/);
  assert.match(inkSurface, /data-testid="button-exam-ink-pen"/);
  assert.match(inkSurface, /data-testid="button-exam-ink-eraser"/);
  assert.match(inkSurface, /data-testid="button-exam-ink-lock"/);
  assert.match(inkSurface, /saveExamQuestionAnnotations/);
  assert.match(qiyasExam, /qiyasExamInk:v1:\$\{String\(user\.id\)\}:\$\{selectedExam\.id\}:\$\{examAttemptIdRef\.current/);
});
