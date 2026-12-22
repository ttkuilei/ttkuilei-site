import test from "node:test";
import assert from "node:assert/strict";
import { parseDurationSeconds } from "../scripts/lib/duration.mjs";

test("Bilibili duration strings and numeric seconds normalize to seconds", () => {
  assert.equal(parseDurationSeconds("0:51"), 51);
  assert.equal(parseDurationSeconds("3:35"), 215);
  assert.equal(parseDurationSeconds("1:02:03"), 3723);
  assert.equal(parseDurationSeconds(92), 92);
  assert.equal(parseDurationSeconds("bad"), 0);
});
