import { readFile } from "node:fs/promises";
import path from "node:path";
import { validatePB } from "../../src/lib/core.mjs";

async function json(root, relative) {
  return JSON.parse(await readFile(path.join(root, relative), "utf8"));
}

export async function loadContent(root) {
  const [categories, profile, rawPBs, segments, collections, videoData, leaderboard, syncState] = await Promise.all([
    json(root, "data/categories.json"),
    json(root, "data/profile.json"),
    json(root, "data/pbs.json"),
    json(root, "data/segments.json"),
    json(root, "data/collections.json"),
    json(root, "data/videos.json"),
    json(root, "data/leaderboard.json"),
    json(root, "data/sync-state.json")
  ]);
  const [allVideoData, twitchData, blockSpeedrun] = await Promise.all([
    readFile(path.join(root, "data/all-videos.json"), "utf8").then(JSON.parse).catch(() => null),
    json(root, "data/twitch-clips.json").catch(() => ({ syncedAt: null, clips: [] })),
    json(root, "data/blockspeedrun.json").catch(() => ({
      syncedAt: null,
      playlistId: "PLRhEK5493k2M",
      playlistUrl: "https://www.youtube.com/playlist?list=PLRhEK5493k2M",
      siteUrl: "https://blockspeedrun.com/",
      title: "Blockspeedrun",
      videos: []
    }))
  ]);
  const issues = [];
  const seen = new Set();
  const pbs = [];
  for (const record of rawPBs) {
    const errors = validatePB(record, categories, segments);
    if (seen.has(record.id)) errors.push(`重复 id ${record.id}`);
    if (errors.length) issues.push({ record: record.id || "(unknown)", errors });
    else {
      pbs.push(record);
      seen.add(record.id);
    }
  }
  const videos = [];
  const byId = new Map();
  const memberships = [];
  const hiddenVideoIds = [...new Set((videoData.hiddenVideoIds || []).filter(Boolean))];
  const hiddenVideoSet = new Set(hiddenVideoIds);
  const collectionIds = new Set(collections.filter((item) => item.hidden !== true).map((item) => item.id));
  for (const collection of collections.filter((item) => item.hidden !== true).sort((a, b) => a.sort - b.sort)) {
    const rows = videoData.memberships?.[collection.id] || [];
    rows.forEach(([videoId, titleZh, publishedAt, durationSeconds], index) => {
      if (hiddenVideoSet.has(videoId)) return;
      const stats = videoData.stats?.[videoId] || {};
      const metrics = stats.stats || stats;
      const video = byId.get(videoId) || {
        id: videoId,
        provider: "bilibili",
        title: { zh: titleZh, ...(stats.titleEn ? { en: stats.titleEn } : {}) },
        url: `https://www.bilibili.com/video/${videoId}`,
        coverUrl: stats.coverUrl || null,
        publishedAt,
        durationSeconds,
        stats: {
          views: metrics.views ?? null,
          likes: metrics.likes ?? null,
          danmaku: metrics.danmaku ?? null,
          favorites: metrics.favorites ?? null,
          coins: metrics.coins ?? null
        }
      };
      if (!byId.has(videoId)) {
        videos.push(video);
        byId.set(videoId, video);
      }
      memberships.push({ collectionId: collection.id, videoId, order: index + 1, video });
    });
  }
  for (const membership of memberships) {
    if (!collectionIds.has(membership.collectionId)) issues.push({ record: membership.videoId, errors: ["未知合集"] });
  }
  const pbsWithVersion = pbs.map((record) => {
    if (record.version) return record;
    const title = byId.get(record.videoId)?.title.zh
      || allVideoData?.videos?.find((video) => video.id === record.videoId)?.title?.zh
      || "";
    return { ...record, version: title.match(/\b(1\.21\.\d+|26\.\d+)\b/i)?.[1] || "" };
  });
  const availableVideos = allVideoData?.videos?.length ? allVideoData.videos : videos;
  const allVideoMap = new Map();
  for (const video of videos) {
    if (!hiddenVideoSet.has(video.id)) allVideoMap.set(video.id, video);
  }
  for (const video of availableVideos) {
    if (hiddenVideoSet.has(video.id)) continue;
    const cached = allVideoMap.get(video.id);
    if (!cached) {
      allVideoMap.set(video.id, video);
      continue;
    }
    const stats = { ...(cached.stats || {}) };
    for (const [key, value] of Object.entries(video.stats || {})) {
      if (value !== null && value !== undefined) stats[key] = value;
    }
    allVideoMap.set(video.id, {
      ...cached,
      ...video,
      title: { ...(cached.title || {}), ...(video.title || {}) },
      coverUrl: video.coverUrl || cached.coverUrl || null,
      publishedAt: video.publishedAt || cached.publishedAt,
      durationSeconds: video.durationSeconds || cached.durationSeconds,
      stats
    });
  }
  const allVideos = [...allVideoMap.values()]
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  return {
    categories,
    profile,
    pbs: pbsWithVersion,
    segments: [...segments].sort((a, b) => a.order - b.order),
    collections: [...collections].sort((a, b) => a.sort - b.sort),
    videos,
    allVideos,
    hiddenVideoIds,
    allVideosSyncedAt: allVideoData?.syncedAt || videoData.syncedAt,
    twitchClips: twitchData,
    blockSpeedrun,
    byVideoId: Object.fromEntries(byId),
    memberships,
    videosSyncedAt: videoData.syncedAt,
    videosSourceMode: videoData.sourceMode,
    leaderboard: {
      ...leaderboard,
      runs: (leaderboard.runs || []).filter((run) => run.published !== false),
      verifiableRuns: (leaderboard.verifiableRuns || []).filter((run) => run.published !== false)
    },
    syncState,
    issues
  };
}
