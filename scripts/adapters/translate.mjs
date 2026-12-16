import { createHash } from "node:crypto";

const glossary = {
  AA: "AA",
  Any: "Any%",
  ANY: "Any%",
  RSG: "RSG",
  Unverified: "Unverified",
  Minecraft: "Minecraft",
  ttkuilei: "ttkuilei"
};

export function sourceHash(text, model = "cached") {
  return createHash("sha256").update(JSON.stringify({ target: "en", text, glossary, model })).digest("hex");
}

export function applyOverrideAndCache(item, overrides, cache) {
  const title = item.title?.zh || "";
  const description = item.description?.zh || "";
  const titleKey = sourceHash(title);
  const descriptionKey = sourceHash(description);
  const override = overrides[`video:${item.id}`] || {};
  const titleEn = override.title?.trim() || cache[titleKey]?.translation?.trim() || "";
  const descriptionEn = override.description?.trim() || (description ? cache[descriptionKey]?.translation?.trim() || "" : "");
  return {
    ...item,
    title: { zh: title, ...(titleEn ? { en: titleEn } : {}) },
    description: { zh: description, ...(descriptionEn ? { en: descriptionEn } : {}) }
  };
}

function cleanJsonResponse(text) {
  const trimmed = String(text || "").trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  const parsed = JSON.parse(trimmed);
  return { title: String(parsed.title || "").trim(), description: String(parsed.description || "").trim() };
}

export async function translateFields({ title, description }, { apiKey, model, apiBase, fetchImpl = fetch }) {
  if (!apiKey) return null;
  const response = await fetchImpl(`${apiBase.replace(/\/$/, "")}/chat/completions`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content: "Translate speedrun content from Simplified Chinese to concise natural English. Preserve names, times and game terms. Keep: AA, Any%, RSG, Unverified, Minecraft, ttkuilei. Return JSON only with string fields title and description. An empty source yields an empty translation."
        },
        { role: "user", content: JSON.stringify({ title, description }) }
      ]
    }),
    signal: AbortSignal.timeout(30_000)
  });
  if (!response.ok) throw new Error(`翻译接口返回 HTTP ${response.status}`);
  const data = await response.json();
  return cleanJsonResponse(data.choices?.[0]?.message?.content);
}

export async function enrichVideos(videos, overrides, cache, options) {
  const nextCache = { ...cache };
  let pending = 0;
  const warnings = [];
  for (const collection of Object.values(videos)) {
    for (let index = 0; index < collection.length; index += 1) {
      const item = collection[index];
      const titleKey = sourceHash(item.title.zh);
      const descriptionKey = sourceHash(item.description.zh);
      const override = overrides[`video:${item.id}`] || {};
      const needsTitle = !override.title && !nextCache[titleKey];
      const needsDescription = item.description.zh && !override.description && !nextCache[descriptionKey];
      if ((needsTitle || needsDescription) && options.apiKey) {
        try {
          const result = await translateFields(
            { title: needsTitle ? item.title.zh : "", description: needsDescription ? item.description.zh : "" },
            options
          );
          const now = new Date().toISOString();
          if (needsTitle && result.title) nextCache[titleKey] = { source: item.title.zh, translation: result.title, model: options.model, createdAt: now };
          if (needsDescription && result.description) nextCache[descriptionKey] = { source: item.description.zh, translation: result.description, model: options.model, createdAt: now };
        } catch (error) {
          pending += 1;
          warnings.push(`${item.id}: ${error.message}`);
        }
      } else if ((needsTitle || needsDescription) && !options.apiKey) {
        pending += 1;
      }
      collection[index] = applyOverrideAndCache(item, overrides, nextCache);
    }
  }
  return {
    videos,
    cache: nextCache,
    warnings,
    pending,
    complete: pending === 0
  };
}
