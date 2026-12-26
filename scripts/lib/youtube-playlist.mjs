import { parseDurationSeconds } from "./duration.mjs";

export function parseYoutubeInitialData(html) {
  const marker = "var ytInitialData = ";
  const start = html.indexOf(marker);
  if (start < 0) throw new Error("YouTube 页面中没有找到 ytInitialData");
  const end = html.indexOf(";</script>", start);
  if (end < 0) throw new Error("YouTube ytInitialData 不完整");
  return JSON.parse(html.slice(start + marker.length, end));
}

export function youtubePlaylistTitle(data) {
  return data?.metadata?.playlistMetadataRenderer?.title
    || data?.header?.pageHeaderRenderer?.pageTitle
    || data?.header?.playlistHeaderRenderer?.title?.simpleText
    || data?.header?.playlistHeaderRenderer?.title?.runs?.map((run) => run.text).join("")
    || "";
}

export function youtubePlaylistCount(data) {
  let count = 0;
  const walk = (value) => {
    if (count || value === null || value === undefined) return;
    if (typeof value === "string") {
      const match = value.trim().match(/^([\d,]+)\s+videos?$/i);
      if (match) count = Number(match[1].replaceAll(",", ""));
      return;
    }
    if (typeof value !== "object") return;
    for (const child of Array.isArray(value) ? value : Object.values(value)) walk(child);
  };
  walk(data?.header || data);
  return count;
}

function findDurationText(value) {
  if (!value || typeof value !== "object") return "";
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = findDurationText(item);
      if (found) return found;
    }
    return "";
  }
  const badge = value.thumbnailBadgeViewModel?.text;
  if (badge) return badge;
  const oldBadge = value.thumbnailOverlayTimeStatusRenderer?.text?.simpleText;
  if (oldBadge) return oldBadge;
  for (const child of Object.values(value)) {
    const found = findDurationText(child);
    if (found) return found;
  }
  return "";
}

export function extractYoutubePlaylistVideos(data) {
  const output = [];
  const seen = new Set();
  const add = (id, title, duration) => {
    id = String(id || "");
    if (!/^[A-Za-z0-9_-]{11}$/.test(id) || seen.has(id)) return;
    seen.add(id);
    output.push({
      id,
      title: String(title || ""),
      durationSeconds: parseDurationSeconds(duration),
      coverUrl: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`
    });
  };
  const walk = (value) => {
    if (!value || typeof value !== "object") return;
    if (Array.isArray(value)) {
      for (const item of value) walk(item);
      return;
    }
    if (value.lockupViewModel?.contentId) {
      const item = value.lockupViewModel;
      add(
        item.contentId,
        item.metadata?.lockupMetadataViewModel?.title?.content || "",
        findDurationText(item.contentImage)
      );
    }
    if (value.playlistVideoRenderer?.videoId) {
      const item = value.playlistVideoRenderer;
      const title = item.title?.simpleText || item.title?.runs?.map((run) => run.text).join("") || "";
      const duration = item.lengthSeconds
        || item.lengthText?.simpleText
        || item.lengthText?.runs?.map((run) => run.text).join("")
        || "";
      add(item.videoId, title, duration);
    }
    for (const child of Object.values(value)) walk(child);
  };
  walk(data?.contents || data);
  return output;
}

export function findYoutubeContinuationToken(data) {
  let token = "";
  const walk = (value) => {
    if (token || !value || typeof value !== "object") return;
    if (Array.isArray(value)) {
      for (const item of value) walk(item);
      return;
    }
    if (value.continuationCommand?.token) {
      token = value.continuationCommand.token;
      return;
    }
    for (const child of Object.values(value)) walk(child);
  };
  walk(data?.contents || data);
  return token;
}
