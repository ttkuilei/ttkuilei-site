import { parseDurationSeconds } from "../lib/duration.mjs";

const API = "https://api.bilibili.com";
function headers(env) {
  return { accept: "application/json", "user-agent": "ttkuilei-console/2.0 (content sync)", ...(env.BILIBILI_COOKIE ? { cookie: env.BILIBILI_COOKIE } : {}) };
}
async function json(url, fetchImpl, env) {
  const response = await fetchImpl(url, { headers: headers(env), signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw new Error(`B 站接口返回 HTTP ${response.status}`);
  const data = await response.json();
  if (data.code !== 0) throw new Error(`B 站接口返回 ${data.code}: ${data.message || "unknown error"}`);
  return data.data;
}
const count = (value) => Number.isFinite(value) && value >= 0 ? value : null;

export function normalizeVideoDetail(data) {
  const stat = data.stat || {};
  const timestamp = data.pubdate || data.ctime;
  return {
    id: data.bvid,
    titleZh: data.title || data.bvid,
    publishedAt: timestamp ? new Date(timestamp * 1000).toISOString().slice(0, 10) : null,
    durationSeconds: data.duration === null || data.duration === undefined ? null : parseDurationSeconds(data.duration),
    coverUrl: data.pic ? data.pic.replace(/^http:/, "https:") : null,
    stats: { views: count(stat.view), likes: count(stat.like), danmaku: count(stat.danmaku), favorites: count(stat.favorite), coins: count(stat.coin) }
  };
}

export async function fetchVideoDetails(videoIds, { env = process.env, fetchImpl = fetch, delayMs = 140, existing = {} } = {}) {
  const details = { ...existing };
  const warnings = [];
  for (let index = 0; index < videoIds.length; index += 1) {
    const id = videoIds[index];
    if (!/^BV[0-9A-Za-z]+$/.test(id)) {
      warnings.push(`${id}: 不是有效 BV 号`);
      continue;
    }
    try {
      const data = await json(`${API}/x/web-interface/view?bvid=${encodeURIComponent(id)}`, fetchImpl, env);
      details[id] = normalizeVideoDetail(data);
    } catch (error) {
      warnings.push(`${id}: ${error.message}${details[id] ? "（保留旧快照）" : ""}`);
    }
    if (delayMs && index < videoIds.length - 1) await new Promise((resolve) => setTimeout(resolve, delayMs));
  }
  return { details, warnings };
}

async function listCollectionPages({ uid, kind, id, env, fetchImpl }) {
  const rows = [];
  const pageSize = 30;
  for (let page = 1; page <= 20; page += 1) {
    const query = kind === "series"
      ? new URLSearchParams({ mid: uid, series_id: id, only_normal: "true", sort: "desc", pn: String(page), ps: String(pageSize) })
      : new URLSearchParams({ mid: uid, season_id: id, sort_reverse: "false", page_num: String(page), page_size: String(pageSize) });
    const endpoint = kind === "series"
      ? `${API}/x/series/archives?${query}`
      : `${API}/x/polymer/web-space/seasons_archives_list?${query}`;
    const data = await json(endpoint, fetchImpl, env);
    const current = data.archives || data.items || [];
    rows.push(...current);
    const total = Number(data.meta?.total_count ?? data.page?.total ?? rows.length);
    if (current.length < pageSize || rows.length >= total) break;
  }
  return rows;
}

/**
 * One-time bootstrap for the public Bilibili lists page. Routine sync never
 * needs this endpoint: it reads membership from the Google Sheet instead.
 */
export async function fetchAllCollections({ uid, env = process.env, fetchImpl = fetch } = {}) {
  const query = new URLSearchParams({ mid: uid, page_num: "1", page_size: "100" });
  const listed = await json(`${API}/x/polymer/web-space/seasons_series_list?${query}`, fetchImpl, env);
  const lists = listed.items_lists || listed;
  const collections = [];
  const memberships = {};
  const stats = {};
  let sort = 0;
  for (const [kind, key] of [["collection", "seasons_list"], ["series", "series_list"]]) {
    for (const entry of lists[key] || []) {
      const meta = entry.meta || entry;
      if (!meta.id) continue;
      const id = `${kind}-${meta.id}`;
      const archives = await listCollectionPages({ uid, kind, id: meta.id, env, fetchImpl });
      collections.push({ id, title: meta.title || id, type: kind, expectedCount: Number(meta.total) || archives.length, sort: ++sort });
      memberships[id] = archives.map((video) => [
        video.bvid,
        video.title || video.bvid,
        new Date((video.ctime || video.pubdate) * 1000).toISOString().slice(0, 10),
        parseDurationSeconds(video.duration)
      ]);
      for (const video of archives) {
        const timestamp = video.ctime || video.pubdate;
        stats[video.bvid] = {
          id: video.bvid,
          titleZh: video.title || video.bvid,
          publishedAt: timestamp ? new Date(timestamp * 1000).toISOString().slice(0, 10) : "",
          durationSeconds: parseDurationSeconds(video.duration),
          coverUrl: video.pic ? video.pic.replace(/^http:/, "https:") : null,
          stats: { views: count(video.stat?.view), likes: count(video.stat?.like), danmaku: count(video.stat?.danmaku), favorites: count(video.stat?.favorite), coins: count(video.stat?.coin) }
        };
      }
    }
  }
  return { collections, memberships, stats };
}
