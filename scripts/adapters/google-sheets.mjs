import { createSign } from "node:crypto";

function base64Url(value) {
  return Buffer.from(value).toString("base64url");
}

async function accessToken(credentials, fetchImpl) {
  const now = Math.floor(Date.now() / 1000);
  const header = base64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = base64Url(JSON.stringify({
    iss: credentials.client_email,
    scope: "https://www.googleapis.com/auth/spreadsheets",
    aud: credentials.token_uri || "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600
  }));
  const unsigned = `${header}.${claim}`;
  const signer = createSign("RSA-SHA256");
  signer.update(unsigned);
  signer.end();
  const signature = signer.sign(credentials.private_key).toString("base64url");
  const response = await fetchImpl(credentials.token_uri || "https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${unsigned}.${signature}`
    })
  });
  if (!response.ok) throw new Error(`Google OAuth 请求失败（${response.status}）`);
  const data = await response.json();
  if (!data.access_token) throw new Error("Google OAuth 没有返回 access_token");
  return data.access_token;
}

export function parseServiceAccount(raw) {
  if (!raw) throw new Error("缺少 GOOGLE_SERVICE_ACCOUNT_JSON");
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error("GOOGLE_SERVICE_ACCOUNT_JSON 不是有效的 JSON");
  }
  if (!parsed.client_email || !parsed.private_key) throw new Error("服务账号 JSON 缺少 client_email 或 private_key");
  return parsed;
}

export function createSheetsClient(credentials, fetchImpl = fetch) {
  let tokenPromise;
  const getToken = () => {
    tokenPromise ||= accessToken(credentials, fetchImpl);
    return tokenPromise;
  };

  return {
    async values(spreadsheetId, range, { optional = false } = {}) {
      const token = await getToken();
      const endpoint = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}?valueRenderOption=FORMATTED_VALUE`;
      const response = await fetchImpl(endpoint, {
        headers: { authorization: `Bearer ${token}`, accept: "application/json" }
      });
      if (!response.ok) {
        const detail = await response.text().catch(() => "");
        if (optional && (response.status === 400 || response.status === 404)) return [];
        throw new Error(`读取 Google 表格 ${range} 失败（${response.status}）${detail ? `: ${detail.slice(0, 160)}` : ""}`);
      }
      const data = await response.json();
      return data.values || [];
    },
    async append(spreadsheetId, range, rows) {
      if (!Array.isArray(rows) || rows.length === 0) return { updatedRows: 0 };
      const token = await getToken();
      const endpoint = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`;
      const response = await fetchImpl(endpoint, {
        method: "POST",
        headers: { authorization: `Bearer ${token}`, accept: "application/json", "content-type": "application/json" },
        body: JSON.stringify({ majorDimension: "ROWS", values: rows })
      });
      if (!response.ok) {
        const detail = await response.text().catch(() => "");
        throw new Error(`追加 Google 表格 ${range} 失败（${response.status}）${detail ? `: ${detail.slice(0, 160)}` : ""}`);
      }
      const data = await response.json();
      return data.updates || { updatedRows: rows.length };
    },
    async update(spreadsheetId, range, rows) {
      const token = await getToken();
      const endpoint = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}?valueInputOption=RAW`;
      const response = await fetchImpl(endpoint, {
        method: "PUT",
        headers: { authorization: `Bearer ${token}`, accept: "application/json", "content-type": "application/json" },
        body: JSON.stringify({ majorDimension: "ROWS", values: rows })
      });
      if (!response.ok) {
        const detail = await response.text().catch(() => "");
        throw new Error(`更新 Google 表格 ${range} 失败（${response.status}）${detail ? `: ${detail.slice(0, 160)}` : ""}`);
      }
      const data = await response.json();
      return data.updatedCells ?? 0;
    },
    async clear(spreadsheetId, range) {
      const token = await getToken();
      const endpoint = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}:clear`;
      const response = await fetchImpl(endpoint, {
        method: "POST",
        headers: { authorization: `Bearer ${token}`, accept: "application/json", "content-type": "application/json" },
        body: "{}"
      });
      if (!response.ok) {
        const detail = await response.text().catch(() => "");
        throw new Error(`清空 Google 表格 ${range} 失败（${response.status}）${detail ? `: ${detail.slice(0, 160)}` : ""}`);
      }
    }
  };
}
