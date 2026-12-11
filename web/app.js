import { classify } from "./router.js";
const el = (id) => document.getElementById(id);
const input = el("message");
const names = ["Support", "Sales"];
const pct = (n) => (100 * n).toFixed(1) + "%";
const samples = [
  "I was charged twice for my plan. Can you help?",
  "Can you send a quote for ten fiber lines?",
  input.value,
  "What is the weather in Cairo?",
];
let model,
  batch = [];
function change() {
  el("count").textContent = input.value.length + " / 500";
  el("run").disabled = !model || !input.value.trim();
  el("decision").textContent = "Awaiting input";
  el("scores").hidden = true;
  el("timer").textContent = "";
  el("why").textContent = "Route a message to inspect the result.";
  document
    .querySelectorAll(".lines path")
    .forEach((p) => p.classList.remove("on"));
}
function run() {
  change();
  if (el("run").disabled) return;
  const start = performance.now();
  const p = classify(input.value, model);
  const time = performance.now() - start;
  el("timer").textContent = time < 0.1 ? "< 0.1 ms" : time.toFixed(1) + " ms";
  el("decision").textContent = names[p.flag] || "Review";
  el("l" + (p.flag ?? 2)).classList.add("on");
  el("why").textContent = p.reason
    ? p.reason + " · No flag assigned. Check this request manually."
    : "KIO flag " +
      p.flag +
      " · Matched cues include " +
      p.hits.join(", ") +
      ".";
  el("scores").hidden = false;
  el("top").textContent = names[p.best] + " " + pct(p.score);
  el("other").textContent = names[1 - p.best] + " " + pct(1 - p.score);
  document.querySelector("meter").value = p.score;
}
input.oninput = change;
function inspect() {
  run();
  if (matchMedia("(max-width:850px)").matches)
    el("decision").scrollIntoView({ block: "center" });
}
el("run").onclick = inspect;
el("clear").onclick = () => {
  input.value = "";
  change();
  input.focus();
};
document.querySelectorAll("#samples button").forEach(
  (b, i) =>
    (b.onclick = () => {
      input.value = samples[i];
      inspect();
    }),
);
el("list").oninput = () => {
  batch = [];
  el("rows").replaceChildren();
  el("export").disabled = true;
  el("notice").textContent = "";
};
el("process").onclick = () => {
  const lines = el("list")
    .value.split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (!lines.length || lines.length > 50 || lines.some((s) => s.length > 500)) {
    el("notice").textContent =
      "Enter 1–50 messages of up to 500 characters each.";
    return;
  }
  batch = lines.map((message) => ({ message, ...classify(message, model) }));
  el("rows").replaceChildren(
    ...batch.map((r) => {
      const li = document.createElement("li");
      li.textContent = (names[r.flag] || "Review") + " · " + r.message;
      return li;
    }),
  );
  el("notice").textContent = batch.length + " processed locally";
  el("export").disabled = false;
};
el("export").onclick = () => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(batch, null, 2)], { type: "application/json" }),
  );
  a.download = "relayfinch.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
function show() {
  const evidence = location.hash === "#evidence";
  el("evidence").hidden = !evidence;
  el("route").hidden = evidence;
  document.querySelectorAll("nav a").forEach((a) => {
    if (a.hash === (evidence ? "#evidence" : "#route"))
      a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
  scrollTo(0, 0);
}
window.onhashchange = show;
show();
function evidence(report) {
  const root = el("metrics");
  function add(tag, s, parent = root) {
    const n = document.createElement(tag);
    n.textContent = s;
    parent.append(n);
    return n;
  }
  add("h2", "Forced predictions · before review");
  const table = add("table", "");
  function row(values, tag = "td") {
    const tr = add("tr", "", table);
    for (const v of values) add(tag, v, tr);
  }
  row(["Model", "Accuracy", "Macro F1", "Size"], "th");
  for (const { name, scores, bytes } of report.comparisons)
    row([
      name,
      pct(scores.accuracy),
      scores.macro.toFixed(3),
      (bytes / 1000).toFixed(1) + " kB",
    ]);
  row([
    "Majority",
    pct(report.baseline.accuracy),
    report.baseline.macro.toFixed(3),
    "—",
  ]);
  add("h2", "What reaches the queues?");
  const m = report.curve.find((c) => c.threshold === model.threshold);
  add(
    "p",
    model.name +
      " routes " +
      pct(m.coverage) +
      " of historical messages. Error among routed messages is " +
      pct(m.risk) +
      ". The validation split determined the model and review threshold. These results cannot predict performance on live traffic.",
  );
  for (const [title, data] of [
    ["Historical decisions", report.results],
    ["Synthetic stress cases", report.stress],
  ]) {
    const d = add("details", "");
    add("summary", title, d);
    const list = add("ol", "", d);
    for (const r of data)
      add(
        "li",
        r.message +
          " → " +
          (names[r.flag] || "Review") +
          " (expected " +
          (names[r.label] || "Review") +
          ")",
        list,
      );
  }
}
async function load(file) {
  const res = await fetch(file);
  if (!res.ok) throw Error();
  return res.json();
}
change();
try {
  model = await load("model.json");
  run();
  el("process").disabled = false;
  el("state").textContent = "Local inference";
  evidence(await load("evaluation.json"));
} catch {
  el("state").textContent = "Load error";
  el("failure").textContent =
    "Unable to load all assets. Check your connection and reload.";
}
