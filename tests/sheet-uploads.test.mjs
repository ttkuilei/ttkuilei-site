import test from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import { buildUncollectedDurationRepairs, buildUncollectedVideoRows } from "../scripts/lib/sheet-uploads.mjs";
import { createSheetsClient } from "../scripts/adapters/google-sheets.mjs";

test("uncollected uploads become blank-collection rows and existing IDs are skipped", () => {
  const videos = [
    { id: "BVexisting", title: { zh: "已在表中" }, publishedAt: "2026-12-17", durationSeconds: 60 },
    { id: "BVnew", title: { zh: "新投稿" }, publishedAt: "2026-12-18", durationSeconds: 95 }
  ];
  const rows = buildUncollectedVideoRows(videos, [{ videoId: "BVexisting" }]);
  assert.deepEqual(rows, [["", "BVnew", "", "新投稿", "2026-12-18", 95, "FALSE"]]);
});

test("zero-duration uncollected rows are repaired without touching collection rows", () => {
  const videos = [
    { id: "BVblank", durationSeconds: 215 },
    { id: "BVcollection", durationSeconds: 99 }
  ];
  const repairs = buildUncollectedDurationRepairs(videos, [
    { __row: 4, collectionId: "", videoId: "BVblank", durationSeconds: "0" },
    { __row: 5, collectionId: "clips", videoId: "BVcollection", durationSeconds: "0" }
  ]);
  assert.deepEqual(repairs, [{ row: 4, durationSeconds: 215 }]);
});

test("Sheets client requests write scope and appends rows to the existing sheet", async () => {
  const { privateKey } = generateKeyPairSync("rsa", {
    modulusLength: 2048,
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
    publicKeyEncoding: { type: "spki", format: "pem" }
  });
  const calls = [];
  const fetchImpl = async (url, options = {}) => {
    calls.push({ url: String(url), options });
    if (String(url).includes("oauth2.googleapis.com/token")) {
      const assertion = new URLSearchParams(options.body).get("assertion");
      const claims = JSON.parse(Buffer.from(assertion.split(".")[1], "base64url").toString());
      assert.equal(claims.scope, "https://www.googleapis.com/auth/spreadsheets");
      return Response.json({ access_token: "test-token" });
    }
    return Response.json({ updates: { updatedRows: 1 } });
  };
  const client = createSheetsClient({ client_email: "test@example.com", private_key: privateKey }, fetchImpl);
  const result = await client.append("sheet-id", "'视频'!A:G", [["", "BVnew", "", "新投稿", "2026-12-18", 95, "FALSE"]]);
  assert.equal(result.updatedRows, 1);
  assert.equal(calls.length, 2);
  assert.match(calls[1].url, /values\/.*A%3AG:append\?valueInputOption=RAW&insertDataOption=INSERT_ROWS$/);
  assert.equal(calls[1].options.method, "POST");
});
