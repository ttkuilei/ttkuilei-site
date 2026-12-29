import { readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";
import siteConfig from "../site.config.mjs";
import { bestRunsPerRunner, validDate } from "../src/lib/core.mjs";
import { parseTime } from "../src/lib/time.mjs";
import { fetchVideoDetails } from "./adapters/bilibili.mjs";
import { createSheetsClient, parseServiceAccount } from "./adapters/google-sheets.mjs";
import { sourceHash, translateFields } from "./adapters/translate.mjs";
import { collectionSeasonId } from "./lib/bilibili-collections.mjs";
import { booleanValue } from "./lib/table.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const env = process.env;
const now = new Date().toISOString();
const warnings = [];

async function readJson(relative, fallback) {
  try { return JSON.parse(await readFile(path.join(root, relative), "utf8")); } catch { return fallback; }
}
async function writeJson(relative, value) {
  const previous = await readJson(relative, undefined);
  if (previous !== undefined && isDeepStrictEqual(previous, value)) return;
  const destination = path.join(root, relative), temporary = `${destination}.tmp-${process.pid}`;
  await writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, "utf8");
  await rename(temporary, destination);
}
function objects(rows) {
  const headers = (rows[0] || []).map((value) => String(value || "").trim());
  return rows.slice(1)
    .map((row, index) => ({ row, sheetRow: index + 2 }))
    .filter(({ row }) => row.some((cell) => String(cell ?? "").trim()))
    .map(({ row, sheetRow }) => ({ __row: sheetRow, ...Object.fromEntries(headers.map((header, column) => [header, String(row[column] ?? "").trim()])) }));
}
function url(value) {
  if (!value) return "";
  try { return new URL(value).toString(); } catch { return ""; }
}

async function readWorkbook(client, spreadsheetId) {
  const ranges = ["合集", "视频", "分段", "PB", "排行榜"];
  const values = await Promise.all(ranges.map((name) => client.values(spreadsheetId, `'${name}'!A:Z`)));
  const translations = await client.values(spreadsheetId, "'翻译'!A:Z", { optional: true });
  return Object.fromEntries(ranges.map((name, index) => [name, objects(values[index])]).concat([["翻译", objects(translations)]]));
}

function buildSegments(rows) {
  return rows.filter((row) => row.id && row.label).map((row) => ({ id: row.id, label: row.label || row.labelEn || row.id, order: Number(row.order) || 0 }));
}

function buildCollections(rows, videoRows = []) {
  const hiddenByCollection = new Map();
  const hiddenVideoIds = new Set(videoRows.filter((row) => booleanValue(row.hidden) && row.videoId).map((row) => row.videoId));
  for (const row of videoRows) {
    if (row.videoId && row.collectionId && hiddenVideoIds.has(row.videoId)) {
      hiddenByCollection.set(row.collectionId, (hiddenByCollection.get(row.collectionId) || 0) + 1);
    }
  }
  return rows.filter((row) => row.id && row.titleZh && !booleanValue(row.hidden)).map((row, index) => {
    const seasonId = collectionSeasonId({ id: row.id, seasonId: row.seasonId });
    return {
      id: row.id,
      title: row.titleZh,
      titleEn: row.titleEn || row.titleZh,
      type: row.type || "collection",
      expectedCount: Math.max(0, (Number(row.expectedCount) || 0) - (hiddenByCollection.get(row.id) || 0)),
      sort: Number(row.sort) || index + 1,
      ...(seasonId ? { seasonId } : {}),
      ...(row.segmentId ? { segmentId: row.segmentId } : {})
    };
  });
}

function buildPBs(rows, segments) {
  const validSegments = new Set(segments.map((item) => item.id));
  const output = [];
  for (const row of rows) {
    if (!booleanValue(row.published)) continue;
    const timeMs = parseTime(row.time);
    const category = (row.category || "").toUpperCase().replaceAll(" ", "_");
    if (!row.id || !validDate(row.completedOn) || timeMs === null || !row.videoId || !["ANY", "AA", "AA_NO_THUNDER"].includes(category)) {
      warnings.push(`PB 第 ${row.__row} 行无效，已跳过`);
      continue;
    }
    if (category !== "ANY" && !validSegments.has(row.segmentId)) {
      warnings.push(`PB 第 ${row.__row} 行的 AA 分段不存在，已跳过`);
      continue;
    }
    output.push({ id: row.id, category, segmentId: category === "ANY" ? null : row.segmentId, completedOn: row.completedOn, timeMs, videoId: row.videoId, published: true });
  }
  return output;
}

function buildLeaderboard(rows, segments) {
  const validSegments = new Set(segments.map((item) => item.id));
  const output = [];
  for (const row of rows) {
    if (!booleanValue(row.published)) continue;
    const timeMs = parseTime(row.time);
    const status = ["verified", "yes", "no"].includes(row.status) ? row.status : "yes";
    if (!row.id || !row.runner || !validDate(row.date) || timeMs === null || !validSegments.has(row.segmentId) || !row.rulesetId) {
      warnings.push(`排行榜第 ${row.__row} 行无效，已跳过`);
      continue;
    }
    output.push({ id: row.id, segmentId: row.segmentId, rulesetId: row.rulesetId, status, reason: row.reason || "", runner: row.runner, date: row.date, timeMs, videoUrl: url(row.videoUrl), proofUrl: url(row.proofUrl), published: true });
  }
  return output;
}

async function buildVideos(sheet, existing, translationRows) {
  const overrides = Object.fromEntries(translationRows.filter((row) => row.id && row.locale === "en" && row.title).map((row) => [row.id, row.title]));
  const cache = await readJson("data/translation-cache.json", {});
  const videoRows = sheet["视频"].filter((row) => row.videoId);
  const hiddenVideoIds = [...new Set(videoRows.filter((row) => booleanValue(row.hidden)).map((row) => row.videoId))];
  const hiddenVideoSet = new Set(hiddenVideoIds);
  const visibleRows = videoRows.filter((row) => !hiddenVideoSet.has(row.videoId));
  const ids = [...new Set(visibleRows.map((row) => row.videoId))];
  const { details, warnings: fetchWarnings } = await fetchVideoDetails(ids, { env, existing: existing.stats || {} });
  warnings.push(...fetchWarnings);

  for (const id of ids) {
    if (overrides[id]) {
      details[id] ||= {};
      details[id].titleEn = overrides[id];
      continue;
    }
    const zh = sheet["视频"].find((row) => row.videoId === id)?.titleZh || details[id]?.titleZh;
    if (!zh) continue;
    const key = sourceHash(zh);
    if (!cache[key] && (env.OPENAI_API_KEY || env.TRANSLATION_API_KEY)) {
      try {
        const translated = await translateFields({ title: zh, description: "" }, {
          apiKey: env.OPENAI_API_KEY || env.TRANSLATION_API_KEY,
          model: siteConfig.sync.translationModel,
          apiBase: siteConfig.sync.translationApiBase
        });
        if (translated?.title) cache[key] = { source: zh, translation: translated.title, model: siteConfig.sync.translationModel, createdAt: now };
      } catch (error) {
        warnings.push(`${id}: 翻译失败，保留中文（${error.message}）`);
      }
    }
    if (cache[key]) {
      details[id] ||= {};
      details[id].titleEn = cache[key].translation;
    }
  }
  await writeJson("data/translation-cache.json", cache);

  const memberships = {};
  const hiddenMemberships = {};
  for (const row of videoRows.filter((item) => item.collectionId).sort((a, b) => (Number(a.sort) || 0) - (Number(b.sort) || 0))) {
    const detail = details[row.videoId] || {};
    const target = hiddenVideoSet.has(row.videoId) ? hiddenMemberships : memberships;
    (target[row.collectionId] ||= []).push([
      row.videoId,
      row.titleZh || detail.titleZh || row.videoId,
      row.publishedAt || detail.publishedAt || "",
      Number(row.durationSeconds) || detail.durationSeconds || 0
    ]);
  }
  return { syncedAt: now, sourceMode: "sheet", memberships, hiddenVideoIds, hiddenMemberships, stats: details };
}

async function run() {
  const spreadsheetId = env.SITE_DATA_SHEET_ID;
  if (!spreadsheetId || !env.GOOGLE_SERVICE_ACCOUNT_JSON) {
    console.log("Site data sheet is not configured; keeping the imported snapshot.");
    return;
  }
  const client = createSheetsClient(parseServiceAccount(env.GOOGLE_SERVICE_ACCOUNT_JSON));
  const sheet = await readWorkbook(client, spreadsheetId);
  const segments = buildSegments(sheet["分段"]);
  const collections = buildCollections(sheet["合集"], sheet["视频"]);
  const pbs = buildPBs(sheet["PB"], segments);
  const oldVideos = await readJson("data/videos.json", { memberships: {}, stats: {} });
  const videos = await buildVideos(sheet, oldVideos, sheet["翻译"]);
  const allRuns = buildLeaderboard(sheet["排行榜"], segments);
  const combinedRuns = bestRunsPerRunner(allRuns);
  const verifiableRuns = bestRunsPerRunner(allRuns.filter((run) => run.status !== "no"));
  const leaderboard = { syncedAt: now, sourceMode: "sheet", runs: combinedRuns, verifiableRuns };
  await Promise.all([
    writeJson("data/segments.json", segments),
    writeJson("data/collections.json", collections),
    writeJson("data/pbs.json", pbs),
    writeJson("data/videos.json", videos),
    writeJson("data/leaderboard.json", leaderboard)
  ]);
  await writeJson("data/sync-state.json", { updatedAt: now, sources: { siteData: { status: "live", lastSuccessAt: now } } });
  console.log(`Synced ${collections.length} collections, ${Object.values(videos.memberships).flat().length} memberships, ${pbs.length} PBs and ${leaderboard.runs.length} board entries.`);
}

try {
  await run();
  for (const warning of warnings) console.warn(`[warning] ${warning}`);
} catch (error) {
  console.error(`[error] ${error.message}（保留上一份有效快照）`);
  process.exitCode = 1;
}
