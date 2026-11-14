import assert from "node:assert/strict";
import test from "node:test";
import {
  doctorPortalCourse,
  findDoctorPortalLesson,
  gradeDoctorPortalQuiz,
  normalizeDoctorPortalPhone,
  publicDoctorPortalCourse,
} from "./doctorPortalCourse";

test("normalizes Saudi numbers to one server-side comparison form", () => {
  assert.equal(normalizeDoctorPortalPhone("+966 50 184 5853"), "+966501845853");
  assert.equal(normalizeDoctorPortalPhone("0501845853"), "+966501845853");
  assert.equal(normalizeDoctorPortalPhone("966501845853"), "+966501845853");
  assert.equal(normalizeDoctorPortalPhone(""), "");
});

test("public course payload never contains answer keys or explanations", () => {
  const serialized = JSON.stringify(publicDoctorPortalCourse());
  assert.equal(serialized.includes("correctOptionIndex"), false);
  assert.equal(serialized.includes('"explanation"'), false);
  assert.equal(serialized.includes("learning-q1"), true);
  assert.ok(doctorPortalCourse.modules.length >= 5);
});

test("new foundation lessons include complete, gradable quizzes", () => {
  for (const lessonId of [
    "dna-to-protein",
    "cellular-energy",
    "circulation-basics",
    "respiration-basics",
    "digestion-basics",
  ]) {
    const lesson = findDoctorPortalLesson(lessonId);
    assert.ok(lesson, `missing lesson ${lessonId}`);
    assert.equal(lesson.questions.length, 3);
    assert.ok(lesson.sections.length >= 3);
    const answers = lesson.questions.map((question) => ({
      questionId: question.id,
      selectedOptionIndex: question.correctOptionIndex,
    }));
    const result = gradeDoctorPortalQuiz(lesson, answers);
    assert.equal(result?.score, 3);
    assert.equal(result?.total, 3);
  }
});

test("grades complete unique answer sets and rejects omissions or duplicates", () => {
  const lesson = findDoctorPortalLesson("learning-medicine");
  assert.ok(lesson);
  const allCorrect = lesson.questions.map((question) => ({
    questionId: question.id,
    selectedOptionIndex: question.correctOptionIndex,
  }));
  const result = gradeDoctorPortalQuiz(lesson, allCorrect);
  assert.equal(result?.score, lesson.questions.length);
  assert.equal(result?.total, lesson.questions.length);
  assert.equal(gradeDoctorPortalQuiz(lesson, allCorrect.slice(1)), null);
  assert.equal(
    gradeDoctorPortalQuiz(lesson, [...allCorrect, allCorrect[0]]),
    null,
  );
});
