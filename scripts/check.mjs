import { loadContent } from "./lib/content.mjs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { validDate } from "../src/lib/core.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const content = await loadContent(root);
const failures = [...content.issues];

const segments = new Set(content.segments.map((item) => item.id));
for (const run of content.leaderboard.runs) {
  if (!Number.isSafeInteger(run.timeMs) || run.timeMs <= 0) failures.push({ record: run.id, errors: ["榜单用时无效"] });
  if (!validDate(run.date)) failures.push({ record: run.id, errors: ["榜单日期应为 YYYY-MM-DD"] });
  if (!segments.has(run.segmentId)) failures.push({ record: run.id, errors: [`未知榜单分段 ${run.segmentId}`] });
}

if (failures.length) {
  console.error("Content checks failed:");
  for (const failure of failures) console.error(`  ${failure.record}: ${failure.errors.join("; ")}`);
  process.exitCode = 1;
} else {
  console.log(`Content OK: ${content.pbs.length} PBs, ${content.collections.length} collections, ${content.memberships.length} memberships, ${content.leaderboard.runs.length} leaderboard runs.`);
}
