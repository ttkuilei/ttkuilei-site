import { currentBest, pbSeries } from "./core.mjs";
import { formatCount, formatDelta, formatDuration, formatTime } from "./time.mjs";
import { md5 } from "./md5.mjs";

const locale = document.documentElement.lang.startsWith("zh") ? "zh" : "en";
try { localStorage.setItem("ttkuilei-locale", locale); } catch {}
const esc = (value) => String(value ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const dateText = (value, withYear = true) => new Intl.DateTimeFormat(locale === "zh" ? "zh-CN" : "en-GB", { ...(withYear ? { year: "numeric" } : {}), month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(`${value}T00:00:00Z`));

const root = document.documentElement;
const themeButton = document.querySelector("[data-theme-toggle]");
const themeLabel = document.querySelector("[data-theme-label]");
const themeIcon = document.querySelector("[data-theme-icon]");
function paintThemeButton() {
  const dark = root.dataset.theme === "dark";
  if (themeLabel) themeLabel.textContent = dark ? (locale === "zh" ? "亮色" : "Light") : (locale === "zh" ? "暗色" : "Dark");
  if (themeIcon) themeIcon.textContent = dark ? "☀" : "◐";
  themeButton?.setAttribute("aria-pressed", String(dark));
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#0b1322" : "#f4f7fc");
}
paintThemeButton();
themeButton?.addEventListener("click", () => {
  const next = root.dataset.theme === "dark" ? "light" : "dark";
  root.dataset.theme = next;
  try { localStorage.setItem("ttkuilei-theme", next); } catch {}
  paintThemeButton();
});
for (const link of document.querySelectorAll("[data-language-link]")) {
  link.addEventListener("click", () => { link.href = `${link.dataset.languageLink}${location.search}${location.hash}`; });
}

const characterStage = document.querySelector("[data-character]");
const skinCanvas = document.querySelector("[data-skin-canvas]");
if (characterStage && skinCanvas && globalThis.skinview3d?.SkinViewer) {
  try {
    const viewer = new globalThis.skinview3d.SkinViewer({
      canvas: skinCanvas,
      width: 230,
      height: 245,
      skin: "/assets/ttkuilei-skin.png"
    });
    viewer.controls.enabled = false;
    viewer.autoRotate = false;
    let targetYaw = 0, targetPitch = 0, yaw = 0, pitch = 0;
    const turn = (event) => {
      const rect = characterStage.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      const rangeX = Math.max(window.innerWidth / 2, rect.width / 2);
      const rangeY = Math.max(window.innerHeight / 2, rect.height / 2);
      const x = Math.max(-1, Math.min(1, (event.clientX - centerX) / rangeX));
      const y = Math.max(-1, Math.min(1, (event.clientY - centerY) / rangeY));
      targetYaw = x * .9;
      targetPitch = y * .28;
    };
    const rest = () => { targetYaw = 0; targetPitch = 0; };
    window.addEventListener("pointermove", turn, { passive: true });
    document.documentElement.addEventListener("mouseleave", rest);
    window.addEventListener("blur", rest);
    const animate = () => {
      yaw += (targetYaw - yaw) * .14;
      pitch += (targetPitch - pitch) * .14;
      viewer.playerObject.rotation.y = yaw;
      const head = viewer.playerObject.skin?.head;
      if (head) {
        head.rotation.y = yaw * .5;
        head.rotation.x = pitch;
      }
      viewer.render();
      requestAnimationFrame(animate);
    };
    animate();
  } catch (error) {
    console.warn("3D skin renderer failed", error);
  }
}

function segmentLabel(payload, id) { return payload.segments.find((segment) => segment.id === id)?.label || id || "—"; }
function pbTime(value, category) { return formatTime(value, { milliseconds: category === "ANY" }); }
function versionClass(version) { return `version-${String(version || "unknown").replace(/[^a-zA-Z0-9]+/g, "-")}`; }
function versionGroup(payload, version) {
  const value = String(version || "");
  if (["26.2", "26.3"].includes(value)) return { id: "26.2-26.3", label: segmentLabel(payload, "26.2-26.3"), className: versionClass(value) };
  if (value === "26.4" || value === "26.1") return { id: value, label: value, className: versionClass(value) };
  if (/^1\.21\.(?:6|7|8|9|10)$/.test(value)) return { id: "1.21.6-1.21.10", label: segmentLabel(payload, "1.21.6-1.21.10"), className: versionClass(value) };
  if (/^1\.21(?:\.|$)/.test(value)) return { id: "1.21-1.21.5", label: segmentLabel(payload, "1.21-1.21.5"), className: versionClass(value) };
  return { id: value || "unknown", label: value || "—", className: versionClass(value) };
}

function chartPath(points, xScale, yScale) {
  return points.map((point, index) => {
    const x = xScale(Date.parse(point.completedOn));
    const y = yScale(point.valueMs);
    return index === 0 ? `M${x.toFixed(1)},${y.toFixed(1)}` : `H${x.toFixed(1)}V${y.toFixed(1)}`;
  }).join("");
}

function initChart(rootElement) {
  const payload = JSON.parse(rootElement.querySelector("[data-chart-data]").textContent);
  const ui = payload.ui;
  const params = new URLSearchParams(location.search);
  const state = {
    category: params.get("category") === "ANY" ? "ANY" : "AA",
    segment: params.get("segment") || ""
  };
  if (state.category === "ANY") state.segment = "";
  const stage = rootElement.querySelector("[data-chart-stage]");
  const legend = rootElement.querySelector("[data-chart-legend]");
  const categoryButtons = [...rootElement.querySelectorAll("[data-category]")];
  const segmentButtons = [...rootElement.querySelectorAll("[data-segment-filter]")];
  const segmentBox = rootElement.querySelector("[data-segment-chips]");

  function summary() {
    const categories = state.category === "AA" ? ["AA"] : ["ANY"];
    const best = currentBest(payload.pbs, { categories });
    const selected = state.category === "AA" ? currentBest(payload.pbs, { categories: ["AA"], segmentId: state.segment }) : null;
    rootElement.querySelector("[data-summary-time]").textContent = best ? pbTime(best.timeMs, state.category) : "—";
    rootElement.querySelector("[data-summary-meta]").textContent = best ? `${dateText(best.completedOn)} · ${best.segmentId ? segmentLabel(payload, best.segmentId) : "Any%"}` : "";
    const box = rootElement.querySelector("[data-segment-summary]");
    box.hidden = !state.segment;
    if (state.segment) {
      rootElement.querySelector("[data-segment-time]").textContent = selected ? pbTime(selected.timeMs, "AA") : "—";
      rootElement.querySelector("[data-segment-meta]").textContent = `${segmentLabel(payload, state.segment)}${selected ? ` · ${dateText(selected.completedOn)}` : ""}`;
    }
  }

  function draw() {
    summary();
    categoryButtons.forEach((button) => button.classList.toggle("is-active", button.dataset.category === state.category));
    segmentBox.hidden = state.category !== "AA";
    segmentButtons.forEach((button) => button.classList.toggle("is-active", button.dataset.segmentFilter === state.segment));
    const series = pbSeries(payload.pbs, state.category, state.segment);
    const points = series.flatMap((item) => item.events);
    if (!points.length) {
      stage.onpointerdown = null;
      stage.innerHTML = `<p class="empty">${esc(ui.empty)}</p>`;
      legend.innerHTML = "";
      rootElement.querySelector("[data-chart-table]").innerHTML = "";
      return;
    }
    const width = 860, height = 650, left = 66, right = 22, top = 26, bottom = 54;
    const plotW = width - left - right, plotH = height - top - bottom;
    const dates = points.map((p) => Date.parse(p.completedOn));
    const values = points.map((p) => p.valueMs);
    const d0 = Math.min(...dates), d1 = Math.max(...dates), v0 = Math.min(...values), v1 = Math.max(...values);
    const ds = d1 - d0 || 1, vs = v1 - v0 || Math.max(1000, v1 * .01);
    const x = (date) => d1 === d0 ? left + plotW / 2 : left + ((date - d0) / ds) * plotW;
    const y = (value) => top + ((value - v0) / vs) * plotH;
    const yTicks = [0, .25, .5, .75, 1].map((ratio) => v0 + ratio * vs);
    const xTicks = d1 === d0 ? [d0] : [d0, d0 + ds / 2, d1];
    const grid = yTicks.map((value) => `<g class="grid"><line x1="${left}" x2="${width - right}" y1="${y(value)}" y2="${y(value)}"></line><text x="${left - 10}" y="${y(value) + 4}" text-anchor="end">${esc(formatTime(value, { milliseconds: false }))}</text></g>`).join("");
    const xLabels = xTicks.map((value) => {
      const anchor = value === d0 ? "start" : value === d1 ? "end" : "middle";
      return `<span class="axis-${anchor}" style="left:${x(value)}px">${esc(dateText(new Date(value).toISOString().slice(0, 10), false))}</span>`;
    }).join("");
    let lines = "", dots = "";
    for (const item of series) {
      const lineClass = (point) => state.category === "AA" ? versionClass(point.version) : "neutral";
      if (item.points.length === 1) {
        const point = item.points[0];
        const px = x(Date.parse(point.completedOn));
        const py = y(point.valueMs);
        lines += `<path class="series-line ${lineClass(point)}" d="M${(px - 20).toFixed(1)},${py.toFixed(1)}H${px.toFixed(1)}"/>`;
      }
      for (let index = 1; index < item.points.length; index += 1) {
        const edge = [item.points[index - 1], item.points[index]];
        lines += `<path class="series-line ${lineClass(item.points[index])}" d="${chartPath(edge, x, y)}"/>`;
      }
      for (const dashed of item.dashedPaths) {
        for (let index = 1; index < dashed.length; index += 1) {
          const edge = [dashed[index - 1], dashed[index]];
          lines += `<path class="series-line dashed ${versionClass(dashed[index].version)}" d="${chartPath(edge, x, y)}"/>`;
        }
      }
      for (const point of item.events) {
        const px = x(Date.parse(point.completedOn)), py = y(point.valueMs);
        const name = point.category === "AA_NO_THUNDER" ? "AA · 无雷" : point.category === "ANY" ? "Any%" : "AA";
        const text = `${state.category === "AA" ? `${segmentLabel(payload, item.segmentId)} · ` : ""}${name}, ${dateText(point.completedOn)}, ${pbTime(point.timeMs, point.category)}`;
        dots += `<g class="chart-point ${point.branch === "no-thunder" ? "hollow" : ""}" tabindex="0" role="link" data-point="${series.indexOf(item)}:${item.events.indexOf(point)}" aria-label="${esc(text)}"><circle class="hit" cx="${px}" cy="${py}" r="16"/><circle class="dot" cx="${px}" cy="${py}" r="5"/></g>`;
      }
    }
    stage.innerHTML = `<div class="chart-x-sticky" style="width:${width}px" aria-hidden="true">${xLabels}</div><svg class="pb-svg" viewBox="0 0 ${width} ${height}" role="img"><title>${esc(state.category === "AA" ? ui.pbProgress : ui.anyProgress)}</title>${grid}${lines}${dots}</svg><div class="tooltip" data-tooltip hidden></div>`;
    const tooltip = stage.querySelector("[data-tooltip]");
    let pinnedKey = null;
    const clearPinned = () => {
      pinnedKey = null;
      tooltip.classList.remove("pinned");
      for (const pinned of stage.querySelectorAll(".chart-point.is-pinned")) pinned.classList.remove("is-pinned");
    };
    for (const pointElement of stage.querySelectorAll(".chart-point")) {
      const [si, pi] = pointElement.dataset.point.split(":").map(Number);
      const item = series[si], point = item.events[pi];
      const pointKey = pointElement.dataset.point;
      const show = (pinned = false) => {
        const coverUrl = payload.videos?.[point.videoId]?.coverUrl;
        tooltip.innerHTML = `${coverUrl ? `<img class="tooltip-cover" src="${esc(coverUrl)}" alt="" referrerpolicy="no-referrer">` : ""}<small>${esc(state.category === "AA" ? segmentLabel(payload, item.segmentId) : "Any%")} · ${esc(point.category === "AA_NO_THUNDER" ? ui.dashed : state.category === "ANY" ? "Any%" : "AA")}</small><strong>${esc(pbTime(point.timeMs, point.category))}</strong><dl><div><dt>${esc(ui.date)}</dt><dd>${esc(dateText(point.completedOn))}</dd></div><div><dt>${esc(ui.version)}</dt><dd>${esc(point.version || "—")}</dd></div><div><dt>${esc(ui.change)}</dt><dd>${esc(formatDelta(point.improvementMs))}</dd></div></dl>${point.videoId ? `<a class="tooltip-link" href="https://www.bilibili.com/video/${esc(point.videoId)}" target="_blank" rel="noopener noreferrer">${esc(ui.open)} ↗</a>` : ""}`;
        tooltip.hidden = false;
        tooltip.classList.toggle("pinned", pinned);
        const rect = pointElement.querySelector(".dot").getBoundingClientRect(), bounds = stage.getBoundingClientRect();
        const below = rect.top - bounds.top < 285;
        tooltip.classList.toggle("below", below);
        const halfWidth = tooltip.offsetWidth / 2;
        const rawLeft = rect.left + rect.width / 2 - bounds.left + stage.scrollLeft;
        const visibleLeft = stage.scrollLeft + halfWidth + 12;
        const visibleRight = stage.scrollLeft + stage.clientWidth - halfWidth - 12;
        tooltip.style.left = `${visibleRight >= visibleLeft ? Math.max(visibleLeft, Math.min(visibleRight, rawLeft)) : rawLeft}px`;
        tooltip.style.top = below
          ? `${rect.bottom - bounds.top + stage.scrollTop + 12}px`
          : `${rect.top - bounds.top + stage.scrollTop - 10}px`;
      };
      pointElement.addEventListener("pointerenter", () => { if (!pinnedKey) show(); });
      pointElement.addEventListener("pointerleave", () => { if (!pinnedKey) tooltip.hidden = true; });
      pointElement.addEventListener("focus", () => { if (!pinnedKey) show(); });
      pointElement.addEventListener("blur", () => { if (!pinnedKey) tooltip.hidden = true; });
      pointElement.addEventListener("click", () => {
        if (pinnedKey === pointKey) {
          clearPinned();
          tooltip.hidden = true;
          return;
        }
        clearPinned();
        pinnedKey = pointKey;
        pointElement.classList.add("is-pinned");
        show(true);
      });
      pointElement.addEventListener("keydown", (event) => {
        if (event.key === "Enter" && point.videoId) window.open(`https://www.bilibili.com/video/${point.videoId}`, "_blank", "noopener,noreferrer");
        if (event.key === "Escape" && pinnedKey) {
          clearPinned();
          tooltip.hidden = true;
        }
      });
    }
    stage.onpointerdown = (event) => {
      if (!pinnedKey || event.target.closest(".chart-point") || tooltip.contains(event.target)) return;
      clearPinned();
      tooltip.hidden = true;
    };
    const versionGroups = new Map();
    for (const point of series.flatMap((item) => item.events)) {
      const group = versionGroup(payload, point.version);
      if (!versionGroups.has(group.id)) versionGroups.set(group.id, group);
    }
    const versionLegend = state.category === "AA"
      ? [...versionGroups.values()].map((group) => `<span><i class="line-swatch ${group.className}"></i>${esc(group.label)}</span>`).join("")
      : "";
    const styleLegend = `<span><i class="line-swatch ${state.category === "AA" ? "style-key" : "neutral"}"></i>${esc(state.category === "AA" ? ui.line : "Any%")}${state.category === "AA" && series.some((item) => item.dashedPaths.length) ? ` <i class="line-swatch dashed style-key"></i>${esc(ui.dashed.split(" · ").at(-1))}` : ""}</span>`;
    const legendHtml = versionLegend + styleLegend;
    legend.innerHTML = legendHtml;
    rootElement.querySelector("[data-chart-table]").innerHTML = `<table><thead><tr><th>${esc(ui.date)}</th><th>${esc(ui.segment)}</th><th>AA / Any%</th><th>${esc(ui.version)}</th><th>${esc(ui.time)}</th><th>${esc(ui.video)}</th></tr></thead><tbody>${series.flatMap((item) => item.events.map((point) => `<tr><td>${esc(point.completedOn)}</td><td>${esc(segmentLabel(payload, point.segmentId))}</td><td>${esc(point.category === "AA_NO_THUNDER" ? ui.dashed : point.category === "ANY" ? "Any%" : "AA")}</td><td>${esc(point.version || "—")}</td><td class="mono">${esc(pbTime(point.timeMs, point.category))}</td><td><a href="https://www.bilibili.com/video/${esc(point.videoId)}" target="_blank" rel="noopener noreferrer">${esc(point.videoId)} ↗</a></td></tr>`)).join("")}</tbody></table>`;
  }

  categoryButtons.forEach((button) => button.addEventListener("click", () => {
    state.category = button.dataset.category;
    if (state.category === "ANY") state.segment = "";
    const next = new URLSearchParams();
    if (state.category === "ANY") next.set("category", "ANY");
    if (state.segment) next.set("segment", state.segment);
    history.replaceState(null, "", `${location.pathname}${next.size ? `?${next}` : ""}`);
    draw();
  }));
  segmentButtons.forEach((button) => button.addEventListener("click", () => {
    state.category = "AA";
    state.segment = button.dataset.segmentFilter;
    const next = new URLSearchParams();
    if (state.segment) next.set("segment", state.segment);
    history.replaceState(null, "", `${location.pathname}${next.size ? `?${next}` : ""}`);
    draw();
  }));
  draw();
}
for (const element of document.querySelectorAll("[data-chart]")) initChart(element);

const collectionSearch = document.querySelector("[data-collection-search]");
if (collectionSearch) {
  const groups = [...document.querySelectorAll("[data-collection-group]")];
  collectionSearch.addEventListener("input", () => {
    const query = collectionSearch.value.trim().toLowerCase();
    let any = false;
    for (const group of groups) {
      let count = 0;
      for (const item of group.querySelectorAll("[data-search-item]")) {
        const match = !query || item.dataset.search.includes(query);
        item.hidden = !match;
        if (match) count += 1;
      }
      group.hidden = query ? count === 0 : false;
      if (query && count) group.open = true;
      group.querySelector("[data-visible-count]").textContent = String(count);
      group.querySelector("[data-group-empty]").hidden = count !== 0;
      any ||= count > 0;
    }
    document.querySelector("[data-collections-empty]").hidden = any;
  });
}

const globalVideoSearch = document.querySelector("[data-global-video-search]");
if (globalVideoSearch) {
  const list = document.querySelector("[data-global-video-list]");
  const empty = document.querySelector("[data-global-video-empty]");
  const sortField = document.querySelector("[data-video-sort]");
  const sortOrder = document.querySelector("[data-video-order]");
  const items = () => [...list.querySelectorAll("[data-search-item]")];
  const applySearch = () => {
    const query = globalVideoSearch.value.trim().toLowerCase();
    let visible = 0;
    for (const item of items()) {
      item.hidden = Boolean(query) && !item.dataset.search.includes(query);
      if (!item.hidden) visible += 1;
    }
    empty.hidden = visible > 0;
  };
  const sortVideos = () => {
    const field = sortField.value;
    const direction = sortOrder.value === "asc" ? 1 : -1;
    const sorted = items().sort((left, right) => {
      if (field === "time") {
        return direction * (Date.parse(left.dataset.published) - Date.parse(right.dataset.published)) || left.dataset.videoId.localeCompare(right.dataset.videoId);
      }
      const leftValue = Number(left.dataset[field]);
      const rightValue = Number(right.dataset[field]);
      if (leftValue < 0 && rightValue >= 0) return 1;
      if (rightValue < 0 && leftValue >= 0) return -1;
      return direction * (leftValue - rightValue) || left.dataset.videoId.localeCompare(right.dataset.videoId);
    });
    for (const item of sorted) list.insertBefore(item, empty);
  };
  globalVideoSearch.addEventListener("input", () => {
    applySearch();
  });
  sortField.addEventListener("change", sortVideos);
  sortOrder.addEventListener("change", sortVideos);
  sortVideos();
  applySearch();
}

const projectTabs = [...document.querySelectorAll("[data-project-tab]")];
if (projectTabs.length) {
  const activateProjectTab = (name) => {
    for (const tab of projectTabs) {
      const active = tab.dataset.projectTab === name;
      tab.setAttribute("aria-selected", String(active));
      tab.tabIndex = active ? 0 : -1;
    }
    for (const panel of document.querySelectorAll("[data-project-panel]")) panel.hidden = panel.dataset.projectPanel !== name;
  };
  for (const tab of projectTabs) tab.addEventListener("click", () => activateProjectTab(tab.dataset.projectTab));
  activateProjectTab(new URLSearchParams(location.search).get("tab") === "bac" ? "bac" : "small");
}

const boardRoot = document.querySelector("[data-board-groups]");
if (boardRoot) {
  const controls = Object.fromEntries([...document.querySelectorAll("[data-board-filter]")].map((control) => [control.dataset.boardFilter, control]));
  const params = new URLSearchParams(location.search);
  controls.segment.value = params.get("segment") || "";
  controls.query.value = params.get("q") || "";
  controls.noncompliant.checked = params.get("include") !== "no";
  const views = Object.fromEntries([...boardRoot.querySelectorAll("[data-board-view]")].map((view) => [view.dataset.boardView, view]));
  function filterBoard() {
    const query = controls.query.value.trim().toLowerCase();
    let any = false;
    const activeView = controls.noncompliant.checked ? views.all : views.verifiable;
    views.all.hidden = activeView !== views.all;
    views.verifiable.hidden = activeView !== views.verifiable;
    const groups = [...activeView.querySelectorAll("[data-board-group]")];
    for (const group of groups) {
      const groupMatch = !controls.segment.value || group.dataset.segment === controls.segment.value;
      let count = 0;
      for (const row of group.querySelectorAll("[data-board-row]")) {
        const match = groupMatch && (controls.noncompliant.checked || row.dataset.state !== "no") && (!query || row.dataset.search.includes(query));
        row.hidden = !match;
        if (match) count += 1;
      }
      const countLabel = group.querySelector("[data-group-count]");
      if (countLabel) countLabel.textContent = `${count} ${countLabel.dataset.countUnit}`;
      group.hidden = count === 0;
      any ||= count > 0;
    }
    document.querySelector("[data-board-empty]").hidden = any;
    const next = new URLSearchParams();
    for (const [key, value] of [["segment", controls.segment.value], ["q", controls.query.value.trim()]]) if (value) next.set(key, value);
    if (!controls.noncompliant.checked) next.set("include", "no");
    history.replaceState(null, "", `${location.pathname}${next.size ? `?${next}` : ""}`);
  }
  Object.values(controls).forEach((control) => control.addEventListener(control.type === "search" ? "input" : "change", filterBoard));
  filterBoard();
}

let observeLiveRow = () => {};
const liveStatsRoot = document.querySelector("[data-live-stats]");
if (liveStatsRoot) {
  const rows = [...liveStatsRoot.querySelectorAll("[data-video-id]")];
  const stamp = document.querySelector("[data-live-updated]");
  const lazy = liveStatsRoot.hasAttribute("data-lazy-stats");
  let lastSuccess = 0;
  let jsonpCounter = 0;
  const liveVideo = (bvid) => new Promise((resolve) => {
    const callback = `__ttkuileiStat${Date.now()}_${jsonpCounter++}`;
    const script = document.createElement("script");
    const finish = (value) => {
      delete globalThis[callback];
      script.remove();
      resolve(value);
    };
    const timer = setTimeout(() => finish(null), 6000);
    globalThis[callback] = (payload) => {
      clearTimeout(timer);
      finish(payload);
    };
    script.onerror = () => {
      clearTimeout(timer);
      finish(null);
    };
    script.src = `https://api.bilibili.com/x/web-interface/view?bvid=${encodeURIComponent(bvid)}&jsonp=jsonp&callback=${callback}`;
    document.head.appendChild(script);
  });
  async function refreshLiveStats(batch = rows) {
    let succeeded = 0;
    const queue = [...batch];
    async function worker() {
      while (queue.length) {
        const row = queue.shift();
        try {
          const payload = await liveVideo(row.dataset.videoId);
          if (!payload || payload.code !== 0) continue;
          const stat = payload.data?.stat || {};
          for (const [key, value] of [["views", stat.view], ["likes", stat.like], ["danmaku", stat.danmaku]]) {
            if (!Number.isFinite(value)) continue;
            if (key === "views" || key === "likes") row.dataset[key] = String(value);
            const target = row.querySelector(`[data-stat-value="${key}"]`);
            if (target) {
              const text = formatCount(value, locale);
              const match = text.match(/^([\d.,]+)\s*([^\d.,]+)$/);
              target.textContent = match ? match[1] : text;
              const unit = row.querySelector(`[data-stat-unit="${key}"]`);
              if (unit) {
                if (match) {
                  unit.textContent = match[2];
                  unit.hidden = false;
                } else unit.hidden = true;
              }
            }
          }
          succeeded += 1;
        } catch {
          // Cached server-side metrics remain visible when the public API is blocked.
        }
      }
    }
    await Promise.all([worker(), worker(), worker()]);
    if (succeeded && stamp) {
      lastSuccess = Date.now();
      const time = new Intl.DateTimeFormat(locale === "zh" ? "zh-CN" : "en-GB", { hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date());
      stamp.textContent = `${locale === "zh" ? "数据更新" : "Data updated"} ${time}`;
    } else if (stamp && !lastSuccess) {
      stamp.textContent = locale === "zh" ? "实时更新暂不可用，显示缓存数据" : "Live update unavailable; showing cached data";
    }
  }
  if (!lazy) {
    refreshLiveStats(rows);
    setInterval(() => { if (!document.hidden) refreshLiveStats(rows); }, 300_000);
  } else {
    const seen = new Set();
    const observer = new IntersectionObserver((entries) => {
      const batch = entries
        .filter((entry) => entry.isIntersecting && !seen.has(entry.target))
        .map((entry) => entry.target);
      for (const row of batch) {
        seen.add(row);
        observer.unobserve(row);
      }
      if (batch.length) refreshLiveStats(batch);
    }, { rootMargin: "120px" });
    observeLiveRow = (row) => observer.observe(row);
    rows.forEach((row) => observer.observe(row));
    setInterval(() => {
      if (!document.hidden && seen.size) refreshLiveStats([...seen]);
    }, 300_000);
  }
}

const globalVideoList = document.querySelector("[data-global-video-list]");
if (globalVideoList) {
  let hiddenVideoIds = new Set();
  try {
    hiddenVideoIds = new Set(JSON.parse(globalVideoList.dataset.hiddenVideoIds || "[]"));
  } catch {}
  const mixinTable = [46,47,18,2,53,8,23,32,15,50,10,31,58,3,45,35,27,43,5,49,33,9,42,19,29,28,14,39,12,38,41,13,37,48,7,16,24,55,40,61,26,17,0,1,60,51,30,4,22,25,54,21,56,59,6,63,57,62,11,36,20,34,44,52];
  let uploadJsonpCounter = 0;
  const uploadJsonp = (url) => new Promise((resolve) => {
    const callback = `__ttkuileiUpload${Date.now()}_${uploadJsonpCounter++}`;
    const script = document.createElement("script");
    const finish = (value) => {
      delete globalThis[callback];
      script.remove();
      resolve(value);
    };
    const timer = setTimeout(() => finish(null), 7000);
    globalThis[callback] = (payload) => {
      clearTimeout(timer);
      finish(payload);
    };
    script.onerror = () => {
      clearTimeout(timer);
      finish(null);
    };
    script.src = `${url}${url.includes("?") ? "&" : "?"}jsonp=jsonp&callback=${callback}`;
    document.head.appendChild(script);
  });
  const signedQuery = (params, mixinKey) => {
    const all = { ...params, wts: Math.floor(Date.now() / 1000) };
    const query = Object.keys(all).sort().map((key) => {
      const value = String(all[key]).replace(/[!'()*]/g, "");
      return `${encodeURIComponent(key)}=${encodeURIComponent(value)}`;
    }).join("&");
    return `${query}&w_rid=${md5(query + mixinKey)}`;
  };
  const secondsFromDuration = (value) => {
    const parts = String(value || "").split(":").map(Number);
    return parts.every(Number.isFinite) ? parts.reduce((total, part) => total * 60 + part, 0) : 0;
  };
  const createUploadRow = (item) => {
    const id = item.bvid;
    const title = String(item.title || id).replace(/<[^>]+>/g, "");
    const publishedAt = new Date(Number(item.created) * 1000).toISOString().slice(0, 10);
    const durationSeconds = secondsFromDuration(item.length);
    const article = document.createElement("article");
    article.className = "video-row";
    article.dataset.searchItem = "";
    article.dataset.videoId = id;
    article.dataset.published = publishedAt;
    article.dataset.views = Number.isFinite(Number(item.play)) ? String(Number(item.play)) : "-1";
    article.dataset.likes = Number.isFinite(Number(item.like)) ? String(Number(item.like)) : "-1";
    article.dataset.search = `${title} ${id}`.toLowerCase();
    const coverUrl = item.pic ? `https:${String(item.pic).replace(/^https?:/, "")}` : "";
    const initial = (key, value) => {
      if (!Number.isFinite(value)) return `<b><span data-stat-value="${key}">—</span><small data-stat-unit="${key}" hidden></small></b>`;
      const text = formatCount(value, locale) || "—";
      const match = text.match(/^([\d.,]+)\s*([^\d.,]+)$/);
      return `<b><span data-stat-value="${key}">${esc(match ? match[1] : text)}</span><small data-stat-unit="${key}"${match ? "" : " hidden"}>${esc(match ? match[2] : "")}</small></b>`;
    };
    article.innerHTML = `<a href="https://www.bilibili.com/video/${esc(id)}" target="_blank" rel="noopener noreferrer" tabindex="-1"><span class="thumb">${coverUrl ? `<img src="${esc(coverUrl)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ""}</span></a><div class="video-main"><a class="video-title" href="https://www.bilibili.com/video/${esc(id)}" target="_blank" rel="noopener noreferrer">${esc(title)}</a><div class="video-sub"><span>${esc(dateText(publishedAt))}</span><span>${esc(formatDuration(durationSeconds))}</span><span>${esc(id)}</span></div></div><div class="video-stats"><span>${initial("views", Number(item.play))} ${locale === "zh" ? "播放" : "Views"}</span><span>${initial("likes", null)} ${locale === "zh" ? "点赞" : "Likes"}</span><span>${initial("danmaku", Number(item.video_review))} ${locale === "zh" ? "弹幕" : "Danmaku"}</span></div>`;
    return article;
  };
  async function discoverLatestUploads() {
    let keys;
    try {
      keys = await fetch("/wbi-keys.json", { cache: "no-store" }).then((response) => response.json());
    } catch {
      document.documentElement.dataset.uploadsSync = `code-${payload?.code ?? "none"}`;
      return;
    }
    const imageKey = keys.imageKey;
    const subKey = keys.subKey;
    if (!imageKey || !subKey) {
      document.documentElement.dataset.uploadsSync = "unavailable";
      return;
    }
    const rawKey = imageKey + subKey;
    const mixinKey = mixinTable.map((index) => rawKey[index]).join("").slice(0, 32);
    const query = signedQuery({
      mid: "3546652853930972", pn: 1, ps: 50, order: "pubdate", platform: "web", web_location: 1550101,
      dm_img_list: "[]", dm_img_str: "V2ViR0wgMS4wIChPcGVuR0wgRVMgMi4wIENocm9taXVtKQ", dm_img_inter: '{"ds":[],"wh":[0,0,0],"of":[0,0,0]}'
    }, mixinKey);
    const payload = await uploadJsonp(`https://api.bilibili.com/x/space/wbi/arc/search?${query}`);
    if (payload?.code !== 0) {
      document.documentElement.dataset.uploadsSync = "unavailable";
      return;
    }
    document.documentElement.dataset.uploadsSync = "ok";
    const existing = new Set([...globalVideoList.querySelectorAll("[data-video-id]")].map((row) => row.dataset.videoId));
    const fresh = (payload.data?.list?.vlist || []).filter((item) => item.bvid && !existing.has(item.bvid) && !hiddenVideoIds.has(item.bvid));
    if (!fresh.length) return;
    const anchor = globalVideoList.querySelector("[data-search-item]");
    const created = fresh.map((item) => createUploadRow(item));
    for (const row of created.reverse()) {
      globalVideoList.insertBefore(row, anchor);
      observeLiveRow(row);
    }
  }
  discoverLatestUploads();
}
