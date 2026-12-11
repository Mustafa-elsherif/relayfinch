import { readFileSync, writeFileSync } from "node:fs";
import { classify } from "../web/router.js";
const { rows, models } = JSON.parse(readFileSync(0));
const probes = JSON.parse(readFileSync("data/probes.json"));
const validation = rows.filter((r) => r.split === "validation");
const test = rows.filter((r) => r.split === "test");
const mean = (xs) => xs.reduce((s, x) => s + x, 0) / xs.length;
const predict = (model, r) => ({ ...r, ...classify(r.message, model) });
function metrics(data) {
  const matrix = [
    [0, 0],
    [0, 0],
  ];
  for (const r of data) matrix[r.label][r.best]++;
  const classes = matrix.map(([a, b], i) => {
    const tp = matrix[i][i],
      fp = matrix[1 - i][i],
      fn = matrix[i][1 - i];
    return {
      precision: tp / (tp + fp || 1),
      recall: tp / (a + b),
      f1: (2 * tp) / (2 * tp + fp + fn),
      n: a + b,
    };
  });
  return {
    accuracy: mean(data.map((r) => Number(r.label === r.best))),
    matrix,
    classes,
    macro: mean(classes.map((c) => c.f1)),
    weighted: classes.reduce((sum, c) => sum + c.n * c.f1, 0) / data.length,
    brier: mean(data.map((r) => (r.sales - r.label) ** 2)),
    loss: mean(data.map((r) => -Math.log(r.label ? r.sales : 1 - r.sales))),
  };
}
function selective(data, threshold) {
  const accepted = data.filter(
    (r) =>
      r.hits.length &&
      r.reason !== "Limited domain evidence" &&
      r.score >= threshold,
  );
  const errors = accepted.filter((r) => r.label !== r.best).length;
  return {
    threshold,
    coverage: accepted.length / data.length,
    errors,
    risk: accepted.length ? errors / accepted.length : null,
  };
}
const candidates = models
  .map((model) => ({
    model,
    valid: metrics(validation.map((r) => predict(model, r))),
  }))
  .sort((a, b) => b.valid.macro - a.valid.macro || a.valid.loss - b.valid.loss);
const chosen = candidates[0].model;
const thresholds = [0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85, 0.9, 0.95];
const tune = validation
  .concat(probes.validation.map((message) => ({ message, label: null })))
  .map((r) => predict(chosen, r));
const utility = (t) => {
  const m = selective(tune, t);
  return m.coverage * tune.length - 4 * m.errors;
};
chosen.threshold = thresholds.reduce((a, b) =>
  utility(b) > utility(a) ? b : a,
);
console.log("Locked", chosen.name, chosen.threshold);
const save = (file, value) =>
  writeFileSync("web/" + file + ".json", JSON.stringify(value) + "\n");
save("model", chosen);
const results = test.map((r) => predict(chosen, r));
const stress = probes.test.map(([category, label, message]) =>
  predict(chosen, { category, label, message }),
);
const comparisons = candidates.map(({ model, valid }) => {
  const scores = metrics(test.map((r) => predict(model, r)));
  const start = performance.now();
  for (let i = 0; i < 5000; i++) classify(test[i % test.length].message, model);
  return {
    name: model.name,
    epoch: model.epoch,
    valid,
    scores,
    micros: (performance.now() - start) / 5,
    bytes: Buffer.byteLength(JSON.stringify(model) + "\n"),
  };
});
const baseline = metrics(test.map((r) => ({ ...r, best: 0, sales: 0.5 })));
const report = {
  comparisons,
  baseline,
  results,
  stress,
  curve: thresholds.map((t) => selective(results, t)),
};
save("evaluation", report);
console.log(
  JSON.stringify({
    comparisons,
    curve: report.curve,
    stress: stress.map((r) => [r.label, r.flag]),
  }),
);
