import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { parseFearGreed } from "./fear-greed.ts";

describe("parseFearGreed", () => {
  it("parses the current and yesterday readings", () => {
    const reading = parseFearGreed({
      data: [
        { value: "15", value_classification: "Extreme Fear", timestamp: "1798156800" },
        { value: "13", value_classification: "Extreme Fear", timestamp: "1798070400" },
      ],
    });
    assert.ok(reading);
    assert.equal(reading.value, 15);
    assert.equal(reading.label, "Extreme Fear");
    assert.equal(reading.yesterday, 13);
    assert.equal(reading.updatedAt, new Date(1798156800 * 1000).toISOString());
  });

  it("tolerates a single entry with no yesterday history", () => {
    const reading = parseFearGreed({
      data: [{ value: 62, value_classification: "Greed", timestamp: 1798156800 }],
    });
    assert.ok(reading);
    assert.equal(reading.value, 62);
    assert.equal(reading.yesterday, null);
  });

  it("clamps out-of-range values into the 0-100 dial", () => {
    const high = parseFearGreed({ data: [{ value: "137", value_classification: "Extreme Greed" }] });
    const low = parseFearGreed({ data: [{ value: "-4", value_classification: "Extreme Fear" }] });
    assert.equal(high?.value, 100);
    assert.equal(low?.value, 0);
  });

  it("falls back to a Neutral label when the classification is missing", () => {
    const reading = parseFearGreed({ data: [{ value: "50", timestamp: "1798156800" }] });
    assert.equal(reading?.label, "Neutral");
  });

  it("returns null for malformed payloads", () => {
    for (const payload of [null, {}, [], { data: [] }, { data: [{}] }, { data: [{ value: "n/a" }] }]) {
      assert.equal(parseFearGreed(payload), null, `expected null for ${JSON.stringify(payload)}`);
    }
  });
});
