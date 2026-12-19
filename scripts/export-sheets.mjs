import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { formatTime } from "../src/lib/time.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const output = path.join(root, "google-sheet");
const read = async (name) => JSON.parse(await readFile(path.join(root, "data", name), "utf8"));
const [collections, segments, pbs, videos, board, allVideosData] = await Promise.all(["collections.json", "segments.json", "pbs.json", "videos.json", "leaderboard.json", "all-videos.json"].map(read));
const cell = (value) => {
  const text = value === null || value === undefined ? "" : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};
const csv = (rows) => `${rows.map((row) => row.map(cell).join(",")).join("\r\n")}\r\n`;
const videoRows = [
  ...Object.entries(videos.memberships).flatMap(([collectionId, rows]) => rows.map(([videoId, titleZh, publishedAt, duration], index) => [collectionId, videoId, index + 1, titleZh, publishedAt, duration, "FALSE"])),
  ...Object.entries(videos.hiddenMemberships || {}).flatMap(([collectionId, rows]) => rows.map(([videoId, titleZh, publishedAt, duration], index) => [collectionId, videoId, index + 1, titleZh, publishedAt, duration, "TRUE"]))
];
const knownVideoIds = new Set(videoRows.map((row) => row[1]));
const hiddenVideoIds = new Set(videos.hiddenVideoIds || []);
for (const video of allVideosData.videos || []) {
  if (knownVideoIds.has(video.id)) continue;
  knownVideoIds.add(video.id);
  videoRows.push(["", video.id, "", video.title?.zh || "", video.publishedAt || "", video.durationSeconds ?? "", hiddenVideoIds.has(video.id) ? "TRUE" : "FALSE"]);
}
const sheetLeaderboardRows = [];
const seenLeaderboardIds = new Set();
for (const run of [...(board.runs || []), ...(board.verifiableRuns || [])]) {
  if (seenLeaderboardIds.has(run.id)) continue;
  seenLeaderboardIds.add(run.id);
  sheetLeaderboardRows.push(run);
}
const files = {
  "01-合集.csv": [
    ["id", "titleZh", "titleEn", "type", "sort", "expectedCount", "segmentId", "hidden"],
    ...collections.map((item) => [item.id, item.title, item.titleEn || item.title, item.type, item.sort, item.expectedCount, item.segmentId || "", item.hidden === true ? "TRUE" : "FALSE"])
  ],
  "02-视频.csv": [
    ["collectionId", "videoId", "sort", "titleZh", "publishedAt", "durationSeconds", "hidden"],
    ...videoRows
  ],
  "03-分段.csv": [
    ["id", "label", "labelEn", "order"],
    ...segments.map((item) => [item.id, item.label, item.labelEn || item.label, item.order])
  ],
  "04-PB.csv": [
    ["id", "category", "segmentId", "completedOn", "time", "videoId", "published"],
    ...pbs.map((item) => [item.id, item.category, item.segmentId || "", item.completedOn, formatTime(item.timeMs), item.videoId, item.published === false ? "FALSE" : "TRUE"])
  ],
  "05-排行榜.csv": [
    ["id", "segmentId", "rulesetId", "status", "reason", "runner", "date", "time", "videoUrl", "proofUrl", "published"],
    ...sheetLeaderboardRows.map((item) => [item.id, item.segmentId, item.rulesetId, item.status, item.reason || "", item.runner, item.date, formatTime(item.timeMs), item.videoUrl || "", item.proofUrl || "", item.published === false ? "FALSE" : "TRUE"])
  ],
  "06-翻译.csv": [["type", "id", "locale", "title", "description"]]
};
await mkdir(output, { recursive: true });
for (const [name, rows] of Object.entries(files)) await writeFile(path.join(output, name), csv(rows), "utf8");
console.log(`Wrote ${Object.keys(files).length} CSV files to google-sheet/. Import each file as a separate sheet in the same workbook.`);
