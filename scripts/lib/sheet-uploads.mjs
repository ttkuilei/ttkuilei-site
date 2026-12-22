export function buildUncollectedVideoRows(videos, existingRows) {
  const known = new Set(existingRows.map((row) => String(row.videoId || "").trim()).filter(Boolean));
  const rows = [];
  for (const video of videos || []) {
    const id = String(video.id || "").trim();
    if (!id || known.has(id)) continue;
    known.add(id);
    const title = video.title?.zh ?? video.titleZh ?? video.title ?? "";
    const duration = video.durationSeconds === null || video.durationSeconds === undefined || video.durationSeconds === ""
      ? ""
      : (Number.isFinite(Number(video.durationSeconds)) ? Number(video.durationSeconds) : "");
    rows.push(["", id, "", String(title), String(video.publishedAt || ""), duration, "FALSE"]);
  }
  return rows;
}

export function buildUncollectedDurationRepairs(videos, existingRows) {
  const byId = new Map((videos || []).map((video) => [String(video.id || "").trim(), video]));
  const repairs = [];
  for (const row of existingRows) {
    if (String(row.collectionId || "").trim()) continue;
    const video = byId.get(String(row.videoId || "").trim());
    const duration = Number(video?.durationSeconds);
    if (video && Number.isFinite(duration) && duration > 0 && Number(row.durationSeconds) === 0) {
      repairs.push({ row: Number(row.__row), durationSeconds: Math.floor(duration) });
    }
  }
  return repairs;
}
