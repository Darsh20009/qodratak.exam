import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const examLayout = await readFile(new URL("../src/components/QiyasExamLayout.tsx", import.meta.url), "utf8");
const inkSurface = await readFile(new URL("../src/components/exam/ExamInkSurface.tsx", import.meta.url), "utf8");
const qiyasExam = await readFile(new URL("../src/pages/QiyasExamPage.tsx", import.meta.url), "utf8");
const trainingHub = await readFile(new URL("../src/pages/TrainingHubPage.tsx", import.meta.url), "utf8");
const coursePractice = await readFile(new URL("../src/pages/student/CoursePracticePage.tsx", import.meta.url), "utf8");
const foundationBank = await readFile(new URL("../src/pages/student/FoundationBankTestPage.tsx", import.meta.url), "utf8");
const adaptiveTest = await readFile(new URL("../src/pages/AdaptiveTestPage.tsx", import.meta.url), "utf8");
const paperAnswerInput = await readFile(new URL("../src/components/paper-exam/AnswerInputStep.tsx", import.meta.url), "utf8");
const examNotebook = await readFile(new URL("../src/components/exam/ExamNotebook.tsx", import.meta.url), "utf8");

test("computerized exams keep selectable options without a separate answer sheet", () => {
  assert.match(examLayout, /<ExamInkSurface[\s\S]*?storageKey=\{resolvedAnnotationStorageKey\}/);
  assert.doesNotMatch(examLayout, /data-testid="exam-answer-bubble-sheet"/);
  assert.match(examLayout, /data-testid="exam-answer-options"/);
  assert.match(examLayout, /data-testid=\{`exam-answer-option-\$\{idx\}`\}/);
  assert.match(examLayout, /onClick=\{\(\) => onSelectAnswer\(idx\)\}/);
  assert.doesNotMatch(adaptiveTest, /data-testid="adaptive-answer-bubble-sheet"/);
  assert.match(adaptiveTest, /data-testid=\{`option-\$\{idx\}`\}/);
  assert.match(adaptiveTest, /onClick=\{\(\) => handleOptionSelect\(idx\)\}/);
  assert.match(inkSurface, /data-testid="exam-ink-canvas"/);
  assert.match(inkSurface, /data-testid="button-exam-ink-pen"/);
  assert.match(inkSurface, /data-testid="button-exam-ink-eraser"/);
  assert.match(inkSurface, /data-testid="button-exam-ink-lock"/);
  assert.match(inkSurface, /saveExamQuestionAnnotations/);
  assert.match(inkSurface, /observe\(content\)/);
  assert.match(inkSurface, /القلم يعمل/);
  assert.match(qiyasExam, /qiyasExamInk:v1:\$\{String\(user\.id\)\}:\$\{selectedExam\.id\}:\$\{examAttemptIdRef\.current/);
  assert.match(trainingHub, /data-testid="training-ink-tools-help"/);
  assert.match(coursePractice, /annotationStorageKey=\{user\?\.id && test/);
  assert.match(foundationBank, /foundation-bank:\$\{lesson\._id\}:\$\{submissionId\.current\}/);
  assert.match(adaptiveTest, /<ExamInkSurface/);
  assert.match(adaptiveTest, /adaptive:\$\{sessionIdRef\.current\}/);
});

test("mobile computerized exams expose a bottom-sheet writing and drawing notebook", () => {
  assert.match(examLayout, /data-testid="button-exam-notebook-mobile"/);
  assert.match(examLayout, /onClick=\{\(\) => setShowNotebook\(true\)\}/);
  assert.match(examNotebook, /fixed inset-x-0 bottom-0 z-\[70\] max-h-\[82dvh\] w-full/);
  assert.match(examNotebook, /fixed inset-0 z-\[69\] bg-slate-950\/35 md:hidden/);
  assert.match(examNotebook, /data-testid="exam-notebook-canvas"/);
  assert.match(examNotebook, /data-testid="button-notebook-pen"/);
  assert.match(examNotebook, /data-testid="button-notebook-eraser"/);
  assert.match(examNotebook, /data-testid="button-notebook-clear"/);
});

test("paper simulation supports saved pen work on questions and freehand answer-sheet shading", () => {
  assert.match(paperAnswerInput, /qodratak\.paperExamInk:v1:\$\{String\(user\.id\)\}:\$\{exam\.id\}/);
  assert.match(paperAnswerInput, /questionKey=\{`paper-question-\$\{questionNumber\}`\}/);
  assert.match(paperAnswerInput, /questionKey="paper-answer-sheet"/);
  assert.match(paperAnswerInput, /data-answer-bubble-question=\{questionNumber\}/);
  assert.match(paperAnswerInput, /onSelectAnswer=\{\(choiceIndex, questionNumber\)/);
  assert.match(inkSurface, /findAnswerBubbleHitTarget/);
});
