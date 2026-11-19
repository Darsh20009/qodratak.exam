import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const admin = await readFile(new URL("../src/pages/admin/AdminDashboard.tsx", import.meta.url), "utf8");
const institution = await readFile(new URL("../src/pages/InstitutionPortalPage.tsx", import.meta.url), "utf8");
const panel = await readFile(new URL("../src/components/RoleGuidesPanel.tsx", import.meta.url), "utf8");

test("admin and institution guides have one dedicated destination each", () => {
  assert.match(admin, /key: 'role-guide', icon: Video, label: 'دليل فيديوهات الإدارة'/);
  assert.match(admin, /activeTab === 'role-guide'[\s\S]*?RoleGuidesPanel audience="admin"/);
  assert.match(institution, /"guides"/);
  assert.match(institution, /tab === "guides"[\s\S]*?RoleGuidesPanel audience="institution"/);
  assert.match(panel, /شاهد الشرح من هنا فقط/);
});

test("the dedicated guide panel only embeds the role-specific film", () => {
  assert.match(panel, /<RoleGuideFilm audience=\{audience\} viewerId=\{viewerId\} \/>/);
  assert.doesNotMatch(panel, /<video\b/);
});
