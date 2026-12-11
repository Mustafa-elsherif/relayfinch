import { readFileSync } from "node:fs";
import { words, vector } from "../web/router.js";
const rows = JSON.parse(readFileSync(0, "utf8"));
const docs = rows
  .filter((r) => r.split === "train")
  .map((r) => new Set(words(r.message)));
const terms = [...new Set(docs.flatMap((d) => [...d]))]
  .sort()
  .map((w) => [
    w,
    1 + Math.log((1 + docs.length) / (1 + docs.filter((d) => d.has(w)).length)),
  ]);
const data = rows.map((r) => vector(r.message, { terms, domain: true }).values);
console.log(JSON.stringify({ terms, data }));
