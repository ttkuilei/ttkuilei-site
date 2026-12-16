import test from "node:test";
import assert from "node:assert/strict";
import { fetchVideoDetails, normalizeVideoDetail } from "../scripts/adapters/bilibili.mjs";

test("Bilibili detail normalizes publish date, cover and optional metrics", () => {
  const video = normalizeVideoDetail({ bvid: "BV1test", title: "测试视频", pubdate: 1_767_225_600, duration: 92, pic: "http://i0.hdslb.com/a.jpg", stat: { view: 120, like: 18, danmaku: null, favorite: 9, coin: 7 } });
  assert.equal(video.publishedAt, "2026-01-01");
  assert.equal(video.coverUrl, "https://i0.hdslb.com/a.jpg");
  assert.equal(video.stats.likes, 18);
  assert.equal(video.stats.danmaku, null);
});

test("a video API failure keeps the previous snapshot and reports a warning", async () => {
  const old = { BV1test: { titleZh: "旧标题", publishedAt: "2026-01-01", stats: { views: 3 } } };
  const result = await fetchVideoDetails(["BV1test"], { existing: old, env: {}, delayMs: 0, fetchImpl: async () => new Response("failed", { status: 503 }) });
  assert.deepEqual(result.details, old);
  assert.match(result.warnings[0], /保留旧快照/);
});
