const UNIT_SECOND = 1000;

export function parseTime(value) {
  if (typeof value === "number") {
    return Number.isSafeInteger(value) && value > 0 ? value : null;
  }
  if (typeof value !== "string") return null;

  const input = value.trim();
  const match = input.match(/^(\d+):(\d{1,2})(?::(\d{1,2}))?(?:\.(\d{1,3}))?$/);
  if (!match) return null;

  const parts = [Number(match[1]), Number(match[2])];
  let fraction = 0;
  if (match[3] !== undefined) {
    parts.push(Number(match[3]));
    fraction = Number((match[4] || "0").padEnd(3, "0"));
  } else {
    fraction = Number((match[4] || "0").padEnd(3, "0"));
  }

  // In mm:ss, the leading minutes may exceed 59. Every following field may not.
  if (parts.slice(1).some((part) => part > 59) || fraction > 999) return null;
  const [first, second, third = 0] = parts;
  const total = parts.length === 3
    ? ((first * 60 + second) * 60 + third) * UNIT_SECOND + fraction
    : (first * 60 + second) * UNIT_SECOND + fraction;
  return total > 0 ? total : null;
}

export function formatTime(value, options = {}) {
  if (!Number.isFinite(value) || value < 0) return "—";
  const milliseconds = Math.round(value);
  const hours = Math.floor(milliseconds / 3_600_000);
  const minutes = Math.floor((milliseconds % 3_600_000) / 60_000);
  const seconds = Math.floor((milliseconds % 60_000) / 1000);
  const millis = milliseconds % 1000;
  const showMillis = options.milliseconds !== false;
  const mm = String(minutes).padStart(2, "0");
  const ss = String(seconds).padStart(2, "0");
  const base = hours > 0 ? `${hours}:${mm}:${ss}` : `${minutes}:${ss}`;
  return showMillis ? `${base}.${String(millis).padStart(3, "0")}` : base;
}

export function formatDelta(value) {
  if (!Number.isFinite(value)) return "—";
  const sign = value > 0 ? "+" : value < 0 ? "−" : "";
  const absolute = Math.abs(Math.round(value));
  if (absolute < 60_000) return `${sign}${(absolute / 1000).toFixed(2)}s`;
  const minutes = Math.floor(absolute / 60_000);
  const seconds = ((absolute % 60_000) / 1000).toFixed(1).padStart(4, "0");
  return `${sign}${minutes}:${seconds}`;
}

export function formatDuration(totalSeconds) {
  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) return "—";
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = Math.floor(totalSeconds % 60);
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`
    : `${minutes}:${String(seconds).padStart(2, "0")}`;
}

export function formatCount(value, locale) {
  if (!Number.isFinite(value)) return null;
  if (locale === "zh") {
    if (value < 10_000) return new Intl.NumberFormat("zh-CN").format(value);
    const tenThousands = value / 10_000;
    const formatted = tenThousands >= 100 ? Math.round(tenThousands).toString() : tenThousands.toFixed(tenThousands >= 10 ? 1 : 2).replace(/\.0+$/, "");
    return `${formatted} 万`;
  }
  const divisor = value >= 1_000_000 ? 1_000_000 : value >= 1_000 ? 1_000 : 1;
  if (divisor === 1) return new Intl.NumberFormat("en").format(value);
  const scaled = value / divisor;
  const formatted = scaled >= 100 ? Math.round(scaled).toString() : scaled.toFixed(scaled >= 10 ? 1 : 2).replace(/\.0+$/, "");
  return `${formatted}${divisor === 1_000_000 ? "M" : "K"}`;
}
