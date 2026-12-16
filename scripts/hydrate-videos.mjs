import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { fetchVideoDetails } from "./adapters/bilibili.mjs";
import { loadContent } from "./lib/content.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const file = path.join(root, "data/videos.json");
const snapshot = JSON.parse(await readFile(file, "utf8"));
const allIds = [...new Set(Object.values(snapshot.memberships).flat().map((row) => row[0]))];
const ids = process.argv.includes("--refresh") ? allIds : allIds.filter((id) => !snapshot.stats?.[id]);
const { details, warnings } = await fetchVideoDetails(ids, { existing: snapshot.stats || {}, delayMs: 180 });
const updated = { ...snapshot, syncedAt: new Date().toISOString(), sourceMode: "bilibili-hydrated", stats: details };
await writeFile(file, `${JSON.stringify(updated, null, 2)}\n`);
const content = await loadContent(root);
await writeFile(path.join(root, "data/all-videos.json"), `${JSON.stringify({ syncedAt: updated.syncedAt, sourceMode: "bilibili-collections", videos: content.videos }, null, 2)}\n`);
await writeFile(path.join(root, "data/sync-state.json"), `${JSON.stringify({ updatedAt: updated.syncedAt, sources: { siteData: { status: "snapshot", lastSuccessAt: updated.syncedAt } } }, null, 2)}\n`);
console.log(`Hydrated ${Object.keys(details).length} / ${ids.length} videos.`);
for (const warning of warnings) console.warn(`[warning] ${warning}`);
