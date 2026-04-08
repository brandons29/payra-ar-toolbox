/**
 * Payra Visitor Intelligence Webhook
 *
 * POST /api/visitors  — Clay sends enriched visitor records here
 * GET  /api/visitors  — Dashboard reads current visitor list
 *
 * Storage: GitHub repo file (public/visitors.json) via GitHub Contents API
 * Env vars required:
 *   WEBHOOK_SECRET   — secret header Clay sends
 *   GITHUB_TOKEN     — personal access token with repo write scope
 *   GITHUB_REPO      — e.g. "brandons29/payra-marketing-dashboard"
 */

const WEBHOOK_SECRET = process.env.WEBHOOK_SECRET;
const GITHUB_TOKEN   = process.env.GH_PAT;
const GITHUB_REPO    = process.env.GITHUB_REPO || "brandons29/payra-ar-toolbox";
const GITHUB_BRANCH  = process.env.GITHUB_BRANCH || "payra-v";
const FILE_PATH      = "public/visitors.json";
const GITHUB_API     = `https://api.github.com/repos/${GITHUB_REPO}/contents/${FILE_PATH}`;

const HOT_THRESHOLD  = 65;
const WARM_THRESHOLD = 35;

// ── GitHub file read/write ──────────────────────────────────────────────────
async function ghGet() {
  const r = await fetch(GITHUB_API, {
    headers: {
      Authorization: `token ${GITHUB_TOKEN}`,
      Accept: "application/vnd.github.v3+json",
    },
  });
  if (!r.ok) return { data: [], sha: null };
  const j = await r.json();
  const content = JSON.parse(Buffer.from(j.content, "base64").toString("utf8"));
  return { data: content.data || [], sha: j.sha };
}

async function ghPut(data, sha) {
  const content = Buffer.from(JSON.stringify({ data, updatedAt: new Date().toISOString() })).toString("base64");
  await fetch(GITHUB_API, {
    method: "PUT",
    headers: {
      Authorization: `token ${GITHUB_TOKEN}`,
      Accept: "application/vnd.github.v3+json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      message: `chore: update visitor intelligence ${new Date().toISOString()}`,
      content,
      sha: sha || undefined,
      branch: GITHUB_BRANCH,
    }),
  });
}

// ── Scoring ─────────────────────────────────────────────────────────────────
const INDUSTRY_SCORES = {
  "building material": 20, "concrete": 20, "ready-mix": 20,
  "hvac": 20, "plumbing": 20, "electrical": 20, "lumber": 20,
  "hardware": 20, "wholesale": 18, "distribution": 18, "distributor": 18,
  "construction": 15, "contractor": 15, "mechanical": 12, "roofing": 12,
};

const HOT_TITLES = [
  "cfo", "chief financial", "controller", "vp finance", "vice president finance",
  "finance director", "director of finance", "owner", "president", "coo",
  "accounting manager", "ar manager", "accounts receivable",
];

function score(v) {
  let s = 0;
  const b = {};

  // Firmographic
  const industry = (v.company?.industry || "").toLowerCase();
  const iScore = Object.entries(INDUSTRY_SCORES).find(([k]) => industry.includes(k))?.[1] || 0;
  if (iScore) { s += iScore; b.industry = iScore; }

  const emp = v.company?.employeeCount || 0;
  if (emp >= 20 && emp <= 500) { s += 15; b.companySize = 15; }
  else if (emp > 500 && emp <= 1000) { s += 8; b.companySize = 8; }

  const rev = v.company?.annualRevenue || 0;
  if (rev >= 5e6 && rev <= 500e6) { s += 10; b.revenue = 10; }
  else if (rev > 0) { s += 5; b.revenue = 5; }

  const erps = ["sage", "viewpoint", "vista", "spectrum", "acumatica", "epicor", "prophet 21", "netsuite", "sap"];
  const tech = (v.company?.techStack || []).join(" ").toLowerCase();
  if (erps.some(e => tech.includes(e))) { s += 5; b.erpUser = 5; }

  const title = (v.jobTitle || "").toLowerCase();
  if (HOT_TITLES.some(t => title.includes(t))) { s += 5; b.titleFit = 5; }

  // Behavioral
  const pages = (v.visit?.pages || []).map(p => p.toLowerCase());
  const subs  = (v.visit?.subdomains || []).map(x => x.toLowerCase());

  if (pages.some(p => p.includes("pricing")) || subs.some(x => x.includes("pricing"))) { s += 20; b.pricingPage = 20; }
  if (subs.some(x => x.includes("book")) || pages.some(p => ["demo","book","contact"].some(w => p.includes(w)))) { s += 25; b.demoPage = 25; }
  if (subs.some(x => x.includes("calc"))) { s += 20; b.calculatorUsed = 20; }
  const depth = pages.length + subs.length;
  if (depth >= 3) { s += 10; b.pagesVisited = 10; }
  else if (depth >= 2) { s += 5; b.pagesVisited = 5; }
  if ((v.visit?.sessionCount || 1) > 1) { s += 10; b.returnVisit = 10; }
  if (v.visit?.formStarted) { s += 25; b.formStart = 25; }

  const finalScore = Math.min(s, 100);
  const tier = finalScore >= HOT_THRESHOLD ? "hot" : finalScore >= WARM_THRESHOLD ? "warm" : null;
  return { score: finalScore, breakdown: b, tier };
}

function normalize(raw) {
  const { score: sc, breakdown, tier } = score(raw);
  return {
    id: raw.id || `v_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    firstName:  raw.firstName  || raw.first_name  || "",
    lastName:   raw.lastName   || raw.last_name   || "",
    email:      raw.email      || "",
    jobTitle:   raw.jobTitle   || raw.job_title   || raw.title || "",
    seniority:  raw.seniority  || "",
    linkedIn:   raw.linkedIn   || raw.linkedin_url || "",
    company: {
      name:          raw.company?.name          || raw.companyName    || raw.company_name    || "",
      domain:        raw.company?.domain        || raw.domain         || "",
      industry:      raw.company?.industry      || raw.industry       || "",
      employeeCount: +(raw.company?.employeeCount || raw.employeeCount || raw.employee_count || 0),
      annualRevenue: +(raw.company?.annualRevenue || raw.annualRevenue || raw.annual_revenue  || 0),
      revenue:       raw.company?.revenue       || raw.revenue        || "",
      location:      raw.company?.location      || raw.location       || "",
      techStack:     raw.company?.techStack     || raw.techStack      || raw.tech_stack      || [],
    },
    visit: {
      pages:        raw.visit?.pages        || raw.pages        || [],
      subdomains:   raw.visit?.subdomains   || raw.subdomains   || [],
      lastSeen:     raw.visit?.lastSeen     || raw.lastSeen     || raw.last_seen || new Date().toISOString(),
      sessionCount: +(raw.visit?.sessionCount || raw.sessionCount || raw.session_count || 1),
      source:       raw.visit?.source       || raw.source       || raw.utm_source || "Unknown",
      formStarted:  !!(raw.visit?.formStarted || raw.formStarted || raw.form_started),
    },
    score:          sc,
    tier,
    scoreBreakdown: breakdown,
  };
}

// ── Handler ─────────────────────────────────────────────────────────────────
export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, x-webhook-secret");
  if (req.method === "OPTIONS") return res.status(200).end();

  // GET — dashboard reads live visitor list
  if (req.method === "GET") {
    try {
      const { data } = await ghGet();
      return res.status(200).json({
        data,
        fetchedAt: new Date().toISOString(),
        scoring: { hot_threshold: HOT_THRESHOLD, warm_threshold: WARM_THRESHOLD, source: "clay_pixel_enrichment" },
      });
    } catch (e) {
      return res.status(500).json({ error: "Failed to read visitor data" });
    }
  }

  // POST — Clay sends enriched visitor
  if (req.method === "POST") {
    if (req.headers["x-webhook-secret"] !== WEBHOOK_SECRET) {
      return res.status(401).json({ error: "Unauthorized — invalid webhook secret" });
    }

    const body = req.body;
    if (!body || typeof body !== "object") {
      return res.status(400).json({ error: "Invalid JSON body" });
    }

    const incoming = Array.isArray(body) ? body : [body];
    const { data: existing, sha } = await ghGet();

    let added = 0, updated = 0, skipped = 0;
    const list = [...existing];

    for (const raw of incoming) {
      const v = normalize(raw);
      if (!v.tier) { skipped++; continue; }
      const idx = list.findIndex(x => x.email && x.email === v.email);
      if (idx >= 0) { list[idx] = v; updated++; }
      else { list.unshift(v); added++; }
    }

    const final = list.sort((a, b) => b.score - a.score).slice(0, 100);
    await ghPut(final, sha);

    return res.status(200).json({
      success: true,
      received: incoming.length,
      added, updated, skipped,
      totalQualified: final.length,
      hot:  final.filter(v => v.tier === "hot").length,
      warm: final.filter(v => v.tier === "warm").length,
    });
  }

  return res.status(405).json({ error: "Method not allowed" });
}
