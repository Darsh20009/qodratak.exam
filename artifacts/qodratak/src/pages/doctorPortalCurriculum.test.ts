import assert from "node:assert/strict";
import test from "node:test";
import { doctorPortalCourseLessonEnglish } from "./doctorPortalCourseLessonsEnglish";
import { doctorPortalEnglishYearLessons, doctorPortalEnglishYearModules } from "./doctorPortalEnglishYears";
import { doctorPortalIllustrationLessonIds } from "./DoctorPortalIllustration";

const yearLessonIds = [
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
];

test("English medical path has six translated year modules", () => {
  assert.deepEqual(Object.keys(doctorPortalEnglishYearModules), [
    "year-1",
    "year-2",
    "year-3",
    "year-4",
    "year-5",
    "year-6",
  ]);
});

test("each new year lesson has English sections, quiz, and an original illustration", () => {
  const illustrated = new Set(doctorPortalIllustrationLessonIds);
  for (const lessonId of yearLessonIds) {
    const lesson = doctorPortalEnglishYearLessons[lessonId];
    assert.ok(lesson, `missing English lesson ${lessonId}`);
    assert.ok(lesson.title.length > 5);
    assert.ok(lesson.sections.length >= 3, `${lessonId} needs translated sections`);
    assert.equal(Object.keys(lesson.questions).length, 3, `${lessonId} needs translated quiz questions`);
    assert.ok(illustrated.has(lessonId), `${lessonId} needs an illustration`);
  }
});

test("Cell Membrane page has a full English translation and a membrane diagram", () => {
  const lesson = doctorPortalCourseLessonEnglish["cell-membrane-lesson-02"];
  assert.ok(lesson);
  assert.equal(lesson.title, "Cell Membrane");
  assert.equal(lesson.sections.length, 5);
  assert.equal(Object.keys(lesson.questions).length, 25);
  assert.ok(doctorPortalIllustrationLessonIds.includes("cell-membrane-lesson-02"));
});
