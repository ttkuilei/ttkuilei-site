import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { fetchVideoDetails } from "./adapters/bilibili.mjs";
import { parseDurationSeconds } from "./lib/duration.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const uid = "3546652853930972";
const mixinTable = [46,47,18,2,53,8,23,32,15,50,10,31,58,3,45,35,27,43,5,49,33,9,42,19,29,28,14,39,12,38,41,13,37,48,7,16,24,55,40,61,26,17,0,1,60,51,30,4,22,25,54,21,56,59,6,63,57,62,11,36,20,34,44,52];
const headers = { "user-agent": "Mozilla/5.0", referer: `https://space.bilibili.com/${uid}/upload`, ...(process.env.BILIBILI_COOKIE ? { cookie: process.env.BILIBILI_COOKIE } : {}) };
if (!process.env.BILIBILI_COOKIE) {
  const fingerprintResponse = await fetch("https://api.bilibili.com/x/frontend/finger/spi", { headers, signal: AbortSignal.timeout(20_000) });
  if (!fingerprintResponse.ok) throw new Error(`Bilibili fingerprint HTTP ${fingerprintResponse.status}`);
  const fingerprint = (await fingerprintResponse.json()).data || {};
  const now = Math.floor(Date.now() / 1000);
  headers.cookie = `buvid3=${fingerprint.b_3 || ""}; buvid4=${fingerprint.b_4 || ""}; b_nut=${now}`;
}
async function get(url) {
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`Bilibili HTTP ${response.status}`);
  const data = await response.json();
  if (data.code !== 0) throw new Error(`Bilibili ${data.code}: ${data.message}`);
  return data.data;
}

const navResponse = await fetch("https://api.bilibili.com/x/web-interface/nav", { headers, signal: AbortSignal.timeout(30_000) });
if (!navResponse.ok) throw new Error(`Bilibili nav HTTP ${navResponse.status}`);
const nav = (await navResponse.json()).data;
const imageKey = nav.wbi_img.img_url.split("/").at(-1).split(".")[0];
const subKey = nav.wbi_img.sub_url.split("/").at(-1).split(".")[0];
const rawKey = imageKey + subKey;
const mixinKey = mixinTable.map((index) => rawKey[index]).join("").slice(0, 32);
await writeFile(path.join(root, "data/wbi-keys.json"), `${JSON.stringify({ imageKey, subKey, updatedAt: new Date().toISOString() }, null, 2)}\n`);

function signedQuery(params) {
  const all = { ...params, wts: Math.floor(Date.now() / 1000) };
  const query = Object.keys(all).sort().map((key) => {
    const value = String(all[key]).replace(/[!'()*]/g, "");
    return `${encodeURIComponent(key)}=${encodeURIComponent(value)}`;
  }).join("&");
  const signature = createHash("md5").update(query + mixinKey).digest("hex");
  return `${query}&w_rid=${signature}`;
}

const videos = [];
for (let page = 1; page <= 100; page += 1) {
  const query = signedQuery({
    mid: uid, pn: page, ps: 50, order: "pubdate", platform: "web", web_location: 1550101,
    dm_img_list: "[]",
    dm_img_str: "V2ViR0wgMS4wIChPcGVuR0wgRVMgMi4wIENocm9taXVtKQ",
    dm_img_inter: '{"ds":[],"wh":[0,0,0],"of":[0,0,0]}'
  });
  const data = await get(`https://api.bilibili.com/x/space/wbi/arc/search?${query}`);
  const rows = data.list?.vlist || [];
  if (!rows.length) break;
  videos.push(...rows.map((video) => ({ id: video.bvid, titleZh: video.title, publishedAt: new Date(video.created * 1000).toISOString().slice(0, 10), durationSeconds: parseDurationSeconds(video.length), coverUrl: video.pic ? `https:${video.pic.replace(/^https?:/, "")}` : null })));
  if (videos.length >= Number(data.page?.count || videos.length)) break;
  await new Promise((resolve) => setTimeout(resolve, 180));
}
if (!videos.length) throw new Error("没有解析到投稿");

const previous = JSON.parse(await readFile(path.join(root, "data/all-videos.json"), "utf8").catch(() => '{"stats":{}}'));
const { details, warnings } = await fetchVideoDetails(videos.map((video) => video.id), { existing: previous.stats || {}, delayMs: 160 });
const output = {
  syncedAt: new Date().toISOString(),
  sourceMode: "bilibili-public",
  videos: videos.map((video) => ({
    ...video,
    provider: "bilibili",
    url: `https://www.bilibili.com/video/${video.id}`,
    title: { zh: video.titleZh },
    stats: details[video.id]?.stats || { views: null, likes: null, danmaku: null, favorites: null, coins: null }
  }))
};
await writeFile(path.join(root, "data/all-videos.json"), `${JSON.stringify(output, null, 2)}\n`);
console.log(`Imported ${videos.length} uploads.`);
for (const warning of warnings) console.warn(`[warning] ${warning}`);
