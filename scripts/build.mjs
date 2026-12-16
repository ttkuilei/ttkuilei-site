import { cp, mkdir, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadContent } from "./lib/content.mjs";
import { renderPage, renderRootRedirect } from "./render.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "dist");
const locales = ["zh", "en"];
const pages = ["home", "runs", "clips", "videos", "collections", "projects", "leaderboard"];

const content = await loadContent(root);
if (content.issues.length) {
  console.warn("Skipped invalid PB records:");
  for (const issue of content.issues) console.warn(`  ${issue.record}: ${issue.errors.join("; ")}`);
}

await rm(dist, { recursive: true, force: true });
await mkdir(path.join(dist, "assets"), { recursive: true });
await cp(path.join(root, "src/assets"), path.join(dist, "assets"), { recursive: true });
await cp(path.join(root, "src/lib/core.mjs"), path.join(dist, "assets/core.mjs"));
await cp(path.join(root, "src/lib/time.mjs"), path.join(dist, "assets/time.mjs"));
await cp(path.join(root, "data/wbi-keys.json"), path.join(dist, "wbi-keys.json")).catch(() => {});

await writeFile(path.join(dist, "index.html"), renderRootRedirect(), "utf8");
await writeFile(path.join(dist, ".nojekyll"), "");

let count = 1;
for (const locale of locales) {
  for (const page of pages) {
    const output = page === "home"
      ? path.join(dist, locale)
      : path.join(dist, locale, page);
    await mkdir(output, { recursive: true });
    await writeFile(path.join(output, "index.html"), renderPage(content, locale, page), "utf8");
    count += 1;
  }
}
await writeFile(path.join(dist, "robots.txt"), "User-agent: *\nAllow: /\n", "utf8");
const files = await readdir(dist);
console.log(`Built ${count} pages into dist/ (${files.length} top-level entries).`);
