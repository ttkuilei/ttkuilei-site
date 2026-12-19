import { createHash } from "node:crypto";
import { formatTime, parseTime } from "../../src/lib/time.mjs";

const MONTHS = { Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6, Jul: 7, Aug: 8, Sep: 9, Oct: 10, Nov: 11, Dec: 12 };
const MANAGED_ID = /^(?:combined|community)-/;

export function parseCsv(text) {
  const rows = [[]];
  let value = "";
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (char === '"' && quoted && text[index + 1] === '"') {
      value += '"';
      index += 1;
    } else if (char === '"') quoted = !quoted;
    else if (char === "," && !quoted) {
      rows.at(-1).push(value);
      value = "";
    } else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && text[index + 1] === "\n") index += 1;
      if (value || rows.at(-1).length) rows.at(-1).push(value);
      rows.push([]);
      value = "";
    } else value += char;
  }
  if (value || rows.at(-1).length) rows.at(-1).push(value);
  return rows.filter((row) => row.some((cell) => String(cell).trim()));
}

export function parseCommunityDate(value) {
  const text = String(value || "").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
  const match = text.match(/^(\d{1,2})\s+([A-Za-z]{3})\s+(\d{4})$/);
  if (!match) return "";
  const month = MONTHS[match[2][0].toUpperCase() + match[2].slice(1).toLowerCase()];
  return month ? `${match[3]}-${String(month).padStart(2, "0")}-${match[1].padStart(2, "0")}` : "";
}

function parseCheck(value) {
  const text = String(value || "").trim();
  if (/^verified\b/i.test(text)) return { status: "verified", reason: "" };
  if (/^no\b/i.test(text)) return { status: "no", reason: text.match(/\(([^)]+)\)/)?.[1]?.trim() || "" };
  return { status: "yes", reason: "" };
}

function runKey(run) {
  const runner = String(run.runner || "").trim().toLowerCase().replace(/_+$/, "");
  return `${run.segmentId}|${runner}|${run.date}|${run.timeMs}`;
}

function stableId(run) {
  const digest = createHash("sha1").update(runKey(run)).digest("hex").slice(0, 10);
  return `community-${run.segmentId}-${digest}`;
}

export function parseCommunityLeaderboard(csvText, segments) {
  const rows = parseCsv(csvText);
  if (rows.length < 3) throw new Error("社区原榜没有可解析的数据");
  const runnerColumns = (rows[1] || [])
    .map((value, index) => String(value || "").trim().toLowerCase() === "runner" ? index : -1)
    .filter((index) => index >= 0);
  if (runnerColumns.length === 0) throw new Error("社区原榜表头中没有找到 Runner 列");
  if (runnerColumns.length !== segments.length) {
    throw new Error(`社区原榜有 ${runnerColumns.length} 个分段，统一表格有 ${segments.length} 个分段`);
  }
  const output = new Map();
  segments.forEach((segment, groupIndex) => {
    const start = runnerColumns[groupIndex] - 2;
    if (start < 0) throw new Error(`社区原榜 ${segment.id} 分段列位置无效`);
    for (let rowIndex = 2; rowIndex < rows.length; rowIndex += 1) {
      const row = rows[rowIndex] || [];
      const date = parseCommunityDate(row[start + 1]);
      const runner = String(row[start + 2] || "").trim();
      const timeMs = parseTime(String(row[start + 3] || "").trim());
      if (!date || !runner || timeMs === null) continue;
      const check = parseCheck(row[start + 4]);
      const run = {
        segmentId: segment.id,
        rulesetId: segment.id,
        status: check.status,
        reason: check.reason,
        runner,
        date,
        timeMs,
        videoUrl: String(row[start + 5] || "").trim()
      };
      const key = runKey(run);
      if (!output.has(key)) output.set(key, run);
    }
  });
  if (output.size === 0) throw new Error("社区原榜没有解析到有效成绩");
  return [...output.values()];
}

export function parseVerifiableLeaderboard(csvText, segments) {
  const rows = parseCsv(csvText);
  if (rows.length < 3) throw new Error("社区 Verifiable 榜没有可解析的数据");
  const runnerColumns = (rows[1] || [])
    .map((value, index) => String(value || "").trim().toLowerCase() === "runner" ? index : -1)
    .filter((index) => index >= 0);
  if (runnerColumns.length === 0) throw new Error("社区 Verifiable 榜表头中没有找到 Runner 列");
  if (runnerColumns.length !== segments.length) {
    throw new Error(`社区 Verifiable 榜有 ${runnerColumns.length} 个分段，统一表格有 ${segments.length} 个分段`);
  }
  const output = new Map();
  segments.forEach((segment, groupIndex) => {
    const start = runnerColumns[groupIndex] - 2;
    if (start < 0) throw new Error(`社区 Verifiable 榜 ${segment.id} 分段列位置无效`);
    for (let rowIndex = 2; rowIndex < rows.length; rowIndex += 1) {
      const row = rows[rowIndex] || [];
      const date = parseCommunityDate(row[start + 1]);
      const runner = String(row[start + 2] || "").trim();
      const timeMs = parseTime(String(row[start + 3] || "").trim());
      if (!date || !runner || timeMs === null) continue;
      const run = {
        segmentId: segment.id,
        rulesetId: segment.id,
        status: "yes",
        reason: "",
        runner,
        date,
        timeMs,
        videoUrl: String(row[start + 4] || "").trim()
      };
      const key = runKey(run);
      if (!output.has(key)) output.set(key, run);
    }
  });
  if (output.size === 0) throw new Error("社区 Verifiable 榜没有解析到有效成绩");
  return [...output.values()];
}

export function combineCommunityLeaderboard(verifiableRuns, fullRuns) {
  const fullByKey = new Map(fullRuns.map((run) => [runKey(run), run]));
  const seen = new Set();
  const output = [];
  for (const run of verifiableRuns) {
    const key = runKey(run);
    const full = fullByKey.get(key);
    if (full) seen.add(key);
    output.push({
      ...run,
      status: full?.status === "verified" ? "verified" : "yes",
      reason: "",
      videoUrl: run.videoUrl || full?.videoUrl || ""
    });
  }
  for (const run of fullRuns) {
    const key = runKey(run);
    if (!seen.has(key) && !output.some((item) => runKey(item) === key)) output.push(run);
  }
  return output;
}

export function mergeCommunityLeaderboard(existingRows, communityRuns) {
  const managed = existingRows.filter((row) => MANAGED_ID.test(String(row.id || "").trim()));
  const manual = existingRows.filter((row) => !MANAGED_ID.test(String(row.id || "").trim()));
  const existingByKey = new Map();
  for (const row of managed) {
    const timeMs = parseTime(row.time);
    if (timeMs === null) continue;
    existingByKey.set(runKey({ segmentId: row.segmentId, runner: row.runner, date: row.date, timeMs }), row);
  }
  const rows = [];
  const matched = new Set();
  let added = 0;
  let updated = 0;
  for (const run of communityRuns) {
    const existing = existingByKey.get(runKey(run));
    if (existing) matched.add(existing.id);
    else added += 1;
    if (existing) {
      const timeMs = parseTime(existing.time);
      if (existing.segmentId !== run.segmentId || existing.rulesetId !== run.rulesetId || existing.status !== run.status
        || String(existing.reason || "") !== run.reason || existing.runner !== run.runner || existing.date !== run.date || timeMs !== run.timeMs) {
        updated += 1;
      }
    }
    rows.push({
      id: existing?.id || stableId(run),
      segmentId: run.segmentId,
      rulesetId: run.rulesetId,
      status: run.status,
      reason: run.reason,
      runner: run.runner,
      date: run.date,
      time: formatTime(run.timeMs),
      videoUrl: String(existing?.videoUrl || "").trim() || run.videoUrl,
      proofUrl: String(existing?.proofUrl || "").trim(),
      published: String(existing?.published || "").trim() || "TRUE"
    });
  }
  const communityKeys = new Set(rows.map((row) => runKey({ segmentId: row.segmentId, runner: row.runner, date: row.date, timeMs: parseTime(row.time) })));
  const keptManual = manual.filter((row) => {
    const timeMs = parseTime(row.time);
    return timeMs === null || !communityKeys.has(runKey({ segmentId: row.segmentId, runner: row.runner, date: row.date, timeMs }));
  });
  return {
    rows: [...rows, ...keptManual],
    stats: { added, updated, removed: managed.length - matched.size, keptManual: keptManual.length }
  };
}
