export function rowsToObjects(rows) {
  if (!Array.isArray(rows) || rows.length === 0) return [];
  const headers = rows[0].map((header) => String(header || "").trim());
  if (headers.some((header) => !header)) throw new Error("表格第一行必须包含名称完整、非空的表头");
  if (new Set(headers).size !== headers.length) throw new Error("表格存在重复表头");
  return rows.slice(1)
    .map((row, index) => ({ row, sheetRow: index + 2 }))
    .filter(({ row }) => row.some((cell) => String(cell ?? "").trim() !== ""))
    .map(({ row, sheetRow }) => ({
      __row: sheetRow,
      ...Object.fromEntries(headers.map((header, column) => [header, String(row[column] ?? "").trim()]))
    }));
}

export function booleanValue(value, fallback = false) {
  if (typeof value === "boolean") return value;
  const normalized = String(value ?? "").trim().toLowerCase();
  if (["true", "1", "yes", "y", "是", "已发布"].includes(normalized)) return true;
  if (["false", "0", "no", "n", "否", "草稿"].includes(normalized)) return false;
  return fallback;
}

export function numberValue(value) {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  const normalized = String(value ?? "").replaceAll(",", "").trim();
  if (!normalized) return null;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

export function required(row, names, label) {
  for (const name of names) {
    if (!String(row[name] ?? "").trim()) throw new Error(`第 ${row.__row} 行缺少 ${label}（${name}）`);
  }
}
