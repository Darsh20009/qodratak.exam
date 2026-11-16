import assert from "node:assert/strict";
import test from "node:test";
import {
  currentRiyadhMonth,
  isClosedRiyadhMonth,
  leaderboardMonthKey,
  rankMonthlyLeaderboardEntries,
  reportMonthDue,
  riyadhMonthBounds,
} from "./monthlyLeaderboardService";

test("monthly leaderboard bounds follow Riyadh calendar months", () => {
  const november = riyadhMonthBounds(2026, 11);
  assert.equal(november.start.toISOString(), "2026-10-31T21:00:00.000Z");
  assert.equal(november.end.toISOString(), "2026-11-30T21:00:00.000Z");

  const february = riyadhMonthBounds(2024, 2);
  assert.equal(february.end.toISOString(), "2024-02-29T21:00:00.000Z");
});

test("month key and current month are calculated in Asia/Riyadh", () => {
  assert.equal(leaderboardMonthKey({ year: 2026, month: 3 }), "2026-03");
  assert.deepEqual(currentRiyadhMonth(new Date("2026-11-30T21:01:00.000Z")), {
    year: 2026,
    month: 12,
  });
});

test("monthly report is due after 20:00 Riyadh on month-end, with a next-day recovery", () => {
  assert.equal(reportMonthDue(new Date("2026-11-30T16:59:00.000Z")), null);
  assert.deepEqual(reportMonthDue(new Date("2026-11-30T17:01:00.000Z")), { year: 2026, month: 11 });
  assert.deepEqual(reportMonthDue(new Date("2026-12-01T00:30:00.000Z")), { year: 2026, month: 11 });
});

test("only completed Riyadh months can be awarded", () => {
  const now = new Date("2026-11-30T21:01:00.000Z");
  assert.equal(isClosedRiyadhMonth(2026, 11, now), true);
  assert.equal(isClosedRiyadhMonth(2026, 12, now), false);
  assert.equal(isClosedRiyadhMonth(2027, 1, now), false);
});

test("students rank by the unrounded monthly average, then test count", () => {
  const idA = "a00000000000000000000001";
  const idB = "b00000000000000000000002";
  const idC = "c00000000000000000000003";
  const entries = rankMonthlyLeaderboardEntries(
    [
      { _id: idB, averageScore: 92.41, testCount: 5 },
      { _id: idA, averageScore: 92.44, testCount: 1 },
      { _id: idC, averageScore: 92.44, testCount: 3 },
      { _id: "d00000000000000000000004", averageScore: 100, testCount: 1 },
    ],
    [
      { _id: idA, username: "A" },
      { _id: idB, username: "B" },
      { _id: idC, username: "C" },
    ],
  );

  assert.deepEqual(
    entries.map(({ userId, currentRank, averageScore }) => ({ userId, currentRank, averageScore })),
    [
      { userId: idC, currentRank: 1, averageScore: 92.4 },
      { userId: idA, currentRank: 2, averageScore: 92.4 },
      { userId: idB, currentRank: 3, averageScore: 92.4 },
    ],
  );
});
