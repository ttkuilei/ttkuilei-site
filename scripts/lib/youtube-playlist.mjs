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
    || "";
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
  const sections = data?.contents?.twoColumnBrowseResultsRenderer?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents || [];
  const output = [];
  for (const section of sections) {
    const entries = section.itemSectionRenderer?.contents || [];
    for (const entry of entries) {
      const item = entry.lockupViewModel;
      if (!item?.contentId) continue;
      const id = String(item.contentId);
      if (!/^[A-Za-z0-9_-]{11}$/.test(id)) continue;
      const title = item.metadata?.lockupMetadataViewModel?.title?.content || "";
      const durationSeconds = parseDurationSeconds(findDurationText(item.contentImage));
      output.push({
        id,
        title,
        durationSeconds,
        coverUrl: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`
      });
    }
  }
  return output;
}
