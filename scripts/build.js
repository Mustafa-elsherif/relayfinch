import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
mkdirSync("dist", { recursive: true });
cpSync("web", "dist", { recursive: true });
writeFileSync(
  "dist/version.json",
  JSON.stringify({
    version: JSON.parse(readFileSync("package.json")).version,
    commit: process.env.GITHUB_SHA || "local",
  }),
);
