# Relayfinch 0.1.0 · Intent routing preview

Route English support and sales requests, inspect ranked scores and manual review, and export batches as JSON. The original Agent KIO research is preserved in study/. The browser runs the exported eight-unit neural model locally.

The model classified 19 of 20 historical synthetic messages correctly before review. The review policy accepted 17, including one confident error. This experimental version has no real traffic validation. Do not use it for automated dispatch.

Download the site ZIP, check its SHA-256 digest, extract and serve the folder with a static HTTP server such as `python -m http.server 4173 --bind 127.0.0.1`. Open http://127.0.0.1:4173/ in a current browser. Training is optional. See the README for Node setup and GPU reproduction.
