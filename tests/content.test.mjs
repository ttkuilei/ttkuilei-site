import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { loadContent } from "../scripts/lib/content.mjs";
import { renderPage } from "../scripts/render.mjs";

test("hidden videos stay out of collections and all videos, and series names are not joined", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "ttkuilei-content-"));
  try {
    await mkdir(path.join(root, "data"), { recursive: true });
    const video = (id, title) => ({
      id,
      provider: "bilibili",
      title: { zh: title },
      url: `https://www.bilibili.com/video/${id}`,
      coverUrl: null,
      publishedAt: "2026-12-17",
      durationSeconds: 60,
      stats: { views: 1, likes: 1, danmaku: 1 }
    });
    const files = {
      "categories.json": [],
      "profile.json": {},
      "pbs.json": [],
      "segments.json": [],
      "collections.json": [
        { id: "actual", title: "真实合集", type: "collection", sort: 1, expectedCount: 1 },
        { id: "ignored-series", title: "不应显示的系列", type: "series", sort: 2, expectedCount: 1 }
      ],
      "videos.json": {
        syncedAt: "2026-12-17T00:00:00.000Z",
        memberships: {
          actual: [
            ["BVvisible", "可见视频", "2026-12-17", 60],
            ["BVhidden", "隐藏视频", "2026-12-16", 60]
          ],
          "ignored-series": [["BVvisible", "可见视频", "2026-12-17", 60]]
        },
        hiddenVideoIds: ["BVhidden"],
        stats: {}
      },
      "all-videos.json": {
        syncedAt: "2026-12-17T00:00:00.000Z",
        videos: [video("BVvisible", "可见视频"), video("BVhidden", "隐藏视频")]
      },
      "leaderboard.json": { runs: [], verifiableRuns: [] },
      "sync-state.json": { updatedAt: "2026-12-17T00:00:00.000Z" }
    };
    await Promise.all(Object.entries(files).map(([name, value]) => writeFile(path.join(root, "data", name), JSON.stringify(value))));

    const content = await loadContent(root);
    assert.deepEqual(content.memberships.filter((item) => item.collectionId === "actual").map((item) => item.videoId), ["BVvisible"]);
    assert.deepEqual(content.allVideos.map((item) => item.id), ["BVvisible"]);
    const html = renderPage(content, "zh", "videos");
    assert.match(html, />真实合集</);
    assert.doesNotMatch(html, /不应显示的系列/);
    assert.doesNotMatch(html, /真实合集 \/ /);
    assert.doesNotMatch(html, /数据-video-id="BVhidden"|data-video-id="BVhidden"/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
