import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseTime } from "../src/lib/time.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sheet = "https://docs.google.com/spreadsheets/d/1v7tpe9jJp1cENpwtwJp4Hrn6c1RVniQI4vyyllQwU-A/gviz/tq?tqx=out:csv&gid=";
const combinedUrl = process.argv[2] || `${sheet}1078851065`;
const eligibleUrl = process.argv[3] || `${sheet}1283472797`;
const segments = ["1.21-1.21.5", "1.21.6-1.21.10", "26.1", "26.2-26.3", "26.4"];
const monthNames = { Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6, Jul: 7, Aug: 8, Sep: 9, Oct: 10, Nov: 11, Dec: 12 };

function parseCsv(text) {
  const rows = [[]];
  let value = "", quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (char === '"' && quoted && text[index + 1] === '"') { value += '"'; index += 1; }
    else if (char === '"') quoted = !quoted;
    else if (char === "," && !quoted) { rows.at(-1).push(value); value = ""; }
    else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && text[index + 1] === "\n") index += 1;
      rows.push([]); value = "";
    } else value += char;
  }
  if (value || rows.at(-1).length) rows.at(-1).push(value);
  return rows.filter((row) => row.some((cell) => cell.trim()));
}

async function loadCsv(url) {
  if (url.startsWith("file:")) return readFile(fileURLToPath(url), "utf8");
  const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`榜单请求失败：HTTP ${response.status}`);
  return response.text();
}

function isoDate(value) {
  const match = String(value).trim().match(/^(\d{1,2})\s+([A-Za-z]{3})\s+(\d{4})$/);
  return match ? `${match[3]}-${String(monthNames[match[2]]).padStart(2, "0")}-${match[1].padStart(2, "0")}` : "";
}

const combinedRows = parseCsv(await loadCsv(combinedUrl));
const eligibleRows = parseCsv(await loadCsv(eligibleUrl));
const combined = [];
segments.forEach((segmentId, group) => {
  const start = group * 6;
  for (let rowIndex = 2; rowIndex < combinedRows.length; rowIndex += 1) {
    const row = combinedRows[rowIndex] || [];
    const date = isoDate(row[start + 1]);
    const runner = (row[start + 2] || "").trim();
    const timeMs = parseTime((row[start + 3] || "").trim());
    if (!date || !runner || timeMs === null) continue;
    const check = (row[start + 4] || "").trim();
    let status = "yes", reason = "";
    if (/^verified$/i.test(check)) status = "verified";
    else if (/^no\b/i.test(check)) {
      status = "no";
      reason = check.match(/\(([^)]+)\)/)?.[1] || "";
    }
    combined.push({ id: `combined-${segmentId}-${rowIndex}`, segmentId, rulesetId: segmentId, status, reason, runner, date, timeMs, videoUrl: (row[start + 5] || "").trim(), published: true });
  }
});
if (!combined.length) throw new Error("没有解析到完整榜单");

const statusByRun = new Map(combined.map((run) => [`${run.segmentId}|${run.runner}|${run.date}|${run.timeMs}`, run]));
const verifiable = [];
segments.forEach((segmentId, group) => {
  const start = group * 5;
  for (let rowIndex = 2; rowIndex < eligibleRows.length; rowIndex += 1) {
    const row = eligibleRows[rowIndex] || [];
    const date = isoDate(row[start + 1]);
    const runner = (row[start + 2] || "").trim();
    const timeMs = parseTime((row[start + 3] || "").trim());
    if (!date || !runner || timeMs === null) continue;
    const original = statusByRun.get(`${segmentId}|${runner}|${date}|${timeMs}`);
    verifiable.push({ id: `eligible-${segmentId}-${rowIndex}`, segmentId, rulesetId: segmentId, status: original?.status === "verified" ? "verified" : "yes", reason: "", runner, date, timeMs, videoUrl: (row[start + 4] || "").trim(), published: true });
  }
});
if (!verifiable.length) throw new Error("没有解析到 Verifiable 榜单");

const output = path.join(root, "data/leaderboard.json");
await writeFile(output, `${JSON.stringify({ syncedAt: new Date().toISOString(), sourceMode: "google-sheet", runs: combined, verifiableRuns: verifiable }, null, 2)}\n`);
console.log(`Imported ${combined.length} full results and ${verifiable.length} verifiable-only results across ${segments.length} splits.`);
