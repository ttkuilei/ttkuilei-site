import test from "node:test";
import assert from "node:assert/strict";
import { bestRunsPerRunner, chooseLocalized, currentBest, isStale, pbSeries, rankLeaderboard, usedSegments, validDate, validatePB } from "../src/lib/core.mjs";

const records = [
  { id: "1", category: "AA", segmentId: "old", completedOn: "2025-01-01", timeMs: 500, videoId: "BV1", published: true },
  { id: "2", category: "AA_NO_THUNDER", segmentId: "old", completedOn: "2025-02-01", timeMs: 450, videoId: "BV1", published: true },
  { id: "3", category: "AA", segmentId: "new", completedOn: "2026-01-01", timeMs: 400, videoId: "BV2", published: true },
  { id: "4", category: "AA", segmentId: "new", completedOn: "2026-02-01", timeMs: 380, videoId: "BV3", published: false }
];

test("current best supports overall, category and split selection", () => {
  assert.equal(currentBest(records).id, "3");
  assert.equal(currentBest(records, { categories: ["AA_NO_THUNDER"] }).id, "2");
  assert.equal(currentBest(records, { categories: ["AA"], segmentId: "old" }).id, "1");
  assert.equal(currentBest(records, { categories: ["AA"], segmentId: "new" }).id, "3");
});

test("AA segments never connect to each other", () => {
  const series = pbSeries(records, "AA");
  assert.deepEqual(series.map((item) => item.segmentId), ["old", "new"]);
  assert.deepEqual(series[0].points.map((point) => point.valueMs), [500]);
  assert.deepEqual(series[1].points.map((point) => point.valueMs), [400]);
});

test("a no-thunder branch starts at ordinary AA and rejoins when ordinary AA improves", () => {
  const events = [
    { id: "a", category: "AA", segmentId: "s", completedOn: "2026-01-01", timeMs: 600, videoId: "BV1", published: true },
    { id: "b", category: "AA_NO_THUNDER", segmentId: "s", completedOn: "2026-02-01", timeMs: 570, videoId: "BV2", published: true },
    { id: "c", category: "AA", segmentId: "s", completedOn: "2026-03-01", timeMs: 540, videoId: "BV3", published: true }
  ];
  const [series] = pbSeries(events, "AA", "s");
  assert.deepEqual(series.points.map((point) => point.valueMs), [600, 540]);
  assert.deepEqual(series.dashedPaths[0].map((point) => point.valueMs), [600, 570, 540]);
  assert.equal(series.dashedPaths[0][0].branch, "standard");
  assert.equal(series.dashedPaths[0].at(-1).branch, "standard");
});

test("split filter changes points without calculating game-route segment times", () => {
  const series = pbSeries(records, "AA", "new");
  assert.equal(series.length, 1);
  assert.deepEqual(series[0].points.map((point) => point.id), ["3"]);
  assert.deepEqual(usedSegments(records), ["old", "new"]);
});

test("one video can back two different category records", () => {
  const sameVideo = records.filter((item) => item.videoId === "BV1");
  assert.deepEqual(sameVideo.map((item) => item.category), ["AA", "AA_NO_THUNDER"]);
});

test("leaderboard ranks all Check states together within split and ruleset", () => {
  const rows = [
    { id: "a", segmentId: "s", rulesetId: "r", status: "verified", timeMs: 100, published: true },
    { id: "b", segmentId: "s", rulesetId: "r", status: "yes", timeMs: 100, published: true },
    { id: "c", segmentId: "s", rulesetId: "r", status: "no", timeMs: 110, published: true },
    { id: "d", segmentId: "s", rulesetId: "r", status: "verified", timeMs: 90, published: true },
    { id: "e", segmentId: "s", rulesetId: "r", status: "yes", timeMs: 90, published: false }
  ];
  const ranked = rankLeaderboard(rows);
  assert.deepEqual(ranked.map((row) => [row.id, row.rank]), [["d", 1], ["a", 2], ["b", 2], ["c", 4]]);
});

test("each leaderboard view keeps only the runner's fastest PB", () => {
  const rows = [
    { id: "tt-no", segmentId: "s", rulesetId: "s", status: "no", runner: "ttkuilei", timeMs: 21825000, published: true },
    { id: "tt-compliant", segmentId: "s", rulesetId: "s", status: "yes", runner: "ttkuilei", timeMs: 27202000, published: true },
    { id: "mcq", segmentId: "s", rulesetId: "s", status: "verified", runner: "MCQWQovo", timeMs: 21411000, published: true },
    { id: "other", segmentId: "other", rulesetId: "other", status: "yes", runner: "ttkuilei", timeMs: 1000, published: true }
  ];
  assert.deepEqual(bestRunsPerRunner(rows).map((row) => row.id), ["tt-no", "mcq", "other"]);
  assert.deepEqual(bestRunsPerRunner(rows.filter((row) => row.status !== "no")).map((row) => row.id), ["tt-compliant", "mcq", "other"]);
  const combined = rankLeaderboard(bestRunsPerRunner(rows));
  assert.deepEqual(combined.map((row) => [row.runner, row.timeMs, row.rank]), [["MCQWQovo", 21411000, 1], ["ttkuilei", 21825000, 2], ["ttkuilei", 1000, 1]]);
});

test("PB validation requires a real AA split but not an Any split", () => {
  const segments = [{ id: "s" }];
  const categories = [{ id: "AA" }, { id: "AA_NO_THUNDER" }, { id: "ANY" }];
  assert.deepEqual(validatePB({ id: "x", category: "AA", segmentId: "s", completedOn: "2026-01-02", timeMs: 100, videoId: "BV1" }, categories, segments), []);
  assert.ok(validatePB({ id: "x", category: "AA", segmentId: "", completedOn: "2026-01-02", timeMs: 100, videoId: "BV1" }, categories, segments).length);
  assert.deepEqual(validatePB({ id: "x", category: "ANY", segmentId: null, completedOn: "2026-01-02", timeMs: 100, videoId: "BV1" }, categories, segments), []);
  assert.equal(validDate("2026-02-29"), false);
});

test("translation precedence and freshness remain unchanged", () => {
  assert.equal(chooseLocalized("原", { en: "人工" }, { en: "模型" }, "en"), "人工");
  assert.equal(chooseLocalized("原", {}, { en: "模型" }, "en"), "模型");
  assert.equal(chooseLocalized("原", {}, {}, "en"), "原");
  assert.equal(isStale("2026-12-16T06:00:00Z", new Date("2026-12-16T12:00:00Z")), false);
  assert.equal(isStale("2026-12-16T05:59:59Z", new Date("2026-12-16T12:00:00Z")), true);
});
