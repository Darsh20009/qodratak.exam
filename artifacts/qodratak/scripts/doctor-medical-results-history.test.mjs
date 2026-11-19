import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const page = readFileSync(new URL("../src/pages/DoctorPortalPage.tsx", import.meta.url), "utf8");
const english = readFileSync(new URL("../src/pages/doctorPortalEnglish.ts", import.meta.url), "utf8");
const api = readFileSync(new URL("../../api-server/src/routes/doctorPortal.ts", import.meta.url), "utf8");

test("medical progress shows an account-scoped result history with score and attempt date", () => {
  assert.match(page, /portal\?\.progress\.quizHistory/);
  assert.match(page, /data-testid="doctor-medical-results-history"/);
  assert.match(page, /formatAttemptDate\(attempt\.attemptedAt\)/);
  assert.match(page, /attempt\.score\} \/ \{attempt\.total/);
  assert.match(page, /copy\.noSavedResults/);
  assert.match(english, /resultsHistoryTitle/);
});

test("each doctor quiz submission appends a medical-only attempt while retaining latest summaries", () => {
  assert.match(api, /buildDoctorPortalQuizHistoryAppend/);
  assert.match(api, /\$push:\s*\{\s*quizHistory:/);
  assert.match(api, /\[`quizResults\.\$\{lesson\.id\}`\]/);
});
