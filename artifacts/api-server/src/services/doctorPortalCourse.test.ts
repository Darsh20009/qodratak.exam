import assert from "node:assert/strict";
import test from "node:test";
import { SubmitDoctorPortalQuizBody } from "@workspace/api-zod";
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
    "gross-anatomy-foundations",
    "histology-embryology",
    "biochemistry-metabolism",
    "cardiovascular-physiology",
    "renal-endocrine-physiology",
    "neuroscience-foundations",
    "microbiology-immunology",
    "pathology-principles",
    "pharmacology-foundations",
    "clinical-assessment-foundations",
    "diagnostics-imaging-literacy",
    "medicine-surgery-framework",
    "internal-medicine-systems",
    "pediatrics-obstetrics",
    "mental-health-community-care",
    "emergency-integrated-care",
    "public-health-epidemiology",
    "clinical-research-ethics",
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

test("six-year medical path has six populated stages and complete lessons", () => {
  const yearModules = doctorPortalCourse.modules.filter((module) => /^year-[1-6]$/.test(module.id));
  assert.equal(yearModules.length, 6);
  assert.deepEqual(yearModules.map((module) => module.id), [
    "year-1",
    "year-2",
    "year-3",
    "year-4",
    "year-5",
    "year-6",
  ]);

  const lessonIds = new Set<string>();
  for (const module of yearModules) {
    assert.equal(module.lessons.length, 3, `${module.id} should contain three lessons`);
    for (const lesson of module.lessons) {
      assert.equal(lessonIds.has(lesson.id), false, `duplicate lesson ${lesson.id}`);
      lessonIds.add(lesson.id);
      assert.ok(lesson.sections.length >= 3, `${lesson.id} needs explanatory sections`);
      assert.equal(lesson.questions.length, 3, `${lesson.id} needs a three-question quiz`);
      assert.ok(lesson.references.length > 0, `${lesson.id} needs an external reference`);
      assert.ok(lesson.questions.every((question) => question.options.length >= 3));
      const answers = lesson.questions.map((question) => ({
        questionId: question.id,
        selectedOptionIndex: question.correctOptionIndex,
      }));
      assert.equal(gradeDoctorPortalQuiz(lesson, answers)?.score, 3);
    }
  }
  assert.equal(lessonIds.size, 18);
});

test("Cell Membrane lesson includes every PDF quiz and the API accepts all 25 answers", () => {
  const lesson = findDoctorPortalLesson("cell-membrane-lesson-02");
  assert.ok(lesson);
  assert.equal(lesson.title, "Cell Membrane — الحصة ٢");
  assert.equal(lesson.sections.length, 5);
  assert.equal(lesson.questions.length, 25);
  assert.equal(lesson.questions.filter((question) => question.id.includes("-mcq-")).length, 10);
  assert.equal(lesson.questions.filter((question) => question.id.includes("-fill-")).length, 10);
  assert.equal(lesson.questions.filter((question) => question.id.includes("-review-")).length, 5);
  const answers = lesson.questions.map((question) => ({
    questionId: question.id,
    selectedOptionIndex: question.correctOptionIndex,
  }));
  assert.equal(SubmitDoctorPortalQuizBody.safeParse({ answers }).success, true);
  assert.equal(gradeDoctorPortalQuiz(lesson, answers)?.score, 25);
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
