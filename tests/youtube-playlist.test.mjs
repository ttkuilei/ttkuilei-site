import test from "node:test";
import assert from "node:assert/strict";
import { extractYoutubePlaylistVideos, parseYoutubeInitialData, youtubePlaylistTitle } from "../scripts/lib/youtube-playlist.mjs";

test("YouTube playlist data extracts ordered videos, duration and covers", () => {
  const initial = {
    metadata: { playlistMetadataRenderer: { title: "Blockspeedrun" } },
    contents: {
      twoColumnBrowseResultsRenderer: {
        tabs: [{ tabRenderer: { content: { sectionListRenderer: {
          contents: [{ itemSectionRenderer: { contents: [
            { lockupViewModel: {
              contentId: "8fhSvHUONIk",
              metadata: { lockupMetadataViewModel: { title: { content: "Yellow Concrete Slab" } } },
              contentImage: { thumbnailViewModel: { overlays: [{ thumbnailBottomOverlayViewModel: { badges: [{ thumbnailBadgeViewModel: { text: "1:08" } }] } }] } }
            } },
            { lockupViewModel: {
              contentId: "MeWJNIF-GIc",
              metadata: { lockupMetadataViewModel: {} },
              contentImage: {}
            } }
          ] } }]
        } } } }]
      }
    }
  };
  const html = `var ytInitialData = ${JSON.stringify(initial)};</script>`;
  const data = parseYoutubeInitialData(html);
  assert.equal(youtubePlaylistTitle(data), "Blockspeedrun");
  assert.deepEqual(extractYoutubePlaylistVideos(data), [
    { id: "8fhSvHUONIk", title: "Yellow Concrete Slab", durationSeconds: 68, coverUrl: "https://i.ytimg.com/vi/8fhSvHUONIk/hqdefault.jpg" },
    { id: "MeWJNIF-GIc", title: "", durationSeconds: 0, coverUrl: "https://i.ytimg.com/vi/MeWJNIF-GIc/hqdefault.jpg" }
  ]);
});
