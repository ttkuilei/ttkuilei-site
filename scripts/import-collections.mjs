import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { collectionSeasonId } from "./lib/bilibili-collections.mjs";
import { parseDurationSeconds } from "./lib/duration.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const uid = "3546652853930972";
const collections = JSON.parse(await readFile(path.join(root, "data/collections.json"), "utf8"));
const current = JSON.parse(await readFile(path.join(root, "data/videos.json"), "utf8"));
const memberships = { ...current.memberships };
const hiddenVideoIds = new Set(current.hiddenVideoIds || []);
const headers = { "user-agent": "Mozilla/5.0", referer: `https://space.bilibili.com/${uid}/lists`, accept: "application/json" };

for (const collection of collections.filter((item) => collectionSeasonId(item))) {
  const seasonId = collectionSeasonId(collection);
  collection.seasonId = seasonId;
  const archives = [];
  for (let page = 1; page <= 20; page += 1) {
    const query = new URLSearchParams({ mid: uid, season_id: seasonId, sort_reverse: "false", page_num: String(page), page_size: "30" });
    const response = await fetch(`https://api.bilibili.com/x/polymer/web-space/seasons_archives_list?${query}`, { headers, signal: AbortSignal.timeout(30_000) });
    if (!response.ok) throw new Error(`${collection.title}: HTTP ${response.status}`);
    const payload = await response.json();
    if (payload.code !== 0) throw new Error(`${collection.title}: Bilibili ${payload.code} ${payload.message || ""}`);
    const rows = payload.data?.archives || [];
    archives.push(...rows);
    if (rows.length < 30) break;
    await new Promise((resolve) => setTimeout(resolve, 180));
  }
  const visible = archives.filter((video) => !hiddenVideoIds.has(video.bvid));
  memberships[collection.id] = visible.map((video) => [
    video.bvid,
    video.title || video.bvid,
    new Date((video.pubdate || video.ctime) * 1000).toISOString().slice(0, 10),
    parseDurationSeconds(video.duration)
  ]);
  collection.expectedCount = visible.length;
  console.log(`${collection.title}: ${visible.length}`);
}

await writeFile(path.join(root, "data/collections.json"), `${JSON.stringify(collections, null, 2)}\n`);
await writeFile(path.join(root, "data/videos.json"), `${JSON.stringify({ ...current, syncedAt: new Date().toISOString(), sourceMode: "bilibili-complete", hiddenVideoIds: [...hiddenVideoIds], memberships }, null, 2)}\n`);
console.log(`Imported ${Object.values(memberships).flat().length} memberships.`);
