import { writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { extractYoutubePlaylistVideos, findYoutubeContinuationToken, parseYoutubeInitialData, youtubePlaylistTitle } from "./lib/youtube-playlist.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const playlistId = "PLRhEK5493k2M";
const playlistUrl = `https://www.youtube.com/playlist?list=${playlistId}`;
const siteUrl = "https://blockspeedrun.com/";
const headers = { "user-agent": "Mozilla/5.0", "accept-language": "en-US,en;q=0.9" };
const androidHeaders = {
  "user-agent": "com.google.android.youtube/20.10.38 (Linux; U; Android 11) gzip",
  "content-type": "application/json"
};
const ANDROID_CLIENT = { clientName: "ANDROID", clientVersion: "20.10.38", androidSdkVersion: 30, hl: "en", gl: "US" };

async function oembedVideo(id) {
  const response = await fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}&format=json`, {
    headers,
    signal: AbortSignal.timeout(20_000)
  });
  if (!response.ok) return {};
  return response.json().catch(() => ({}));
}

async function run() {
  let title = "";
  const items = [];
  try {
    const browse = async (payload) => {
      const response = await fetch("https://www.youtube.com/youtubei/v1/browse?key=AIzaSyAO_FJ2SlqU8Q4STEHLGCilw_Y9_11qcW8&prettyPrint=false", {
        method: "POST",
        headers: androidHeaders,
        body: JSON.stringify({ context: { client: ANDROID_CLIENT }, ...payload }),
        signal: AbortSignal.timeout(30_000)
      });
      if (!response.ok) throw new Error(`YouTube InnerTube HTTP ${response.status}`);
      return response.json();
    };
    let data = await browse({ browseId: `VL${playlistId}` });
    title = youtubePlaylistTitle(data);
    for (let page = 0; page < 20; page += 1) {
      const pageItems = extractYoutubePlaylistVideos(data);
      const known = new Set(items.map((item) => item.id));
      items.push(...pageItems.filter((item) => !known.has(item.id)));
      const continuation = findYoutubeContinuationToken(data);
      if (!continuation) break;
      data = await browse({ continuation });
    }
  } catch (error) {
    console.warn(`[warning] InnerTube 播放列表请求失败，回退网页解析：${error.message}`);
  }
  if (!items.length) {
    const response = await fetch(`${playlistUrl}&hl=en&gl=US`, { headers, signal: AbortSignal.timeout(30_000) });
    if (!response.ok) throw new Error(`YouTube 播放列表 HTTP ${response.status}`);
    const data = parseYoutubeInitialData(await response.text());
    title = youtubePlaylistTitle(data);
    items.push(...extractYoutubePlaylistVideos(data));
  }
  if (!items.length) throw new Error("没有解析到 YouTube 播放列表视频");
  const videos = [];
  for (const item of items) {
    let title = item.title;
    let coverUrl = item.coverUrl;
    if (!title || /^\[(?:Deleted video|Private video|Unavailable video)\]$/i.test(title)) {
      const fallback = await oembedVideo(item.id);
      title = fallback.title || item.id;
      coverUrl = fallback.thumbnail_url || coverUrl;
    }
    videos.push({
      id: item.id,
      provider: "youtube",
      title: { zh: title, en: title },
      url: `https://www.youtube.com/watch?v=${item.id}`,
      coverUrl,
      publishedAt: "",
      durationSeconds: item.durationSeconds,
      stats: { views: null, likes: null, danmaku: null }
    });
  }
  const output = {
    syncedAt: new Date().toISOString(),
    playlistId,
    playlistUrl,
    siteUrl,
    title: title || "Blockspeedrun",
    videos
  };
  await writeFile(path.join(root, "data/blockspeedrun.json"), `${JSON.stringify(output, null, 2)}\n`);
  console.log(`Synced ${videos.length} YouTube playlist videos for BlockSpeedrun.`);
}

try {
  await run();
} catch (error) {
  console.error(`[error] ${error.message}`);
  process.exitCode = 1;
}
