import test from "node:test";
import assert from "node:assert/strict";
import { extractYoutubePlaylistVideos, findYoutubeContinuationToken, parseYoutubeInitialData, youtubePlaylistCount, youtubePlaylistTitle } from "../scripts/lib/youtube-playlist.mjs";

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

test("YouTube Android playlist renderer and continuation tokens are supported", () => {
  const data = {
    header: { pageHeaderRenderer: { pageTitle: "Blockspeedrun" } },
    contents: { singleColumnBrowseResultsRenderer: { tabs: [{ tabRenderer: { content: { sectionListRenderer: {
      contents: [{ playlistVideoListRenderer: { contents: [
        { playlistVideoRenderer: {
          videoId: "D0y9u3UCkFc",
          title: { runs: [{ text: "Sniffer Egg 14.592s (Set Seed)" }] },
          lengthText: { runs: [{ text: "0:53" }] },
          lengthSeconds: "53"
        } },
        { continuationItemRenderer: { continuationCommand: { token: "next-page" } } }
      ] } }]
    } } } }] } }
  };
  assert.equal(youtubePlaylistTitle(data), "Blockspeedrun");
  assert.deepEqual(extractYoutubePlaylistVideos(data), [{
    id: "D0y9u3UCkFc",
    title: "Sniffer Egg 14.592s (Set Seed)",
    durationSeconds: 53,
    coverUrl: "https://i.ytimg.com/vi/D0y9u3UCkFc/hqdefault.jpg"
  }]);
  assert.equal(findYoutubeContinuationToken(data), "next-page");
});

test("playlist count reads the video total from the header", () => {
  const data = { header: { pageHeaderRenderer: { metadata: { text: "23 videos" } } } };
  assert.equal(youtubePlaylistCount(data), 23);
});
