---
name: Monthly leaderboard and rewards
description: Ranking periods, score source, and administrator approval rules for monthly student awards
---

Rank each real, active student by the average percentage of their saved test results completed during the Riyadh calendar month. Use test count as the tie-breaker; do not use lifetime points or generated leaderboard rows.

**Why:** The user chose monthly average scores, and lifetime totals do not represent current-month performance.

**How to apply:** Aggregate saved `TestResult` records within Asia/Riyadh month boundaries and verify the account is an actual active student. Keep the current month provisional, and allow awards only after it closes.

Send the administrator the top-three report through the existing WhatsApp queue, then wait for individual rewards to be reviewed and approved in the admin dashboard. Send a student congratulations message only after a wallet credit or free subscription months have been applied successfully.

**Why:** The user selected a WhatsApp report followed by dashboard approval, and the WhatsApp connection does not support reply-based approval.

**How to apply:** Do not award automatically and do not parse WhatsApp replies as approval. Keep awards idempotent, retain paid subscription history, and honor WhatsApp opt-outs.
