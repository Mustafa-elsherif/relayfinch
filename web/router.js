const issue =
  /\b(problem\w*|issue\w*|error\w*|broken|damag\w*|crack\w*|fault\w*|fix\w*|repair\w*|complain\w*|cancel\w*|refund\w*|overcharg\w*|wrong|stopp?ed|stops|down|disconnect\w*|drop\w*|fail\w*|crash\w*|late|delay\w*|missing|stuck|promised|outage|lost|reset|locked|twice|support|can't|won't|cannot|doesn't work|not working|didn't|hasn't|still|not applied|never|did not)\b/;
const existing =
  /\b(bills?|billing|invoices?|charged?|login|log in|password|my (order|account|payments?|service|router))\b/;
const commerce =
  /\b(buy\w*|purchas\w*|order|sales|pricing|prices?|costs?|how much|quotes?|subscribe|sign up|upgrade\w*|add|discounts?|deals?|offer\w*|recommend\w*|interested|renew\w*|cheaper|extra|additional|faster|new|another|switch|suggest|sell)\b/;
const product =
  /\b(plans?|packages?|bundles?|tiers?|licen[cs]es?|enterprise|premium|subscription\w*|business|accounts?|service|support|contracts?|fiber|internet|wi fi|wifi|connections?|router|modem|app|lines?|phone|mobile|data|speed|payment\w*|channels?|add on|broadband|customers?|team|seats?|employee\w*|tv)\b/;
export function words(text) {
  return (
    text
      .toLowerCase()
      .replaceAll("’", "'")
      .match(/[a-z0-9']+/g) || []
  );
}
export function signals(message) {
  const raw = words(message).join(" ");
  const t = raw.replace(
    /\b(no (problems?|complaints?|issues?)|nothing (is )?wrong|(?:don't need|not a) (technical help|support)|(?:issue|problem) (?:was )?(?:fixed|resolved)|solving my problem)\b/g,
    " ",
  );
  const hits = [issue, existing, commerce, product].map(
    (re) => t.match(re)?.[0] || "",
  );
  const [problem, account, sale, domain] = hits;
  const direct =
    /\b(refund|overcharged|bill|invoice|login|password|quote|pricing|subscribe|upgrade|cancel|support|charged|outage|subscription)\b/.test(
      t,
    );
  return {
    hits,
    eligible:
      words(raw).length >= 2 &&
      (direct || (!!(domain || account) && !!(account || problem || sale))),
    x: [
      problem,
      account,
      sale,
      domain,
      problem || account,
      sale && !(problem || account),
    ]
      .map(Boolean)
      .map(Number),
  };
}
export function vector(text, model) {
  const { hits, x, eligible } = signals(text);
  const counts = new Map();
  for (const w of words(text)) counts.set(w, (counts.get(w) || 0) + 1);
  const bag = model.terms.map(([w, idf]) => (counts.get(w) || 0) * idf);
  const norm = Math.sqrt(bag.reduce((sum, v) => sum + v * v, 0)) || 1;
  return {
    hits,
    eligible,
    values: [...(model.domain ? x : []), ...bag.map((v) => v / norm)],
  };
}
export function classify(text, model) {
  if (typeof text !== "string" || !text.trim() || text.length > 500)
    throw new RangeError("Use 1–500 characters per request.");
  const { hits, eligible, values } = vector(text, model);
  let output = values;
  for (const { weight, bias } of model.layers) {
    const next = weight.map((row, i) =>
      row.reduce((a, w, j) => a + w * output[j], bias[i]),
    );
    output = next.length === 1 ? next : next.map(Math.tanh);
  }
  const sales = 1 / (1 + Math.exp(-output[0]));
  const best = Number(sales > 0.5);
  const score = Math.max(sales, 1 - sales);
  const reason = !eligible
    ? "Limited domain evidence"
    : score < model.threshold
      ? "Scores too close"
      : null;
  return {
    sales,
    score,
    best,
    flag: reason ? null : best,
    reason,
    hits: hits.filter(Boolean),
  };
}
