import test from "node:test";
import assert from "node:assert/strict";
import { booleanValue, rowsToObjects } from "../scripts/lib/table.mjs";
import { applyOverrideAndCache, sourceHash } from "../scripts/adapters/translate.mjs";

test("sheet rows become named objects and skipped blank rows retain real row numbers", () => {
  const rows = rowsToObjects([
    ["id", "published", "time"],
    ["run-1", "是", "1:23.000"],
    ["", "", ""],
    ["run-2", "false", "1:20.000"]
  ]);
  assert.deepEqual(rows.map((row) => [row.id, row.__row]), [["run-1", 2], ["run-2", 4]]);
  assert.equal(booleanValue(rows[0].published), true);
  assert.equal(booleanValue(rows[1].published, true), false);
  assert.throws(() => rowsToObjects([["id", "id"], ["a", "b"]]), /重复表头/);
  assert.throws(() => rowsToObjects([["id", ""], ["a", "b"]]), /非空/);
});

test("translation cache is keyed by source text and manual overrides always win", () => {
  const source = "新路线测试";
  const key = sourceHash(source);
  const item = { id: "v1", title: { zh: source }, description: { zh: "" } };
  const cached = applyOverrideAndCache(item, {}, { [key]: { translation: "Cached title" } });
  assert.equal(cached.title.en, "Cached title");
  const overridden = applyOverrideAndCache(item, { "video:v1": { title: "Owner title" } }, { [key]: { translation: "Cached title" } });
  assert.equal(overridden.title.en, "Owner title");
  assert.notEqual(sourceHash(`${source}!`), key);
});
