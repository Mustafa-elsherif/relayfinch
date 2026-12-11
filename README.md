<img src="docs/visuals/logo.svg" width="290" alt="Relayfinch">

# Relayfinch

[Open the routing playground](https://mustafa-elsherif.github.io/relayfinch/) · [Research preview v0.1.0](https://github.com/Mustafa-elsherif/relayfinch/releases/tag/v0.1.0)

**Trace a message from intent to queue.** A local routing lab for people designing support and sales handoffs. Try a message, compare both model scores, then inspect what the router would withhold for manual review.

![Relayfinch routing a mixed request](assets/1440.png)

[Mobile view](assets/390.png) · [Model and evaluation data](web/evaluation.json) · [Agent KIO study](study/REPORT.md)

## Using the playground

- Route one English service request or paste up to 50 lines in Batch routing. Each request is limited to 500 characters. JSON export includes the messages, so treat downloads as sensitive.
- Support (0) takes existing problems, including mixed requests with unresolved problems. Sales (1) takes new business. Review (null) withholds a flag. Matched cues describe feature matches, not causal explanations.
- Compare the decisions with the expected labels under Evaluation. The two destinations preserve Agent KIO's routing contract. No agent runs and no request is sent. Use fictional messages. The app uses no storage, tracking, remote inference or API key.

## Two scores, three decisions

<img src="docs/visuals/workflow.svg" width="480" alt="Local feature extraction and a neural classifier produce two scores. The decision rule can withhold either route.">

The classifier always produces a sales score *p*. Support receives *1 − p*. Review is a policy decision outside the network, so it has no learned probability of its own.

Try a one-word message such as `upgrade`. Even a strong score cannot override the two-word minimum. Longer messages need a direct service cue or a combination of product or account context with an account, issue or purchase signal. The rules strip some negated complaints before checking cues. The word vector still uses the full message, which makes negation a useful stress test.

## Results and failure analysis

These are synthetic examples. The original study and test messages were visible during development. This is a historical comparison with group separation, with no independent real-world validation. Each row below uses forced decisions on the same 20 historical messages. Model size includes vocabulary and parameters. Timing is mean inference over 5,000 calls in Node 26.13.1 on Windows, excluding I/O and model loading.

| Model | Validation macro F1 | Accuracy | Test macro F1 | Bytes | µs/message |
|---|---:|---:|---:|---:|---:|
| Majority (tie to support) | 0.333 | 50% | 0.333 | — | — |
| TF-IDF logistic | 0.748 | 55% | 0.549 | 7,918 | 11.84 |
| Signals logistic | 1.000 | 85% | 0.850 | 228 | 3.83 |
| Hybrid logistic | 1.000 | 85% | 0.850 | 8,089 | 12.25 |
| Hybrid MLP | 1.000 | 95% | 0.950 | 33,048 | 20.70 |

The compact neural model won on validation log loss among tied models. The signals-only model is a faster alternative. All four fit static hosting. The earlier study reported 60% accuracy for a polynomial SVM and 95% for zero-shot BART on the same split, with different training budgets. The original BART dependency (~1.6 GB) would make a browser demo expensive to load.

**Hybrid MLP** has weighted F1 0.950 and Brier score 0.0802. The scores are uncalibrated. The sample is too small for reliable probability calibration.

| Actual | Predicted support | Predicted sales | Precision | Recall |
|---|---:|---:|---:|---:|
| Support | 10 | 0 | 0.909 | 1.000 |
| Sales | 1 | 9 | 1.000 | 0.900 |

The review policy routed 17/20 at 0.55 with 1/17 wrong. At 0.95 it routed 14/20 with 1/14 wrong. Raising the threshold did not fix the confident mistake on #43, a negated complaint followed by purchase interest. The [separate synthetic probes](data/probes.json) include six supported cases (five correct routes, one typo sent to review) and nine ambiguous or unsupported cases (all withheld). Keyword overlap can still allow unrelated requests through. Never use the scores alone to dispatch live tickets.

## From the course study to a browser model

<img src="docs/visuals/architecture.svg" width="480" alt="Offline Node and CUDA training produce a JSON classifier. GitHub Pages serves files and JavaScript runs every prediction locally.">

### Reproduce the experiment

[Original data](study/data/) contains 30 author-written paraphrase pairs, equally divided between classes, with no exact case-normalized duplicates. The messages describe hypothetical services and contain no identified customers. Treating each pair as one group prevents its variants crossing splits. Similar themes can recur. Training checks IDs, class counts, normalized uniqueness and group separation. Six original training groups (S04, S11, S14, L03, L09, L14) are reserved for validation, leaving 28 fit, 12 validation and 20 historical test rows. The additional probes are synthetic, eight for validation and fifteen for testing. No external training corpus is used.

Use Python 3.12 with a CUDA 12.8 compatible NVIDIA environment. With uv installed, from a fresh checkout on Windows run

```powershell
uv venv --python 3.12
uv pip install torch==2.11.0+cu128 --index-url https://download.pytorch.org/whl/cu128
.venv\Scripts\python train.py
```

Training requires CUDA and stops if unavailable. On the RTX 4060 Laptop GPU, full-batch float32 fits easily. Seed 42, Adam, binary cross-entropy, validation early stopping and a maximum of 200 epochs. Node builds the training-only vocabulary and computes the same features as the browser. The six indicators capture issues, existing service, commercial interest, product context and two combinations. The MLP adds eight tanh units. The selected network reached its best validation checkpoint at epoch 23. Candidates rank by validation macro F1 then log loss. The review cutoff maximizes accepted count minus four times incorrect accepts on validation including unsupported probes. Ties favor the lower cutoff. A domain check runs separately. See [training](train.py), [selection](scripts/evaluate.js) and [inference](web/router.js). Training regenerates the two web JSON files. Timing and floating-point results can vary.

The preserved [course report](study/REPORT.md), [slides](study/KIO_Routing_Presentation.pptx), [outline](study/PRESENTATION_OUTLINE.md), source and recorded results form a separate historical experiment under `study/`. Its commands assume that working directory and its own environment. Only load locally regenerated model files. Its optional third-party weights retain their original license.

## Run and verify

Use Node.js 22.13+ or 24 LTS with npm. The application has no runtime packages.

```sh
npm ci --ignore-scripts
npm run check
npm test
npm run build
npm run serve
```

Visit http://127.0.0.1:4173/ in a current browser. To test the production build, run `npm run browser` in another terminal. Windows uses installed Edge. On Linux or macOS install Chromium first with `npx playwright install --with-deps chromium`. Set `APP_URL` to exercise a hosted copy. The Playwright suite includes axe checks and widths of 360, 390, 768, 1024 and 1440 pixels.

Actions checks each push and pull request. A successful check on main publishes only `dist/` to GitHub Pages. Select GitHub Actions as the Pages source for a fork. All asset paths are relative. A static host can serve the same directory over HTTP. The host receives ordinary asset requests and can log connection metadata.

## License and maintenance

[MIT](LICENSE) · Maintained by [Mustafa ElSherif](https://github.com/Mustafa-elsherif).
