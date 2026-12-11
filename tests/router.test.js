import { test } from "node:test";
import assert from "node:assert/strict";
import { classify } from "../web/router.js";
import model from "../web/model.json" with { type: "json" };
import report from "../web/evaluation.json" with { type: "json" };
test("routing contract and safe review", () => {
  for (const [text, flag] of [
    ["I was charged twice for my plan", 0],
    ["Can you send a quote for ten fiber lines?", 1],
    ["My connection is down but I want an upgrade", 0],
    ["Print a joke", null],
    ["<script>alert(1)</script>", null],
    ["constructor __proto__", null],
  ]) {
    assert.equal(classify(text, model).flag, flag, text);
  }
  for (const s of [null, {}, "", "   ", "a".repeat(501)])
    assert.throws(() => classify(s, model), RangeError);
});
test("export reproduces all historical and challenge decisions", () => {
  const matrix = [
    [0, 0],
    [0, 0],
  ];
  for (const r of [...report.results, ...report.stress]) {
    const p = classify(r.message, model);
    assert.equal(p.flag, r.flag);
    assert.ok(Math.abs(p.sales - r.sales) < 1e-10);
    if (r.id) matrix[r.label][p.best]++;
  }
  assert.deepEqual(matrix, report.comparisons[0].scores.matrix);
  const accepted = report.results.filter((r) => r.flag !== null);
  const point = report.curve.find((r) => r.threshold === model.threshold);
  assert.equal(accepted.length / 20, point.coverage);
  assert.equal(accepted.filter((r) => r.flag !== r.label).length, point.errors);
});
