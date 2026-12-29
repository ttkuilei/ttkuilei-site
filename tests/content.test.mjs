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
    const video = (id, title, publishedAt = "2026-12-17", views = 1) => ({
      id,
      provider: "bilibili",
      title: { zh: title },
      url: `https://www.bilibili.com/video/${id}`,
      coverUrl: null,
      publishedAt,
      durationSeconds: 60,
      stats: { views, likes: 1, danmaku: 1 }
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
            ["BVhidden", "隐藏视频", "2026-12-16", 60],
            ["BVcollectionOnly", "仅合集缓存", "2026-12-16", 120]
          ],
          "ignored-series": [["BVvisible", "可见视频", "2026-12-17", 60]]
        },
        hiddenVideoIds: ["BVhidden"],
        stats: {
          BVcollectionOnly: {
            titleEn: "Collection Only",
            coverUrl: "https://example.com/collection-only.jpg",
            stats: { views: 777, likes: 8, danmaku: 2 }
          }
        }
      },
      "all-videos.json": {
        syncedAt: "2026-12-17T00:00:00.000Z",
        videos: [
          video("BVvisible", "可见视频", "2026-12-17", 11),
          video("BVhidden", "隐藏视频", "2026-12-17", 99),
          video("BVorder2", "同一天第二", "2026-12-17", 12),
          video("BVorder3", "同一天第三", "2026-12-17", 13),
          video("BVorder4", "同一天第四", "2026-12-17", 14),
          video("BVorder5", "同一天第五", "2026-12-17", 15),
          video("BVorder6", "同一天第六", "2026-12-17", 16)
        ]
      },
      "leaderboard.json": { runs: [], verifiableRuns: [] },
      "blockspeedrun.json": {
        syncedAt: "2026-12-17T00:00:00.000Z",
        siteUrl: "https://blockspeedrun.com/",
        playlistUrl: "https://www.youtube.com/playlist?list=PLRhEK5493k2M",
        title: "Blockspeedrun",
        videos: [{
          id: "yt123456789",
          provider: "youtube",
          title: { zh: "测试视频", en: "Test Video" },
          url: "https://www.youtube.com/watch?v=yt123456789",
          coverUrl: "https://i.ytimg.com/vi/yt123456789/hqdefault.jpg",
          publishedAt: "",
          durationSeconds: 68,
          stats: { views: null, likes: null, danmaku: null }
        }]
      },
      "sync-state.json": { updatedAt: "2026-12-17T00:00:00.000Z" }
    };
    await Promise.all(Object.entries(files).map(([name, value]) => writeFile(path.join(root, "data", name), JSON.stringify(value))));

    const content = await loadContent(root);
    assert.deepEqual(content.memberships.filter((item) => item.collectionId === "actual").map((item) => item.videoId), ["BVvisible", "BVcollectionOnly"]);
    assert.deepEqual(content.allVideos.map((item) => item.id), ["BVvisible", "BVorder2", "BVorder3", "BVorder4", "BVorder5", "BVorder6", "BVcollectionOnly"]);
    const collectionOnly = content.allVideos.find((item) => item.id === "BVcollectionOnly");
    assert.equal(collectionOnly.title.en, "Collection Only");
    assert.equal(collectionOnly.stats.views, 777);
    assert.match(renderPage(content, "zh", "videos"), /BVcollectionOnly/);
    const html = renderPage(content, "zh", "videos");
    assert.match(html, />真实合集</);
    assert.doesNotMatch(html, /不应显示的系列/);
    assert.doesNotMatch(html, /真实合集 \/ /);
    assert.doesNotMatch(html, /数据-video-id="BVhidden"|data-video-id="BVhidden"/);
    assert.match(html, /data-original-order="0"/);
    const home = renderPage(content, "en", "home");
    assert.match(home, /Recently uploaded/);
    assert.doesNotMatch(home, /Recently published/);
    assert.doesNotMatch(home, /class="video-list-compact" data-live-stats/);
    assert.doesNotMatch(html, /data-live-stats/);
    const ids = (page) => [...page.matchAll(/data-video-id="(BV[0-9A-Za-z]+)"/g)].map((match) => match[1]);
    const homeIds = ids(home);
    assert.deepEqual(homeIds, ["BVvisible", "BVorder2", "BVorder3", "BVorder4", "BVorder5"]);
    assert.deepEqual(ids(html).slice(0, 5), homeIds);
    const visible = (page) => {
      const match = page.match(/data-video-id="BVvisible"[^>]*data-views="(\d+)" data-likes="(\d+)"/);
      return match ? [match[1], match[2]] : null;
    };
    assert.deepEqual(visible(home), visible(html));
    const projects = renderPage(content, "zh", "projects");
    assert.match(projects, /data-project-tab="blockspeedrun"/);
    assert.match(projects, /官网地址：<a href="https:\/\/blockspeedrun\.com\/"/);
    assert.match(projects, /合集链接：<a href="https:\/\/www\.youtube\.com\/playlist\?list=PLRhEK5493k2M"/);
    assert.match(projects, /https:\/\/www\.youtube\.com\/watch\?v=yt123456789/);
    assert.match(projects, /1:08/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
