import { currentBest, rankLeaderboard, usedSegments } from "../src/lib/core.mjs";
import { formatCount, formatDelta, formatDuration, formatTime } from "../src/lib/time.mjs";
import { collectionSeasonId } from "./lib/bilibili-collections.mjs";

const LANGS = { zh: "zh-CN", en: "en" };
const PAGES = ["home", "runs", "leaderboard", "clips", "projects", "videos"];
const TEXT = {
  zh: {
    nav: ["首页", "成绩", "AA榜单", "速通切片", "其他项目", "所有视频"],
    tagline: "Minecraft高版本速通玩家",
    profile: "B 站主页", light: "亮色", dark: "暗色", language: "EN",
    home: "首页", runs: "成绩", collections: "合集与系列", videos: "所有视频", projects: "其他项目", leaderboard: "AA榜单",
    runsNote: "AA 与 Any% 的 PB 走势图。",
    collectionsNote: "全部 B 站合集与系列，按原合集顺序排列。", projectsNote: "一些小项目，大部分是重开顺手刷出来的。",
    clips: "速通切片", clipsNote: "来自 Bilibili 的速通切片，按发布时间从新到旧排列。",
    videosNote: "全部 B 站投稿，可按时间、播放或点赞排序；互动数据会自动刷新。",
    boardNote: "社区维护的 1.21+ AA RSG 榜单，非官方成绩。",
    allSegments: "全部分段", allStates: "全部合规性", allVersions: "全部版本",
    includeBad: "包含不合规成绩",
    search: "搜索标题、合集或 BV 号", searchRunner: "搜索选手",
    current: "当前最佳", overall: "总体", segmentBest: "当前分段", date: "日期", time: "用时",
    version: "版本",
    change: "较上次", video: "视频", segment: "分段", collection: "合集",
    views: "播放", likes: "点赞", danmaku: "弹幕", publish: "发布", open: "打开视频",
    pbProgress: "AA PB", anyProgress: "Any% PB", line: "普通 AA", dashed: "AA · 无雷",
    empty: "暂无已发布的记录。", dataTable: "数据表", newest: "最近上传", allCollections: "全部合集", allVideos: "所有视频",
    totalCollections: "个合集与系列", loaded: "已载入", items: "条",
    rank: "名次", runner: "选手", state: "合规性（Verifiable）", evidence: "证据", run: "链接", proof: "证明",
    verified: "已过审", yes: "合规", no: "不合规", rules: "规则",
    updated: "数据更新", snapshot: "内容快照", sourceSheet: "查看原榜", count: "条",
    collapse: "折叠", expand: "展开", noResults: "没有符合条件的内容。"
  },
  en: {
    nav: ["Home", "PB Graphs", "AA Leaderboard", "Clips", "Other Categories", "All Videos"],
    tagline: "Minecraft Speedrunner · Modern Versions · All Advancements",
    profile: "Bilibili", light: "Light", dark: "Dark", language: "中文",
    home: "Home", runs: "PB Graphs", collections: "Collections", videos: "All Videos", projects: "Other Categories", leaderboard: "AA Leaderboard",
    runsNote: "PB progression for AA and Any%.",
    collectionsNote: "Every Bilibili collection and series, in its original order.", projectsNote: "Some miscellaneous categories, mostly gotten through resetting runs.",
    clips: "Speedrun clips", clipsNote: "Speedrun clips from Bilibili, newest first.",
    videosNote: "Every Bilibili upload, sortable by time, views or likes. Engagement data refreshes automatically.",
    boardNote: "A community-maintained 1.21+ AA RSG board. Results are not official.",
    allSegments: "All splits", allStates: "All checks", allVersions: "All versions",
    includeBad: "Include Unverifiable Runs",
    search: "Search title, collection or BV", searchRunner: "Search runners",
    current: "Current PB", overall: "Overall", segmentBest: "Current split", date: "Date", time: "Time", version: "Version",
    change: "Change", video: "Video", segment: "Split", collection: "Collection",
    views: "Views", likes: "Likes", danmaku: "Danmaku", publish: "Published", open: "Open video",
    pbProgress: "AA PBs", anyProgress: "Any% PBs", line: "AA", dashed: "AA · Thunderless",
    empty: "No published records yet.", dataTable: "Data table", newest: "Recently uploaded", allCollections: "All collections", allVideos: "All Videos",
    totalCollections: "collections and series", loaded: "Loaded", items: "items",
    rank: "Rank", runner: "Runner", state: "Verifiable", evidence: "Evidence", run: "Link", proof: "Proof",
    verified: "Verified", yes: "Verifiable", no: "Unverifiable", rules: "Rules",
    updated: "Data updated", snapshot: "Content snapshot", sourceSheet: "Source board", count: "records",
    collapse: "Collapse", expand: "Expand", noResults: "Nothing matches these filters."
  }
};

export function escapeHtml(value) {
  return String(value ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#039;");
}
const a = escapeHtml;
const json = (value) => JSON.stringify(value).replaceAll("<", "\\u003c").replaceAll("\u2028", "\\u2028").replaceAll("\u2029", "\\u2029");
const href = (locale, page = "home") => page === "home" ? `/${locale}/` : `/${locale}/${page}/`;

function date(value, locale, year = true) {
  return new Intl.DateTimeFormat(locale === "zh" ? "zh-CN" : "en-GB", { ...(year ? { year: "numeric" } : {}), month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(`${value}T00:00:00Z`));
}
function timestamp(value, locale) {
  return new Intl.DateTimeFormat(locale === "zh" ? "zh-CN" : "en-GB", { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Shanghai" }).format(new Date(value));
}
function icon(name) {
  const paths = {
    arrow: '<path d="M5 12h14m-6-6 6 6-6 6"/>',
    external: '<path d="M14 5h5v5m0-5-8 8M11 7H6a2 2 0 0 0-2 2v9c0 1.1.9 2 2 2h9a2 2 0 0 0 2-2v-5"/>',
    search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/>',
    chevron: '<path d="m7 10 5 5 5-5"/>'
  };
  return `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${paths[name] || paths.arrow}</svg>`;
}

function layout(content, locale, page, title, body) {
  const t = TEXT[locale];
  const other = locale === "zh" ? "en" : "zh";
  const nav = PAGES.map((item, index) => `<a href="${href(locale, item)}"${item === page ? ' aria-current="page"' : ""}>${a(t.nav[index])}</a>`).join("");
  const themeScript = `(function(){try{var s=localStorage.getItem("ttkuilei-theme");var d=window.matchMedia&&matchMedia("(prefers-color-scheme: dark)").matches;document.documentElement.dataset.theme=s==="dark"||s==="light"?s:(d?"dark":"light")}catch(e){document.documentElement.dataset.theme="light"}})();`;
  return `<!doctype html><html lang="${LANGS[locale]}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="theme-color" content="#0b1322"><title>${a(title)} · ttkuilei</title><meta name="description" content="${a(page === "home" ? t.tagline : title)}"><script>${themeScript}</script><link rel="icon" href="/assets/favicon.png" type="image/png" sizes="any"><link rel="stylesheet" href="/assets/styles.css"><script src="/assets/vendor/skinview3d.bundle.js"></script><script type="module" src="/assets/app.js"></script></head><body>
  <a class="skip" href="#main">跳到主要内容</a>
  <header class="header"><div class="shell header-inner"><a class="brand" href="${href(locale)}"><span class="mc-avatar" aria-hidden="true"></span><span class="brand-copy"><strong>ttkuilei</strong><small>MCSR for fun</small></span></a><nav aria-label="主导航">${nav}</nav><div class="header-actions"><button class="icon-button" type="button" data-theme-toggle aria-label="${a(t.dark)}"><span data-theme-icon>◐</span><span data-theme-label>${a(t.dark)}</span></button><a class="lang" href="${href(other, page)}" data-language-link="${href(other, page)}">${a(t.language)}</a></div></div></header>
  <main id="main">${body}</main>
  <footer class="footer"><div class="shell footer-inner"><span>ttkuilei · ${a(t.tagline)}</span><span>Minecraft · MCSR for fun</span></div></footer>
</body></html>`;
}

function chartPayload(content, locale) {
  const t = TEXT[locale];
  const allById = new Map(content.allVideos.map((video) => [video.id, video]));
  const videos = Object.fromEntries(content.pbs.flatMap((record) => {
    const video = content.byVideoId[record.videoId] || allById.get(record.videoId);
    return video ? [[record.videoId, { coverUrl: video.coverUrl || "" }]] : [];
  }));
  return {
    pbs: content.pbs,
    videos,
    segments: content.segments,
    locale,
    ui: {
      date: t.date, time: t.time, change: t.change, video: t.video, segment: t.segment, version: t.version,
      overall: t.overall, segmentBest: t.segmentBest, current: t.current, line: t.line,
      dashed: t.dashed, open: t.open, empty: t.empty, dataTable: t.dataTable,
      pbProgress: t.pbProgress, anyProgress: t.anyProgress
    }
  };
}

function chart(content, locale, id) {
  const t = TEXT[locale];
  const shown = new Set(usedSegments(content.pbs, "AA"));
  const used = content.segments.filter((segment) => shown.has(segment.id));
  const segments = `<button type="button" data-segment-filter="" class="chip is-active">${a(t.allSegments)}</button>` + used.map((segment) => `<button type="button" data-segment-filter="${a(segment.id)}" class="chip">${a(segment.label)}</button>`).join("");
  return `<section class="panel chart-panel" data-chart data-chart-id="${id}"><script type="application/json" data-chart-data>${json(chartPayload(content, locale))}</script>
    <div class="chart-controls"><div class="segmented" role="group"><button type="button" class="is-active" data-category="AA">AA</button><button type="button" data-category="ANY">Any%</button></div><div class="chips" data-segment-chips>${segments}</div></div>
    <div class="chart-summary"><div><small data-summary-title>${a(t.current)}</small><strong data-summary-time>—</strong><span data-summary-meta></span></div><div data-segment-summary hidden><small>${a(t.segmentBest)}</small><strong data-segment-time>—</strong><span data-segment-meta></span></div></div>
    <div class="chart-stage" data-chart-stage></div><div class="chart-legend" data-chart-legend></div><details class="table-details"><summary>${a(t.dataTable)}</summary><div class="table-wrap" data-chart-table></div></details>
  </section>`;
}

function videoDate(video, locale) { return date(video.publishedAt, locale, true); }
function cover(video) {
  return video.coverUrl
    ? `<span class="thumb"><img src="${a(video.coverUrl)}" alt="" loading="lazy" referrerpolicy="no-referrer"></span>`
    : `<span class="thumb thumb--empty" aria-hidden="true"><small>${a(video.provider === "youtube" ? "YOUTUBE" : "BILIBILI")}</small><b>${a(video.id)}</b></span>`;
}

function playlistVideoRow(video, locale) {
  const duration = Number(video.durationSeconds) > 0 ? `<span>${a(formatDuration(Number(video.durationSeconds)))}</span>` : "";
  return `<article class="video-row" data-youtube-video-id="${a(video.id)}">
    <a href="${a(video.url)}" target="_blank" rel="noopener noreferrer" tabindex="-1">${cover(video)}</a>
    <div class="video-main"><a class="video-title" href="${a(video.url)}" target="_blank" rel="noopener noreferrer">${a(video.title[locale] || video.title.zh)}</a><div class="video-sub">${duration}<span>YouTube</span></div></div>
    <div class="video-stats"><span class="muted">${a(locale === "zh" ? "打开视频" : "Open video")} ${icon("external")}</span></div>
  </article>`;
}
function videoRow(video, locale, collection = null, originalOrder = null) {
  const t = TEXT[locale];
  const stats = [["views", video.stats.views], ["likes", video.stats.likes], ["danmaku", video.stats.danmaku]].filter(([, value]) => Number.isFinite(value));
  const metrics = stats.map(([label, value]) => {
    const text = formatCount(value, locale) || "";
    const match = text.match(/^([\d.,]+)\s*([^\d.,]+)$/);
    return `<span><b><span data-stat-value="${label}">${a(match ? match[1] : text)}</span>${match ? `<small data-stat-unit="${label}">${a(match[2])}</small>` : ""}</b> ${a(t[label])}</span>`;
  }).join("");
  return `<article class="video-row" data-search-item data-video-id="${a(video.id)}" data-published="${a(video.publishedAt)}"${originalOrder === null ? "" : ` data-original-order="${originalOrder}"`} data-views="${video.stats.views ?? -1}" data-likes="${video.stats.likes ?? -1}" data-search="${a(`${video.title.zh} ${video.id} ${collection?.title || ""} ${video.title.en || ""}`.toLowerCase())}">
    <a href="${a(video.url)}" target="_blank" rel="noopener noreferrer" tabindex="-1">${cover(video)}</a>
    <div class="video-main"><a class="video-title" href="${a(video.url)}" target="_blank" rel="noopener noreferrer">${a(video.title[locale] || video.title.zh)}</a><div class="video-sub"><span>${a(videoDate(video, locale))}</span><span>${a(formatDuration(video.durationSeconds))}</span>${collection ? `<span>${a(collection.title)}</span>` : ""}<span>${a(video.id)}</span></div></div>
    <div class="video-stats">${stats.length ? metrics : `<span class="muted" data-no-stats>${a(t.open)} ${icon("external")}</span>`}</div>
  </article>`;
}

function pageHead(locale, title, note = "", extra = "") {
  return `<div class="shell page-head"><div><h1>${a(title)}</h1>${note ? `<p>${a(note)}</p>` : ""}</div>${extra}</div>`;
}

function aaTime(value) { return formatTime(value, { milliseconds: false }); }

function character() {
  return `<div class="character-stage" data-character aria-label="ttkuilei 的 Minecraft 角色"><div class="character-glow"></div><canvas class="skin-canvas" data-skin-canvas width="230" height="245"></canvas><div class="character-shadow"></div></div>`;
}

function home(content, locale) {
  const t = TEXT[locale];
  const any = currentBest(content.pbs, { categories: ["ANY"] });
  const aa = currentBest(content.pbs, { categories: ["AA"] });
  const recent = content.allVideos.slice(0, 5);
  return `<section class="home-intro"><div class="shell intro-row"><div class="intro-copy"><h1>ttkuilei</h1><p>${a(t.tagline)}</p><div class="intro-links"><a class="button" href="${a(content.profile.bilibiliSearch)}" target="_blank" rel="noopener noreferrer">${a(t.profile)} ${icon("external")}</a><a class="button" href="${a(content.profile.twitch)}" target="_blank" rel="noopener noreferrer">Twitch ${icon("external")}</a><a class="button" href="${a(content.profile.youtube)}" target="_blank" rel="noopener noreferrer">YouTube ${icon("external")}</a><a class="button" href="${a(content.profile.speedrun)}" target="_blank" rel="noopener noreferrer">SRC ${icon("external")}</a></div></div>${character()}</div>
    <div class="shell summary-grid"><article><small>AA</small><strong>${a(aa ? `${aaTime(aa.timeMs)}${aa.version ? ` - ${aa.version}` : ""}` : "—")}</strong><span>${aa ? a(date(aa.completedOn, locale)) : ""}</span></article><article><small>Any%</small><strong>${a(any ? `${formatTime(any.timeMs)}${any.version ? ` - ${any.version}` : ""}` : "—")}</strong><span>${any ? a(date(any.completedOn, locale)) : ""}</span></article></div>
  </section>
  <div class="shell home-main"><section><div class="section-title"><h2>${a(t.runs)}</h2><a href="${href(locale, "runs")}">${a(t.dataTable)} ${icon("arrow")}</a></div>${chart(content, locale, "home-chart")}</section>
  <section><div class="section-title"><h2>${a(t.newest)}</h2><a href="${href(locale, "videos")}">${a(t.allVideos)} ${icon("arrow")}</a></div><div class="video-list-compact">${recent.map((video) => videoRow(video, locale)).join("")}</div></section></div>`;
}

function runs(content, locale) {
  const t = TEXT[locale];
  return `${pageHead(locale, t.runs, t.runsNote)}<div class="shell content-narrow">${chart(content, locale, "runs-chart")}</div>`;
}

function collections(content, locale, mode = "all") {
  const t = TEXT[locale];
  const single = mode !== "all";
  const selectedId = mode === "projects" ? "projects" : mode === "clips" ? "clips-speedrun" : "";
  const selected = content.collections.filter((item) => item.hidden !== true && (!single || item.id === selectedId));
  const totalExpected = selected.reduce((sum, item) => sum + Number(item.expectedCount || 0), 0);
  const title = mode === "projects" ? t.projects : mode === "clips" ? t.clips : t.collections;
  const note = mode === "projects" ? t.projectsNote : mode === "clips" ? t.clipsNote : t.collectionsNote;
  const directory = single ? "" : `<div class="collection-index"><div class="collection-index-head"><strong>${selected.length}</strong><span>${a(t.totalCollections)} · ${a(t.loaded)} ${content.memberships.length} / ${totalExpected} ${a(t.items)}</span></div><div class="collection-links">${selected.map((item) => `<a href="#collection-${a(item.id)}"><i class="collection-index-dot"></i><span>${a(item.title)}</span><small>${content.memberships.filter((m) => m.collectionId === item.id).length}/${item.expectedCount}</small></a>`).join("")}</div></div>`;
  const groups = selected.map((collection) => {
    const rows = content.memberships.filter((item) => item.collectionId === collection.id);
    return `<details class="collection-group" id="collection-${a(collection.id)}" data-collection-group open><summary><div><h2>${a(collection.title)}</h2><span class="type-label">${a(collection.type === "series" ? "SERIES" : "COLLECTION")}</span></div><span class="collection-count"><b data-visible-count>${rows.length}</b> / ${collection.expectedCount ?? rows.length} ${a(t.items)} ${icon("chevron")}</span></summary><div class="collection-videos"${mode === "clips" ? " data-live-stats" : ""}>${rows.map((row) => videoRow(row.video, locale, mode === "clips" ? null : collection)).join("")}<p class="empty" hidden data-group-empty>${a(t.noResults)}</p></div></details>`;
  }).join("");
  const tools = mode === "clips" ? `<span class="live-stamp"><i class="status"></i><span data-live-updated>${a(t.updated)} ${a(timestamp(content.videosSyncedAt, locale))}</span></span>` : single ? "" : `<label class="search">${icon("search")}<input type="search" data-collection-search placeholder="${a(t.search)}" autocomplete="off"></label>`;
  return `${pageHead(locale, title, note, tools)}<div class="shell content">${directory}${groups}<p class="empty" data-collections-empty hidden>${a(t.noResults)}</p></div>`;
}

function allVideosPage(content, locale) {
  const t = TEXT[locale];
  const items = content.allVideos;
  const collectionTitles = new Map();
  for (const membership of content.memberships) {
    const collection = content.collections.find((item) => item.id === membership.collectionId);
    if (!collection || collection.type !== "collection" || collectionTitles.has(membership.videoId)) continue;
    collectionTitles.set(membership.videoId, collection.title);
  }
  const labels = locale === "zh"
    ? { sort: "排序", time: "按时间", views: "按播放", likes: "按点赞", order: "顺序", desc: "倒序", asc: "正序" }
    : { sort: "Sort by", time: "Time", views: "Views", likes: "Likes", order: "Order", desc: "Descending", asc: "Ascending" };
  return `${pageHead(locale, t.videos, t.videosNote)}
    <div class="shell content"><div class="video-controls"><label class="search all-videos-search">${icon("search")}<input type="search" data-global-video-search placeholder="${a(t.search)}" autocomplete="off"></label><div class="video-sorts"><label>${a(labels.sort)}<select data-video-sort><option value="time">${a(labels.time)}</option><option value="views">${a(labels.views)}</option><option value="likes">${a(labels.likes)}</option></select></label><label>${a(labels.order)}<select data-video-order><option value="desc">${a(labels.desc)}</option><option value="asc">${a(labels.asc)}</option></select></label></div></div>
    <div class="collection-videos" data-global-video-list>${items.map((video, index) => videoRow(video, locale, collectionTitles.has(video.id) ? { title: collectionTitles.get(video.id) } : null, index)).join("")}<p class="empty" data-global-video-empty hidden>${a(t.noResults)}</p></div></div>`;
}

function clipsPage(content, locale) {
  const t = TEXT[locale];
  const rows = content.memberships
    .filter((item) => item.collectionId === "clips-speedrun")
    .sort((left, right) => right.video.publishedAt.localeCompare(left.video.publishedAt));
  return `${pageHead(locale, t.clips, t.clipsNote, `<span class="live-stamp"><i class="status"></i><span data-live-updated>${locale === "zh" ? "正在获取实时数据" : "Fetching live data"}</span></span>`)}
    <div class="shell content"><div class="section-title"><h2>${locale === "zh" ? "Bilibili 切片合集" : "Bilibili Clips Compilations"}</h2><span>${rows.length} ${a(t.items)}</span></div><div class="collection-videos" data-live-stats>${rows.map((row) => videoRow(row.video, locale)).join("")}</div></div>`;
}

function projectsPage(content, locale) {
  const t = TEXT[locale];
  const projectRows = content.memberships.filter((item) => item.collectionId === "projects");
  const bacIds = ["bac-solo", "bac-coop"];
  const bacCards = bacIds.map((id) => {
    const collection = content.collections.find((item) => item.id === id);
    const rows = content.memberships.filter((item) => item.collectionId === id);
    const latest = [...rows].sort((left, right) => right.video.publishedAt.localeCompare(left.video.publishedAt))[0];
    const coverUrl = latest?.video.coverUrl || "";
    const seasonId = collectionSeasonId(collection);
    const href = seasonId ? `https://space.bilibili.com/3546652853930972/lists/${seasonId}?type=season` : "https://space.bilibili.com/3546652853930972/lists";
    return `<a class="bac-card" href="${a(href)}" target="_blank" rel="noopener noreferrer"><div class="bac-cover"><img src="${a(coverUrl)}" alt="" loading="lazy" referrerpolicy="no-referrer"><span>${icon("play")}</span></div><div class="bac-copy"><h3>${a(collection?.title || id)}</h3><p>${rows.length} ${a(locale === "zh" ? "个视频" : "videos")}</p></div></a>`;
  }).join("");
  const smallLabel = locale === "zh" ? "小项目" : "Miscellaneous";
  const bacNote = locale === "zh" ? "BlazeandCave's数据包单人/合作速通纪录。" : "BlazeandCave's datapack solo and co-op speedrun records.";
  const blockSpeedrun = content.blockSpeedrun || { siteUrl: "https://blockspeedrun.com/", videos: [] };
  const blockSpeedrunSite = blockSpeedrun.siteUrl || "https://blockspeedrun.com/";
  const blockSpeedrunPlaylist = blockSpeedrun.playlistUrl || "https://www.youtube.com/playlist?list=PLRhEK5493k2M";
  const blockSpeedrunNote = locale === "zh"
    ? `官网地址：<a href="${a(blockSpeedrunSite)}" target="_blank" rel="noopener noreferrer">${a(blockSpeedrunSite)}</a> · 合集链接：<a href="${a(blockSpeedrunPlaylist)}" target="_blank" rel="noopener noreferrer">${a(blockSpeedrunPlaylist)}</a>`
    : `Official website: <a href="${a(blockSpeedrunSite)}" target="_blank" rel="noopener noreferrer">${a(blockSpeedrunSite)}</a> · Playlist: <a href="${a(blockSpeedrunPlaylist)}" target="_blank" rel="noopener noreferrer">${a(blockSpeedrunPlaylist)}</a>`;
  const blockSpeedrunRows = (blockSpeedrun.videos || []).map((video) => playlistVideoRow(video, locale)).join("");
  return `<div class="shell content project-content"><div class="project-tabs" role="tablist"><button type="button" role="tab" id="project-tab-small" aria-controls="project-panel-small" aria-selected="true" data-project-tab="small">${a(smallLabel)}</button><button type="button" role="tab" id="project-tab-bac" aria-controls="project-panel-bac" aria-selected="false" data-project-tab="bac">BAC</button><button type="button" role="tab" id="project-tab-blockspeedrun" aria-controls="project-panel-blockspeedrun" aria-selected="false" data-project-tab="blockspeedrun">BlockSpeedrun</button></div><section id="project-panel-small" role="tabpanel" aria-labelledby="project-tab-small" data-project-panel="small"><p class="project-tab-note">${a(t.projectsNote)}</p><div class="collection-videos">${projectRows.map((row) => videoRow(row.video, locale)).join("")}</div></section><section id="project-panel-bac" role="tabpanel" aria-labelledby="project-tab-bac" data-project-panel="bac" hidden><p class="project-tab-note">${a(bacNote)}</p><div class="bac-grid">${bacCards}</div></section><section id="project-panel-blockspeedrun" role="tabpanel" aria-labelledby="project-tab-blockspeedrun" data-project-panel="blockspeedrun" hidden><p class="project-tab-note">${blockSpeedrunNote}</p><div class="collection-videos">${blockSpeedrunRows}</div></section></div>`;
}

function leaderboard(content, locale) {
  const t = TEXT[locale];
  const ranked = rankLeaderboard(content.leaderboard.runs);
  const rankedVerifiable = rankLeaderboard(content.leaderboard.verifiableRuns?.length ? content.leaderboard.verifiableRuns : content.leaderboard.runs.filter((row) => row.status !== "no"));
  const segmentLabel = (id) => content.segments.find((item) => item.id === id)?.label || id;
  const segmentOrder = new Map(content.segments.map((item) => [item.id, item.order]));
  const checkLabel = (status) => t[status] || status;
  const renderRows = (rankedRows) => {
    const groups = new Map();
    for (const row of rankedRows) {
      if (!groups.has(row.groupKey)) groups.set(row.groupKey, []);
      groups.get(row.groupKey).push(row);
    }
    const orderedGroups = [...groups.values()].sort((left, right) => (segmentOrder.get(right[0].segmentId) || 0) - (segmentOrder.get(left[0].segmentId) || 0));
    return orderedGroups.map((rows) => {
      const first = rows[0];
      const rowsHtml = rows.map((row) => {
        const evidence = [
          row.videoUrl ? `<a href="${a(row.videoUrl)}" target="_blank" rel="noopener noreferrer">${a(t.run)}</a>` : "",
          row.proofUrl ? `<a href="${a(row.proofUrl)}" target="_blank" rel="noopener noreferrer">${a(t.proof)}</a>` : ""
        ].join("");
        return `<div class="board-row" data-board-row data-state="${a(row.status)}" data-search="${a(row.runner.toLowerCase())}"><span class="rank">${String(row.rank).padStart(2, "0")}</span><strong>${a(row.runner)}</strong><time>${a(date(row.date, locale))}</time><span class="mono time">${a(aaTime(row.timeMs))}</span><span class="state ${row.status}"${row.reason ? ` title="${a(row.reason)}" data-reason="${a(row.reason)}"` : ""}>${a(checkLabel(row.status))}</span><span class="evidence">${evidence}</span></div>`;
      }).join("");
      return `<section class="board-group panel" data-board-group data-segment="${a(first.segmentId)}" data-ruleset="${a(first.rulesetId)}"><div class="board-group-head"><h2>${a(segmentLabel(first.segmentId))}</h2><span data-group-count data-count-unit="${a(t.count)}">${rows.length} ${a(t.count)}</span></div><div class="board-table"><div class="board-row board-row--head"><span>#</span><span>${a(t.runner)}</span><span>${a(t.date)}</span><span>${a(t.time)}</span><span>${a(t.state)}</span><span>${a(t.evidence)}</span></div>${rowsHtml}</div></section>`;
    }).join("");
  };
  const html = renderRows(ranked);
  const htmlVerifiable = renderRows(rankedVerifiable);
  return `${pageHead(locale, t.leaderboard, t.boardNote, `<div class="head-links"><a class="button" href="${a(content.profile.leaderboard)}" target="_blank" rel="noopener noreferrer">${a(t.sourceSheet)} ${icon("external")}</a><a class="button" href="https://www.speedrun.com/mc" target="_blank" rel="noopener noreferrer">${locale === "zh" ? "查看 SRC 官方榜" : "Official SRC board"} ${icon("external")}</a></div>`)}
  <div class="shell content"><div class="filters panel"><label>${a(t.segment)}<select data-board-filter="segment"><option value="">${a(t.allSegments)}</option>${content.segments.filter((s) => ranked.some((r) => r.segmentId === s.id)).reverse().map((s) => `<option value="${a(s.id)}">${a(s.label)}</option>`).join("")}</select></label><label class="check-toggle"><span>${a(t.state)}</span><span class="check-control"><input type="checkbox" data-board-filter="noncompliant" checked><b>${a(t.includeBad)}</b></span></label><label class="search">${icon("search")}<input type="search" data-board-filter="query" placeholder="${a(t.searchRunner)}"></label></div><div data-board-groups><div data-board-view="all">${html}</div><div data-board-view="verifiable" hidden>${htmlVerifiable}</div></div><p class="empty" data-board-empty hidden>${a(t.noResults)}</p></div>`;
}

export function renderPage(content, locale, page) {
  const t = TEXT[locale];
  let body;
  if (page === "home") body = home(content, locale);
  else if (page === "runs") body = runs(content, locale);
  else if (page === "clips") body = clipsPage(content, locale);
  else if (page === "collections") body = collections(content, locale);
  else if (page === "videos") body = allVideosPage(content, locale);
  else if (page === "projects") body = projectsPage(content, locale);
  else body = leaderboard(content, locale);
  return layout(content, locale, page, t[page], body);
}

export function renderRootRedirect() {
  return `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><link rel="icon" href="/assets/favicon.png" type="image/png" sizes="any"><title>ttkuilei</title><script>try{location.replace((localStorage.getItem("ttkuilei-locale")==="en"?"/en/":"/zh/")+location.hash)}catch(e){location.replace("/zh/")}</script><body><a href="/zh/">中文</a> · <a href="/en/">English</a></body></html>`;
}
