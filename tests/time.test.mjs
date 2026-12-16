import test from "node:test";
import assert from "node:assert/strict";
import { formatCount, formatDelta, formatDuration, formatTime, parseTime } from "../src/lib/time.mjs";

test("parseTime accepts sheet-friendly duration strings", () => {
  assert.equal(parseTime("03:42:18.250"), 13_338_250);
  assert.equal(parseTime("42:18.25"), 2_538_250);
  assert.equal(parseTime("42:18.250"), 2_538_250);
  assert.equal(parseTime("90:00.5"), 5_400_500);
  assert.equal(parseTime(972_630), 972_630);
});

test("parseTime rejects malformed, negative and zero times", () => {
  for (const value of ["", "-1:00", "1:60.000", "1:2:60", "1:02:03:04", "abc", "0:00.000", 0, -4, 1.5]) {
    assert.equal(parseTime(value), null, String(value));
  }
});

test("formatting preserves precision and handles hour boundaries", () => {
  assert.equal(formatTime(972_630), "16:12.630");
  assert.equal(formatTime(10_067_600), "2:47:47.600");
  assert.equal(formatTime(10_067_600, { milliseconds: false }), "2:47:47");
  assert.equal(formatTime(null), "—");
  assert.equal(formatDelta(-1_030), "−1.03s");
  assert.equal(formatDelta(65_500), "+1:05.5");
  assert.equal(formatDuration(326), "5:26");
  assert.equal(formatDuration(40033), "11:07:13");
  assert.equal(formatCount(18_420, "zh"), "1.84 万");
  assert.equal(formatCount(18_420, "en"), "18.4K");
  assert.equal(formatCount(71_200, "en"), "71.2K");
  assert.equal(formatCount(1_250_000, "en"), "1.25M");
});
