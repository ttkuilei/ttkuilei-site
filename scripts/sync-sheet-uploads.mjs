import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createSheetsClient, parseServiceAccount } from "./adapters/google-sheets.mjs";
import { buildUncollectedDurationRepairs, buildUncollectedVideoRows } from "./lib/sheet-uploads.mjs";
import { rowsToObjects } from "./lib/table.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const env = process.env;

async function run() {
  const spreadsheetId = env.SITE_DATA_SHEET_ID;
  if (!spreadsheetId || !env.GOOGLE_SERVICE_ACCOUNT_JSON) {
    console.log("Site data sheet is not configured; skipped appending uploads.");
    return;
  }
  const uploads = JSON.parse(await readFile(path.join(root, "data/all-videos.json"), "utf8")).videos || [];
  const client = createSheetsClient(parseServiceAccount(env.GOOGLE_SERVICE_ACCOUNT_JSON));
  const values = await client.values(spreadsheetId, "'视频'!A:G");
  const existingRows = rowsToObjects(values);
  const additions = buildUncollectedVideoRows(uploads, existingRows);
  if (additions.length) {
    const result = await client.append(spreadsheetId, "'视频'!A:G", additions);
    console.log(`Added ${result.updatedRows ?? additions.length} uncollected uploads to the 视频 sheet.`);
  }
  const repairs = buildUncollectedDurationRepairs(uploads, existingRows);
  for (const repair of repairs) {
    await client.update(spreadsheetId, `'视频'!F${repair.row}`, [[repair.durationSeconds]]);
  }
  if (repairs.length) console.log(`Repaired ${repairs.length} zero-duration upload rows in the 视频 sheet.`);
  if (!additions.length && !repairs.length) console.log("All uploads are already present in the 视频 sheet.");
}

try {
  await run();
} catch (error) {
  console.error(`[error] ${error.message}`);
  process.exitCode = 1;
}
