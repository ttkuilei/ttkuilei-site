import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const file = path.join(root, "data/twitch-clips.json");
const previous = JSON.parse(await readFile(file, "utf8").catch(() => '{"clips":[]}'));
const clientId = process.env.TWITCH_CLIENT_ID;
const clientSecret = process.env.TWITCH_CLIENT_SECRET;
if (!clientId || !clientSecret) {
  console.log("Twitch API credentials are not configured; keeping the last clip snapshot.");
  process.exit(0);
}
const tokenResponse = await fetch("https://id.twitch.tv/oauth2/token", {
  method: "POST",
  headers: { "content-type": "application/x-www-form-urlencoded" },
  body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, grant_type: "client_credentials" }),
  signal: AbortSignal.timeout(20_000)
});
if (!tokenResponse.ok) throw new Error(`Twitch OAuth HTTP ${tokenResponse.status}`);
const { access_token: token } = await tokenResponse.json();
const headers = { "client-id": clientId, authorization: `Bearer ${token}` };
const userResponse = await fetch("https://api.twitch.tv/helix/users?login=ttkuilei", { headers, signal: AbortSignal.timeout(20_000) });
if (!userResponse.ok) throw new Error(`Twitch user HTTP ${userResponse.status}`);
const user = (await userResponse.json()).data?.[0];
if (!user) throw new Error("找不到 Twitch 用户 ttkuilei");
const clipsResponse = await fetch(`https://api.twitch.tv/helix/clips?broadcaster_id=${encodeURIComponent(user.id)}&first=100`, { headers, signal: AbortSignal.timeout(20_000) });
if (!clipsResponse.ok) throw new Error(`Twitch clips HTTP ${clipsResponse.status}`);
const clips = ((await clipsResponse.json()).data || []).map((clip) => ({
  id: clip.id,
  url: clip.url,
  title: clip.title,
  thumbnailUrl: clip.thumbnail_url,
  views: clip.view_count,
  durationSeconds: clip.duration,
  publishedAt: clip.created_at,
  creator: clip.creator_name,
  game: clip.game_id
}));
await writeFile(file, `${JSON.stringify({ syncedAt: new Date().toISOString(), clips }, null, 2)}\n`);
console.log(`Synced ${clips.length} Twitch clips.`);
