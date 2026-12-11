import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
const mime = {
  css: "text/css",
  js: "text/javascript",
  html: "text/html",
  json: "application/json",
  svg: "image/svg+xml",
  png: "image/png",
};
export const server = createServer(async (req, res) => {
  const path = req.url.split("?")[0].replace(/^\/$/, "/index.html");
  if (/^\/[\w-]+\.(css|js|html|json|svg|png)$/.test(path)) {
    try {
      const body = await readFile("dist" + path);
      res.writeHead(200, {
        "Content-Type": mime[path.split(".")[1]] + "; charset=utf-8",
      });
      res.end(body);
      return;
    } catch {}
  }
  res.writeHead(404);
  res.end();
});
if (process.argv[1]?.endsWith("serve.js"))
  server.listen(4173, "127.0.0.1", () => console.log("http://127.0.0.1:4173/"));
