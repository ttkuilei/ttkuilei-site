import test from "node:test";
import assert from "node:assert/strict";
import { combineCommunityLeaderboard, mergeCommunityLeaderboard, parseCommunityDate, parseCommunityLeaderboard, parseCsv, parseVerifiableLeaderboard } from "../scripts/lib/community-leaderboard.mjs";

const csv = [
  '"26.4"',
  '"","","Runner","","Verifiable?","Link","","","Runner","","Verifiable?","Link"',
  '"1","21 Jan 2025","Feinberg","5:13:10","Verified","https://youtu.be/old","1","16 Dec 2026","ttkuilei","7:13:53","No (Used SQ)","https://youtu.be/yt"',
  '"2","6 Dec 2026","WesternOrange","6:38:21","Yes","","2","11 Dec 2026","InFectDilu","15:51:48","Yes","https://www.bilibili.com/video/demo"'
].join("\r\n");

test("community CSV parses into split-aware runs", () => {
  assert.equal(parseCommunityDate("21 Jan 2025"), "2025-01-21");
  assert.equal(parseCommunityDate("2026-12-16"), "2026-12-16");
  const segments = [{ id: "1.21-1.21.5" }, { id: "26.4" }];
  const runs = parseCommunityLeaderboard(csv, segments);
  assert.equal(runs.length, 4);
  const noRun = runs.find((run) => run.runner === "ttkuilei");
  assert.deepEqual({ segmentId: noRun.segmentId, status: noRun.status, reason: noRun.reason, timeMs: noRun.timeMs }, {
    segmentId: "26.4", status: "no", reason: "Used SQ", timeMs: 26033000
  });
});

test("merge preserves manual fields and stable managed IDs", () => {
  const existing = [
    { id: "combined-26.4-2", segmentId: "26.4", rulesetId: "26.4", status: "yes", reason: "", runner: "ttkuilei", date: "2026-12-16", time: "7:13:53.000", videoUrl: "https://www.youtube.com/watch?v=custom", proofUrl: "https://proof", published: "FALSE" }
  ];
  const runs = [
    { segmentId: "26.4", rulesetId: "26.4", status: "no", reason: "Used SQ", runner: "ttkuilei", date: "2026-12-16", timeMs: 26033000, videoUrl: "https://youtu.be/yt" },
    { segmentId: "26.4", rulesetId: "26.4", status: "yes", reason: "", runner: "NewRunner", date: "2026-12-17", timeMs: 1000, videoUrl: "" }
  ];
  const merged = mergeCommunityLeaderboard(existing, runs);
  assert.equal(merged.rows.length, 2);
  assert.equal(merged.rows[0].id, "combined-26.4-2");
  assert.equal(merged.rows[0].videoUrl, "https://www.youtube.com/watch?v=custom");
  assert.equal(merged.rows[0].proofUrl, "https://proof");
  assert.equal(merged.rows[0].published, "FALSE");
  assert.equal(merged.rows[1].id.startsWith("community-26.4-"), true);
  assert.equal(merged.stats.added, 1);
  assert.equal(merged.stats.updated, 1);
});

test("CSV parser handles quoted commas and escaped quotes", () => {
  assert.deepEqual(parseCsv('a,"b,c","d""e"\r\n1,2,3'), [["a", "b,c", 'd"e'], ["1", "2", "3"]]);
});

test("verifiable and +unverifiable boards merge without duplicating runs", () => {
  const segments = [{ id: "1.21-1.21.5" }, { id: "26.4" }];
  const verifiableCsv = [
    '"26.4"',
    '"","","Runner","","Link","","","Runner","","Link"',
    '"1","21 Jan 2025","Feinberg","5:13:10","https://youtu.be/old","1","16 Dec 2026","ttkuilei","7:13:53","https://youtu.be/yt"',
    '"2","17 Dec 2026","sissmile","7:10:03","https://www.bilibili.com/video/new"'
  ].join("\n");
  const fullCsv = [
    '"26.4"',
    '"","","Runner","","Verifiable?","Link","","","Runner","","Verifiable?","Link"',
    '"1","21 Jan 2025","Feinberg","5:13:10","Verified","https://youtu.be/old","1","16 Dec 2026","ttkuilei","7:13:53","Yes","https://youtu.be/yt"',
    '"2","6 Dec 2026","WesternOrange","6:38:21","Yes","","2","30 Nov 2026","CountlessEel36","11:18:14","No (Used SQ)",""'
  ].join("\n");
  const merged = combineCommunityLeaderboard(
    parseVerifiableLeaderboard(verifiableCsv, segments),
    parseCommunityLeaderboard(fullCsv, segments)
  );
  assert.equal(merged.length, 5);
  assert.equal(merged.find((run) => run.runner === "Feinberg").status, "verified");
  assert.equal(merged.find((run) => run.runner === "sissmile").status, "yes");
  assert.equal(merged.find((run) => run.runner === "CountlessEel36").status, "no");
  assert.equal(merged.find((run) => run.runner === "CountlessEel36").reason, "Used SQ");
});
