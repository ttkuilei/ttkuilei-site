function byDate(a, b) {
  return Date.parse(a.completedOn || a.date) - Date.parse(b.completedOn || b.date) || String(a.id).localeCompare(String(b.id));
}

export function currentBest(records, filter = {}) {
  return records
    .filter((record) => record.published !== false)
    .filter((record) => !filter.categories || filter.categories.includes(record.category))
    .filter((record) => !filter.segmentId || record.segmentId === filter.segmentId)
    .sort((a, b) => a.timeMs - b.timeMs)[0] || null;
}

export function pbSeries(records, category, segmentId = "") {
  const withDelta = (items) => {
    let previous = null;
    return items.map((point) => {
      const improvementMs = previous === null ? null : point.timeMs - previous;
      previous = point.timeMs;
      return { ...point, valueMs: point.timeMs, improvementMs };
    });
  };
  if (category === "ANY") {
    const points = withDelta(records.filter((record) => record.published !== false && record.category === "ANY").sort(byDate));
    return points.length ? [{ category: "ANY", segmentId: null, points, dashedPaths: [], events: points }] : [];
  }

  const segments = segmentId
    ? [segmentId]
    : [...new Set(records.filter((record) => record.published !== false && ["AA", "AA_NO_THUNDER"].includes(record.category) && record.segmentId).map((record) => record.segmentId))];
  const result = [];
  for (const id of segments) {
    const normal = records.filter((record) => record.published !== false && record.category === "AA" && record.segmentId === id).sort(byDate);
    const noThunder = records.filter((record) => record.published !== false && record.category === "AA_NO_THUNDER" && record.segmentId === id).sort(byDate);
    const events = [...normal, ...noThunder]
      .map((point) => ({ ...point, branch: point.category === "AA" ? "standard" : "no-thunder" }))
      .sort((left, right) => {
        const difference = Date.parse(left.completedOn) - Date.parse(right.completedOn);
        if (difference) return difference;
        return (left.branch === "standard" ? 0 : 1) - (right.branch === "standard" ? 0 : 1) || String(left.id).localeCompare(String(right.id));
      });
    const dashedPaths = [];
    let anchor = null;
    let pending = [];
    for (const event of events) {
      if (event.branch === "standard") {
        if (pending.length) {
          dashedPaths.push([...(anchor ? [anchor] : []), ...pending, event]);
          pending = [];
        }
        anchor = event;
      } else {
        pending.push(event);
      }
    }
    if (pending.length) dashedPaths.push([...(anchor ? [anchor] : []), ...pending]);
    const solid = withDelta(normal);
    const normalizedEvents = withDelta(events);
    const eventById = new Map(normalizedEvents.map((event) => [event.id, event]));
    const normalizedPaths = dashedPaths.map((path) => path.map((event) => eventById.get(event.id)));
    if (solid.length || normalizedPaths.length) result.push({ category: "AA", segmentId: id, points: solid, dashedPaths: normalizedPaths, events: normalizedEvents });
  }
  return result;
}

export function usedSegments(records, category = "AA") {
  const categories = category === "AA" ? ["AA", "AA_NO_THUNDER"] : [category];
  return [...new Set(records
    .filter((record) => record.published !== false && categories.includes(record.category) && record.segmentId)
    .map((record) => record.segmentId))];
}

export function rankLeaderboard(rows) {
  const groups = new Map();
  for (const row of rows.filter((item) => item.published !== false)) {
    const key = `${row.segmentId}\u0000${row.rulesetId}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({ ...row });
  }
  const ranked = [];
  for (const [key, group] of groups) {
    group.sort((a, b) => a.timeMs - b.timeMs || String(a.id).localeCompare(String(b.id)));
    let previousTime = null;
    let previousRank = 0;
    group.forEach((row, index) => {
      const rank = row.timeMs === previousTime ? previousRank : index + 1;
      ranked.push({ ...row, rank, groupKey: key });
      previousTime = row.timeMs;
      previousRank = rank;
    });
  }
  return ranked;
}

export function bestRunsPerRunner(rows) {
  const statusOrder = { verified: 0, yes: 1, no: 2 };
  const groups = new Map();
  for (const row of rows.filter((item) => item.published !== false)) {
    const runner = String(row.runner || "").trim().toLowerCase().replace(/_+$/, "");
    const key = `${row.segmentId}\u0000${row.rulesetId}\u0000${runner}`;
    const current = groups.get(key);
    if (!current
      || row.timeMs < current.timeMs
      || (row.timeMs === current.timeMs && (statusOrder[row.status] ?? 9) < (statusOrder[current.status] ?? 9))) {
      groups.set(key, row);
    }
  }
  return [...groups.values()];
}

export function validDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = Date.parse(`${value}T00:00:00Z`);
  return Number.isFinite(parsed) && new Date(parsed).toISOString().slice(0, 10) === value;
}

export function validatePB(record, categories, segments) {
  const errors = [];
  if (!record.id) errors.push("缺少 id");
  if (!categories.some((item) => item.id === record.category)) errors.push(`未知类别 ${record.category}`);
  if (!validDate(record.completedOn)) errors.push("日期应为 YYYY-MM-DD");
  if (!Number.isSafeInteger(record.timeMs) || record.timeMs <= 0) errors.push("PB 用时必须为正整数毫秒");
  if (!record.videoId) errors.push("缺少视频 BV 号");
  if (["AA", "AA_NO_THUNDER"].includes(record.category) && !segments.some((item) => item.id === record.segmentId)) {
    errors.push("AA 成绩必须属于一个榜单分段");
  }
  return errors;
}

export function chooseLocalized(original, override, machine, locale) {
  if (locale === "zh" || !original) return original;
  if (override?.[locale]?.trim()) return override[locale].trim();
  if (machine?.[locale]?.trim()) return machine[locale].trim();
  return original;
}

export function isStale(isoDate, now = new Date(), staleAfterHours = 6) {
  const timestamp = Date.parse(isoDate);
  return !Number.isFinite(timestamp) || now.getTime() - timestamp > staleAfterHours * 3_600_000;
}
