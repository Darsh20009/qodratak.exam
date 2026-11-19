import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
const account = readFileSync(new URL("../src/pages/student/AccountPage.tsx", import.meta.url), "utf8");
const trialAccess = readFileSync(
  new URL("../../api-server/src/middleware/studentTrialAccess.ts", import.meta.url),
  "utf8",
);
const logoutHook = readFileSync(new URL("../src/hooks/use-user.ts", import.meta.url), "utf8");
const doctorOtpRoute = readFileSync(
  new URL("../../api-server/src/routes/routes.ts", import.meta.url),
  "utf8",
);

test("expired trial accounts can still open account settings to sign out", () => {
  const allowlist = app.match(/const canUseExpiredTrialRoute = \[([\s\S]*?)\]\.includes\(cleanPath\)/);
  assert.ok(allowlist, "expired-trial route allowlist exists");
  assert.match(allowlist[1], /["']\/account["']/);
  assert.match(account, /onClick=\{\(\) => logout\(\)\}/);
});

test("expired trial middleware permits the server-backed logout request", () => {
  assert.match(trialAccess, /path === ["']\/api\/auth\/logout["']/);
  assert.match(logoutHook, /fetch\(["']\/api\/auth\/logout["']/);
});

test("the first verified private doctor login receives only the standard trial", () => {
  const provision = doctorOtpRoute.match(/if \(!resolvedMongoUser && !localUser && purpose === 'login' && isDoctorPortalPhone\(verification\.phone\)\) \{([\s\S]*?)\n        \}/);
  assert.ok(provision, "private-account provisioning branch exists");
  assert.match(provision[1], /TRIAL_CONFIG\.TRIAL_DURATION_DAYS/);
  assert.match(provision[1], /trialUsed:\s*true/);
  assert.match(provision[1], /type:\s*'free_trial'/);
  assert.match(trialAccess, /trialUsed:\s*\{\s*\$ne:\s*true/);
});

test("account subscription display reads the live server entitlement", () => {
  assert.match(account, /useSubscription\(\)/);
  assert.match(account, /isTrialActive/);
  assert.match(account, /trialEndDate/);
  assert.match(account, /isExpired/);
});
