import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createSheetsClient, parseServiceAccount } from "./adapters/google-sheets.mjs";
import { combineCommunityLeaderboard, mergeCommunityLeaderboard, parseCommunityLeaderboard, parseVerifiableLeaderboard } from "./lib/community-leaderboard.mjs";
import { rowsToObjects } from "./lib/table.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const env = process.env;
const dryRun = process.argv.includes("--dry-run");
const COMMUNITY_BASE = "https://docs.google.com/spreadsheets/d/1v7tpe9jJp1cENpwtwJp4Hrn6c1RVniQI4vyyllQwU-A/gviz/tq?tqx=out:csv&gid=";
const VERIFIABLE_URL = `${COMMUNITY_BASE}1283472797`;
const UNVERIFIABLE_URL = `${COMMUNITY_BASE}1078851065`;
const HEADERS = ["id", "segmentId", "rulesetId", "status", "reason", "runner", "date", "time", "videoUrl", "proofUrl", "published"];

function columnLetter(count) {
  let value = "";
  for (let n = count; n > 0; n = Math.floor((n - 1) / 26)) value = String.fromCharCode(65 + ((n - 1) % 26)) + value;
  return value;
}

async function run() {
  const spreadsheetId = env.SITE_DATA_SHEET_ID;
  if (!spreadsheetId || !env.GOOGLE_SERVICE_ACCOUNT_JSON) {
    console.log("Site data sheet is not configured; skipped syncing community leaderboard.");
    return;
  }
  const [verifiableResponse, fullResponse] = await Promise.all([
    fetch(VERIFIABLE_URL, { signal: AbortSignal.timeout(30_000) }),
    fetch(UNVERIFIABLE_URL, { signal: AbortSignal.timeout(30_000) })
  ]);
  if (!verifiableResponse.ok) throw new Error(`社区 Verifiable 榜请求失败（${verifiableResponse.status}）`);
  if (!fullResponse.ok) throw new Error(`社区 +Unverifiable 榜请求失败（${fullResponse.status}）`);
  const [verifiableCsv, fullCsv] = await Promise.all([verifiableResponse.text(), fullResponse.text()]);
  const client = createSheetsClient(parseServiceAccount(env.GOOGLE_SERVICE_ACCOUNT_JSON));
  const segmentRows = rowsToObjects(await client.values(spreadsheetId, "'分段'!A:D"));
  const segments = segmentRows
    .filter((row) => row.id && row.label)
    .map((row, index) => ({ id: row.id, order: Number(row.order) || index + 1 }))
    .sort((left, right) => left.order - right.order);
  const verifiableRuns = parseVerifiableLeaderboard(verifiableCsv, segments);
  const fullRuns = parseCommunityLeaderboard(fullCsv, segments);
  const segmentOrder = new Map(segments.map((segment, index) => [segment.id, index]));
  const communityRuns = combineCommunityLeaderboard(verifiableRuns, fullRuns)
    .sort((left, right) => (segmentOrder.get(left.segmentId) - segmentOrder.get(right.segmentId)) || (left.timeMs - right.timeMs));
  const values = await client.values(spreadsheetId, "'排行榜'!A:K");
  const headers = (values[0] || []).map((value) => String(value || "").trim());
  if (HEADERS.some((header) => !headers.includes(header))) {
    throw new Error(`排行榜表头缺少必需列：${HEADERS.filter((header) => !headers.includes(header)).join(", ")}`);
  }
  const existingRows = rowsToObjects(values);
  const merged = mergeCommunityLeaderboard(existingRows, communityRuns);
  const matrix = [
    headers,
    ...merged.rows.map((row) => headers.map((header) => String(row[header] ?? "")))
  ];
  const changed = JSON.stringify(values) !== JSON.stringify(matrix);
  if (changed && !dryRun) {
    const lastColumn = columnLetter(headers.length);
    await client.update(spreadsheetId, `'排行榜'!A1:${lastColumn}${matrix.length}`, matrix);
    if (values.length > matrix.length) {
      await client.clear(spreadsheetId, `'排行榜'!A${matrix.length + 1}:${lastColumn}${values.length}`);
    }
  }
  console.log(`Community leaderboard ${dryRun ? "checked" : "synced"}: ${communityRuns.length} results, ${merged.stats.added} added, ${merged.stats.updated} updated, ${merged.stats.removed} removed, ${merged.stats.keptManual} manual kept${changed ? "" : ", no changes"}.`);
}

try {
  await run();
} catch (error) {
  console.error(`[error] ${error.message}`);
  process.exitCode = 1;
}
