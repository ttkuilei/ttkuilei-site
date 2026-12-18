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
