import { chromium } from "playwright";
import assert from "node:assert/strict";
import { server } from "../scripts/serve.js";
import { mkdirSync } from "node:fs";
const remote = process.env.APP_URL;
if (!remote) await new Promise((done) => server.listen(0, "127.0.0.1", done));
const url = remote || "http://127.0.0.1:" + server.address().port + "/";
const browser = await chromium.launch(
  process.platform === "win32"
    ? { channel: "msedge", chromiumSandbox: true }
    : {},
);
const errors = [];
try {
  for (const width of [360, 390, 768, 1024, 1440]) {
    const p = await browser.newPage({
      viewport: { width, height: width < 600 ? 844 : 980 },
      reducedMotion: width === 360 ? "reduce" : "no-preference",
      acceptDownloads: true,
    });
    p.setDefaultTimeout(8000);
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("console", (e) => {
      if (e.type() === "error") errors.push(e.text());
    });
    p.on("response", (r) => {
      if (r.status() >= 400) errors.push(r.url());
    });
    p.on("requestfailed", (r) => errors.push(r.url()));
    await p.addInitScript({ path: "node_modules/axe-core/axe.min.js" });
    await p.goto(url, { waitUntil: "networkidle" });
    async function layout() {
      assert.ok(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        "overflow " + width,
      );
    }
    async function shot() {
      if (process.env.CAPTURE && [390, 1440].includes(width)) {
        mkdirSync("assets", { recursive: true });
        await p.screenshot({
          path: "assets/" + width + ".png",
          fullPage: true,
        });
      }
    }
    async function access() {
      const violations = await p.evaluate(async () =>
        (
          await window.axe.run(document, {
            runOnly: {
              type: "tag",
              values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"],
            },
          })
        ).violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
      );
      assert.deepEqual(violations, []);
    }

    const decision = () => p.textContent("#decision");
    assert.equal(await decision(), "Support");
    await layout();
    await shot();
    await access();
    await p.getByText("Price quote", { exact: true }).click();
    assert.equal(await decision(), "Sales");
    await p.click("#clear");
    assert.ok(await p.isDisabled("#run"));
    await p.fill("#message", "Tell me a joke");
    await p.focus("#run");
    await p.keyboard.press("Enter");
    assert.equal(await decision(), "Review");
    await p.click("#batch summary");
    await p.click("#process");
    assert.match(await p.textContent("#notice"), /Enter/);
    await p.fill(
      "#list",
      "My router is broken\nCan I buy a fiber plan?\n<script>alert(1)</script>",
    );
    await p.click("#process");
    assert.equal(await p.locator("#rows li").count(), 3);
    const [file] = await Promise.all([
      p.waitForEvent("download"),
      p.click("#export"),
    ]);
    assert.equal(await file.failure(), null);
    await layout();
    await p.click('a[href="#evidence"]');
    await p.waitForSelector("table");
    await layout();
    await access();
    await p.locator("#metrics summary").first().click();
    assert.equal(await p.locator("#metrics li").count(), 35);
    await p.click('nav a[href="#route"]');
    await p.waitForSelector("#message");

    console.log(width, "passed");
    await p.close();
  }

  const fail = await browser.newPage();
  await fail.route("**/model.json", (r) => r.abort());
  await fail.goto(url);
  await fail.waitForSelector("#failure:not(:empty)");
  assert.ok(await fail.isDisabled("#run"));

  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  server.close();
}
