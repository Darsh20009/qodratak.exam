import assert from "node:assert/strict";
import test from "node:test";
import type { NotebookSketch } from "../src/lib/examNotebook";
import {
  findAnswerBubbleHit,
  findAnswerBubbleHitTarget,
  readExamQuestionAnnotations,
  saveExamQuestionAnnotations,
  type ExamAnnotationStorage,
} from "../src/lib/examAnnotations";

class MemoryStorage implements ExamAnnotationStorage {
  private readonly values = new Map<string, string>();

  getItem(key: string) {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string) {
    this.values.set(key, value);
  }
}

const stroke = {
  color: "#c2410c",
  size: 4,
  erase: false,
  points: [{ x: 0.25, y: 0.5 }, { x: 0.5, y: 0.75 }],
};

test("question annotations save by question and restore without crossing questions", () => {
  const storage = new MemoryStorage();
  const sketch: NotebookSketch = { strokes: [stroke], undo: [], redo: [] };

  assert.equal(saveExamQuestionAnnotations(storage, "attempt-1", "section-1:q-7", sketch), true);
  assert.deepEqual(readExamQuestionAnnotations(storage, "attempt-1", "section-1:q-7").strokes, [stroke]);
  assert.deepEqual(readExamQuestionAnnotations(storage, "attempt-1", "section-1:q-8").strokes, []);
  assert.deepEqual(readExamQuestionAnnotations(storage, "attempt-2", "section-1:q-7").strokes, []);
});

test("invalid or corrupted local annotations are ignored safely", () => {
  const storage = new MemoryStorage();
  storage.setItem("broken", '{"version":1,"questions":{"q":[{"bad":true}]}}');
  assert.deepEqual(readExamQuestionAnnotations(storage, "broken", "q").strokes, []);
  assert.equal(saveExamQuestionAnnotations(null, "broken", "q", { strokes: [stroke], undo: [], redo: [] }), false);
});

test("drawing through a paper answer bubble identifies the matching option", () => {
  const index = findAnswerBubbleHit(
    [{ x: 0.51, y: 0.5 }, { x: 0.55, y: 0.5 }],
    { left: 0, top: 0, width: 400, height: 200 },
    [
      { index: 0, left: 20, top: 80, right: 64, bottom: 124 },
      { index: 1, left: 190, top: 80, right: 234, bottom: 124 },
    ],
  );
  assert.equal(index, 1);
});

test("a fast pen stroke crossing a bubble still selects it between sampled points", () => {
  const result = findAnswerBubbleHit(
    [{ x: 0.1, y: 0.5 }, { x: 0.9, y: 0.5 }],
    { left: 0, top: 0, width: 400, height: 200 },
    [{ index: 3, left: 195, top: 80, right: 205, bottom: 120 }],
  );
  assert.equal(result, 3);
});

test("answer-sheet hits retain the question number for paper exam selection", () => {
  assert.deepEqual(
    findAnswerBubbleHitTarget(
      [{ x: 0.51, y: 0.5 }, { x: 0.55, y: 0.5 }],
      { left: 0, top: 0, width: 400, height: 200 },
      [{ index: 2, questionNumber: 17, left: 190, top: 80, right: 234, bottom: 124 }],
    ),
    { index: 2, questionNumber: 17 },
  );
});

test("annotation strokes outside the answer bubbles do not select an answer", () => {
  assert.equal(findAnswerBubbleHit(
    [{ x: 0.1, y: 0.2 }],
    { left: 0, top: 0, width: 400, height: 200 },
    [{ index: 0, left: 20, top: 80, right: 64, bottom: 124 }],
  ), null);
});
