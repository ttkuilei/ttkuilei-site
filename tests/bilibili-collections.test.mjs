import test from "node:test";
import assert from "node:assert/strict";
import { collectionSeasonId } from "../scripts/lib/bilibili-collections.mjs";

test("BAC collection links keep their Bilibili season IDs after sheet sync", () => {
  assert.equal(collectionSeasonId({ id: "bac-solo" }), "8897216");
  assert.equal(collectionSeasonId({ id: "bac-coop" }), "8574596");
  assert.equal(collectionSeasonId({ id: "bac-solo", seasonId: "123" }), "123");
  assert.equal(collectionSeasonId({ id: "unknown" }), "");
});
