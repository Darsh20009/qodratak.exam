---
name: Exam display mode
description: Fullscreen and dark-mode rules for the shared exam layout.
---

When the browser enters fullscreen during an exam, the shared exam layout should hide platform chrome such as the logo bars, sidebar, and mobile bottom navigation. The question surface remains usable and fills the viewport; its interface follows the selected theme.

**Why:** Students need an exam-only view; leaving platform chrome visible wastes space and makes the experience look inconsistent, especially when the app theme is dark.

**How to apply:** Track `fullscreenchange`, use the appropriate theme brand asset, remove fullscreen-only spacing, and exit fullscreen when the exam layout unmounts. Keep source question images/PDFs in their original colors and drawing paper white, rather than inverting content.

**Why the theme boundary changed:** The user requested dark-mode support across all pages. This supersedes the earlier fixed-light exam-interface convention, not the requirement to preserve question content or exam behavior.

## Exam workspace integrity

Fullscreen is a display choice, not a replacement for monitoring policy. Hide platform chrome, but retain the exam's own timer and answer/navigation controls. Scheduled exams that require fullscreen must keep that requirement.

**Why:** Expanding the workspace must not strand the student or weaken an existing monitored exam.

**How to apply:** Keep notebook tools inside the same page/window, independent of answer and timing state. Editing or selecting the student's own notebook text must not count as copying exam content; keep exemptions limited to that field. Notes are temporary section scratch work, explicitly disclosed and never sent for grading.

Computerized Qiyas and adaptive tests use their inline answer choices and must not display a separate bubble-sheet panel. Paper simulations and printable paper tests keep their answer sheets.

**Why:** The second answer panel duplicates the selectable choices and confused students; the user asked to remove it from computerized tests only.

**How to apply:** Keep answer options selectable in computerized runners, and scope bubble-sheet controls to paper simulation and print flows.

Each distinct student shell must supply a working exam-chrome context rather than rely on its default no-op value.

**Why:** Native fullscreen can succeed while the platform sidebar remains visible when a route bypasses the legacy layout's provider; type checking does not detect this missing runtime boundary.

**How to apply:** Verify the actual student shell used by each exam route and preserve exam state when context activation hides the surrounding navigation.

Question ink annotations are saved locally in the browser, scoped to the signed-in user and active attempt; they are not uploaded or included in grading. Drawing over an answer bubble explicitly selects that option as the answer.

**Why:** Students requested paper-like work that survives question navigation, while freeform scratch marks must remain separate from server-owned scoring.

**How to apply:** Keep pen strokes local and attempt-isolated, provide visible autosave status, and only change the answer when a pen stroke hits a designated answer bubble.

The `/training` destination is a hub, not a question runner. Annotation tools must be discoverable there and work in the actual student practice runners reached from it, with user- and attempt-scoped storage.

**Why:** Students may enter through the training hub or foundation practice, not only the Qiyas mock-exam route.

**How to apply:** Trace links from the training hub into each question runner, show a short pointer to the tools on the hub, and verify pen drawing and bubble selection inside those runners.

The paper simulation is a separate exam experience and must support both handwritten question work and freehand answer-sheet marking.

**Why:** The user expects paper-like pen and eraser tools in the simulated paper exam as well as in computerized practice.

**How to apply:** Keep question annotations isolated per question and attempt, and let answer-sheet strokes select the exact question and option without changing server-owned grading.

Mobile computerized exams must make the separate scratch notebook directly accessible and present it as a bottom sheet with writing, drawing, erasing, undo, and clear controls.

**Why:** The desktop exam toolbar is hidden on narrow screens, so a desktop-only notebook trigger leaves mobile students without an obvious scratch workspace.

**How to apply:** Keep the mobile notebook button in the visible exam header and retain direct annotation tools on the question surface.