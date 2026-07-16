#!/usr/bin/env node
// @ts-check
/**
 * Release Quality Report generator.
 * Reads Playwright's JSON output and renders a self-contained, on-brand HTML
 * release-readiness report. Runs locally (`npm run report:release`) and in CI
 * on every pipeline trigger, producing a fresh document per run.
 */
const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");

const ROOT = path.join(__dirname, "..");
const RESULTS = path.join(ROOT, "test-results", "results.json");
const OUT = path.join(ROOT, "test-results", "release-report.html");

if (!fs.existsSync(RESULTS)) {
  console.error(`No results at ${RESULTS} — run \`npx playwright test\` first.`);
  process.exit(1);
}
const report = JSON.parse(fs.readFileSync(RESULTS, "utf8"));

// ---------- flatten the suite tree ----------
/** @type {{title:string,file:string,project:string,status:string,durationMs:number,error:string|null}[]} */
const tests = [];
function walk(suite, inheritedFile) {
  const file = suite.file || inheritedFile || "";
  for (const spec of suite.specs || []) {
    for (const t of spec.tests || []) {
      const results = t.results || [];
      const durationMs = results.reduce((a, r) => a + (r.duration || 0), 0);
      const last = results[results.length - 1] || {};
      const rawErr = (last.errors && last.errors[0] && last.errors[0].message) || null;
      tests.push({
        title: spec.title,
        file: (file.split(/[\\/]/).pop() || file),
        project: t.projectName || "—",
        status: t.status || (spec.ok ? "expected" : "unexpected"),
        durationMs,
        error: rawErr ? stripAnsi(rawErr).trim().split("\n").slice(0, 8).join("\n") : null,
      });
    }
  }
  for (const child of suite.suites || []) walk(child, file);
}
for (const s of report.suites || []) walk(s, s.file);

// ---------- headline stats (authoritative, from Playwright) ----------
const st = report.stats || {};
const passed = st.expected ?? tests.filter((t) => t.status === "expected").length;
const failed = st.unexpected ?? tests.filter((t) => t.status === "unexpected").length;
const flaky = st.flaky ?? tests.filter((t) => t.status === "flaky").length;
const skipped = st.skipped ?? tests.filter((t) => t.status === "skipped").length;
const durationMs = st.duration ?? tests.reduce((a, t) => a + t.durationMs, 0);
const total = passed + failed + flaky + skipped;
const executed = total - skipped;
const passRate = executed ? Math.round(((passed + flaky) / executed) * 100) : 0;
const flakeRate = executed ? (flaky / executed) * 100 : 0;
const go = failed === 0;
const verdict = go ? "GO" : "NO-GO";

// ---------- quality gates (dimension → predicate) ----------
const GATE_DEFS = [
  { label: "Functional", desc: "Calculator model, live demos, navigation", m: (t) => t.file === "verify.spec.js" && t.project === "logic-reduced-motion" },
  { label: "Accessibility (WCAG AA)", desc: "axe scan, keyboard, ARIA structure", m: (t) => t.file === "a11y.spec.js" },
  { label: "Cross-browser", desc: "Critical path on Firefox + WebKit", m: (t) => t.project === "smoke-firefox" || t.project === "smoke-webkit" },
  { label: "Runtime errors", desc: "No console or page errors on load", m: (t) => t.file === "quality.spec.js" && /console/i.test(t.title) },
  { label: "SEO metadata", desc: "Title, description, og:image, canonical", m: (t) => t.file === "quality.spec.js" && /SEO/i.test(t.title) },
  { label: "Performance budget", desc: "Request count + load time", m: (t) => t.file === "quality.spec.js" && /performance/i.test(t.title) },
  { label: "Animation", desc: "Scroll-driven timeline + pipeline", m: (t) => t.project === "motion" },
  { label: "Visual capture", desc: "Full-page screenshots for review", m: (t) => t.project === "visual" },
];
const gates = GATE_DEFS.map((g) => {
  const ts = tests.filter(g.m);
  const f = ts.filter((t) => t.status === "unexpected").length;
  const fl = ts.filter((t) => t.status === "flaky").length;
  const status = ts.length === 0 ? "empty" : f > 0 ? "fail" : fl > 0 ? "flaky" : "pass";
  return { label: g.label, desc: g.desc, total: ts.length, failed: f, flaky: fl, status };
}).filter((g) => g.total > 0);

// ---------- per-project breakdown ----------
const BROWSER_OF = { "logic-reduced-motion": "Chromium", motion: "Chromium", visual: "Chromium", "smoke-firefox": "Firefox", "smoke-webkit": "WebKit" };
/** @type {Record<string,{passed:number,failed:number,flaky:number,skipped:number,durationMs:number}>} */
const byProject = {};
for (const t of tests) {
  const p = (byProject[t.project] ||= { passed: 0, failed: 0, flaky: 0, skipped: 0, durationMs: 0 });
  if (t.status === "expected") p.passed++;
  else if (t.status === "unexpected") p.failed++;
  else if (t.status === "flaky") p.flaky++;
  else if (t.status === "skipped") p.skipped++;
  p.durationMs += t.durationMs;
}
const failures = tests.filter((t) => t.status === "unexpected");
const flakies = tests.filter((t) => t.status === "flaky");

// ---------- provenance ----------
const sha = process.env.GITHUB_SHA || git("git rev-parse HEAD", "local");
const shortSha = sha === "local" ? "local" : sha.slice(0, 7);
const branch = process.env.GITHUB_REF_NAME || git("git rev-parse --abbrev-ref HEAD", "—");
const repo = process.env.GITHUB_REPOSITORY || "cmaynard-source/automation-roi";
const server = process.env.GITHUB_SERVER_URL || "https://github.com";
const runNumber = process.env.GITHUB_RUN_NUMBER || null;
const runId = process.env.GITHUB_RUN_ID || null;
const runUrl = runId ? `${server}/${repo}/actions/runs/${runId}` : null;
const commitUrl = sha !== "local" ? `${server}/${repo}/commit/${sha}` : null;
const pwVersion = (report.config && report.config.version) || safeReq("@playwright/test/package.json");
const generatedAt = new Date().toISOString().replace("T", " ").replace(/\..+/, " UTC");

fs.writeFileSync(OUT, renderHtml());
console.log(`Release report → ${path.relative(ROOT, OUT)}  (${verdict}, ${passed + flaky}/${executed} green)`);

// ============================ helpers ============================
function stripAnsi(s) { return String(s).replace(/\x1b\[[0-9;]*m/g, ""); }
function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
function git(cmd, fallback) { try { return execSync(cmd, { cwd: ROOT, stdio: ["ignore", "pipe", "ignore"] }).toString().trim(); } catch { return fallback; } }
function safeReq(p) { try { return require(p).version; } catch { return "—"; } }
function fmt(ms) {
  if (ms < 1000) return `${Math.round(ms)}ms`;
  if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
  return `${Math.floor(ms / 60000)}m ${Math.round((ms % 60000) / 1000)}s`;
}

function renderHtml() {
  const circ = 326.7; // 2πr, r=52
  const dash = (passRate / 100) * circ;
  const tiles = [
    ["Checks", total, ""],
    ["Passed", passed, "ok"],
    ["Failed", failed, failed ? "bad" : ""],
    ["Flaky", flaky, flaky ? "warn" : ""],
    ["Skipped", skipped, ""],
    ["Pass rate", `${passRate}%`, go ? "ok" : "bad"],
    ["Duration", fmt(durationMs), ""],
  ];
  const anvil = `<svg class="mark" viewBox="0 0 72 72" fill="none" aria-hidden="true"><path d="M8 42 L20 36 L52 36 Q55 36 55 39 L55 42 Q55 44 52 44 L46 44 L45 48 L44 56 L51 64 Q52 65 51 66 L21 66 Q20 65 21 64 L28 56 L27 48 L26 44 L11 44 Q8 44 8 42 Z" fill="#22D3EE"/><circle cx="46" cy="35.5" r="2.4" fill="#FF7A2D"/></svg>`;

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Release Quality Report · ${shortSha}</title>
<style>
  :root{
    --bg:#0A0A0B; --surface:#14161B; --surface-2:#1B1E25; --line:#262A33;
    --ink:#EDEFF3; --muted:#9AA3AE; --dim:#6B747F;
    --cyan:#22D3EE; --green:#00E676; --red:#FB5E6A; --amber:#FFB020; --ember:#FF7A2D;
    --mono:ui-monospace,"Cascadia Code","SF Mono",Consolas,monospace;
    --sans:system-ui,-apple-system,"Segoe UI",sans-serif;
  }
  *{box-sizing:border-box}
  body{margin:0;background:var(--bg);color:var(--ink);font-family:var(--sans);line-height:1.55;
    background-image:radial-gradient(120% 80% at 50% -10%, rgba(34,211,238,.06), transparent 60%)}
  .wrap{max-width:920px;margin:0 auto;padding:32px 20px 72px;display:flex;flex-direction:column;gap:26px}
  a{color:var(--cyan);text-decoration:none} a:hover{text-decoration:underline}
  h2{font-size:.82rem;letter-spacing:.16em;text-transform:uppercase;color:var(--dim);
    font-family:var(--mono);font-weight:700;margin:0 0 14px}
  .card{background:var(--surface);border:1px solid var(--line);border-radius:14px}

  /* top bar */
  .topbar{display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap}
  .brand{display:flex;align-items:center;gap:11px}
  .mark{width:30px;height:30px;flex-shrink:0}
  .brand .name{font-weight:700;font-size:1.02rem}
  .brand .name b{color:var(--cyan);font-weight:700}
  .brand .doc{font-family:var(--mono);font-size:.7rem;color:var(--dim);letter-spacing:.12em;text-transform:uppercase}
  .gen{font-family:var(--mono);font-size:.72rem;color:var(--dim)}

  /* verdict hero */
  .verdict{display:flex;align-items:center;gap:28px;padding:26px 30px;position:relative;overflow:hidden}
  .verdict.go{border-color:rgba(0,230,118,.35)} .verdict.nogo{border-color:rgba(251,94,106,.4)}
  .verdict::before{content:"";position:absolute;inset:0;pointer-events:none;
    background:radial-gradient(90% 140% at 12% 20%, var(--glow), transparent 55%)}
  .verdict.go{--glow:rgba(0,230,118,.10)} .verdict.nogo{--glow:rgba(251,94,106,.12)}
  .ring{flex-shrink:0;width:118px;height:118px;position:relative}
  .ring svg{width:118px;height:118px}
  .ring-track{fill:none;stroke:var(--line);stroke-width:9}
  .ring-fill{fill:none;stroke-width:9;stroke-linecap:round;stroke:var(--fill)}
  .verdict.go .ring{--fill:var(--green)} .verdict.nogo .ring{--fill:var(--red)}
  .ring-pct{font-family:var(--mono);font-weight:700;font-size:22px;fill:var(--ink);text-anchor:middle}
  .ring-lbl{font-family:var(--mono);font-size:8.5px;fill:var(--dim);text-anchor:middle;letter-spacing:.14em}
  .vtext{position:relative;z-index:1}
  .eyebrow{font-family:var(--mono);font-size:.72rem;letter-spacing:.18em;text-transform:uppercase;color:var(--dim)}
  .vword{font-size:2.9rem;font-weight:800;letter-spacing:-.02em;line-height:1;margin:6px 0 8px;font-family:var(--mono)}
  .verdict.go .vword{color:var(--green)} .verdict.nogo .vword{color:var(--red)}
  .vsub{color:var(--muted);font-size:.95rem}
  .vmeta{margin-left:auto;text-align:right;font-family:var(--mono);font-size:.72rem;color:var(--dim);
    align-self:flex-start;position:relative;z-index:1}

  /* caution banner */
  .caution{display:flex;gap:12px;align-items:flex-start;padding:14px 18px;border-radius:12px;
    background:rgba(255,176,32,.08);border:1px solid rgba(255,176,32,.3)}
  .caution .tag{color:var(--amber);font-family:var(--mono);font-weight:700;font-size:.75rem;letter-spacing:.08em;white-space:nowrap}
  .caution p{margin:0;color:var(--ink);font-size:.9rem}

  /* key numbers */
  .tiles{display:grid;grid-template-columns:repeat(7,1fr);gap:10px}
  @media(max-width:760px){.tiles{grid-template-columns:repeat(3,1fr)}}
  .tile{background:var(--surface);border:1px solid var(--line);border-radius:11px;padding:13px 14px}
  .tile .n{font-family:var(--mono);font-size:1.5rem;font-weight:700;font-variant-numeric:tabular-nums;line-height:1}
  .tile .k{font-size:.68rem;color:var(--dim);text-transform:uppercase;letter-spacing:.09em;margin-top:6px;font-family:var(--mono)}
  .tile .n.ok{color:var(--green)} .tile .n.bad{color:var(--red)} .tile .n.warn{color:var(--amber)}

  /* gates */
  .gates{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:12px}
  .gate{padding:15px 16px;display:flex;flex-direction:column;gap:8px}
  .gate .row{display:flex;justify-content:space-between;align-items:center;gap:10px}
  .gate .label{font-weight:700;font-size:.92rem}
  .gate .desc{color:var(--muted);font-size:.8rem;line-height:1.45}
  .gate .count{font-family:var(--mono);font-size:.72rem;color:var(--dim)}
  .pill{font-family:var(--mono);font-size:.66rem;font-weight:700;letter-spacing:.08em;padding:3px 9px;border-radius:999px;white-space:nowrap}
  .pill.pass{color:var(--green);background:rgba(0,230,118,.12);border:1px solid rgba(0,230,118,.3)}
  .pill.fail{color:var(--red);background:rgba(251,94,106,.12);border:1px solid rgba(251,94,106,.35)}
  .pill.flaky{color:var(--amber);background:rgba(255,176,32,.12);border:1px solid rgba(255,176,32,.32)}
  .gate.pass{border-left:3px solid var(--green)} .gate.fail{border-left:3px solid var(--red)} .gate.flaky{border-left:3px solid var(--amber)}

  /* table */
  .tbl{width:100%;border-collapse:collapse;font-size:.88rem}
  .tbl th,.tbl td{text-align:right;padding:11px 12px;border-bottom:1px solid var(--line);font-variant-numeric:tabular-nums;font-family:var(--mono)}
  .tbl th{color:var(--dim);font-size:.68rem;text-transform:uppercase;letter-spacing:.08em;font-weight:700}
  .tbl td:first-child,.tbl th:first-child{text-align:left;font-family:var(--sans)}
  .tbl tr:last-child td{border-bottom:none}
  .tbl .ok{color:var(--green)} .tbl .bad{color:var(--red)} .tbl .warn{color:var(--amber)} .tbl .z{color:var(--dim)}
  .scroll{overflow-x:auto}

  /* failures + flaky */
  .fail-item{padding:14px 16px;border-left:3px solid var(--red);margin-bottom:10px}
  .fail-item.flake{border-left-color:var(--amber)}
  .fail-item .t{font-weight:700}
  .fail-item .meta{font-family:var(--mono);font-size:.72rem;color:var(--dim);margin:3px 0 8px}
  .fail-item pre{margin:0;background:var(--bg);border:1px solid var(--line);border-radius:8px;padding:11px 13px;
    overflow-x:auto;font-family:var(--mono);font-size:.76rem;color:#e6b8bc;white-space:pre-wrap}

  /* env */
  .env{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:1px;background:var(--line);
    border:1px solid var(--line);border-radius:12px;overflow:hidden}
  .env .cell{background:var(--surface);padding:13px 15px}
  .env .k{font-family:var(--mono);font-size:.66rem;color:var(--dim);text-transform:uppercase;letter-spacing:.08em}
  .env .v{font-family:var(--mono);font-size:.86rem;margin-top:4px;word-break:break-word}

  footer{border-top:1px solid var(--line);padding-top:20px;color:var(--dim);font-size:.82rem}
  footer .sig{color:var(--muted)} footer .sig b{color:var(--ink)}
  footer .fine{font-family:var(--mono);font-size:.72rem;margin-top:8px}
</style>
</head>
<body>
<div class="wrap">

  <header class="topbar">
    <div class="brand">
      ${anvil}
      <div>
        <div class="name">automation<b>wright</b></div>
        <div class="doc">Release Quality Report</div>
      </div>
    </div>
    <div class="gen">generated ${esc(generatedAt)}</div>
  </header>

  <section class="verdict card ${go ? "go" : "nogo"}">
    <div class="ring">
      <svg viewBox="0 0 120 120">
        <circle class="ring-track" cx="60" cy="60" r="52"></circle>
        <circle class="ring-fill" cx="60" cy="60" r="52" stroke-dasharray="${dash.toFixed(1)} ${circ}" transform="rotate(-90 60 60)"></circle>
        <text class="ring-pct" x="60" y="59">${passRate}%</text>
        <text class="ring-lbl" x="60" y="74">GREEN</text>
      </svg>
    </div>
    <div class="vtext">
      <div class="eyebrow">release readiness</div>
      <div class="vword">${verdict}</div>
      <div class="vsub">${passed + flaky} of ${executed} checks green across ${gates.length} quality gates${failed ? `, <b style="color:var(--red)">${failed} failing</b>` : ""}.</div>
    </div>
    <div class="vmeta">
      commit ${commitUrl ? `<a href="${commitUrl}">${shortSha}</a>` : shortSha}<br>
      branch ${esc(branch)}${runNumber ? `<br>run ${runUrl ? `<a href="${runUrl}">#${runNumber}</a>` : `#${runNumber}`}` : ""}
    </div>
  </section>

  ${flaky > 0 ? `<div class="caution"><span class="tag">⚠ FLAKY</span><p>${flaky} test${flaky > 1 ? "s" : ""} passed only on retry (${flakeRate.toFixed(1)}% flake rate). A retry-pass is a defect to investigate, not a clean signal — see below.</p></div>` : ""}

  <section class="tiles">
    ${tiles.map(([k, n, cls]) => `<div class="tile"><div class="n ${cls}">${n}</div><div class="k">${k}</div></div>`).join("")}
  </section>

  <section>
    <h2>Quality gates</h2>
    <div class="gates">
      ${gates.map((g) => `
        <div class="gate card ${g.status}">
          <div class="row">
            <span class="label">${esc(g.label)}</span>
            <span class="pill ${g.status}">${g.status === "pass" ? "PASS" : g.status === "fail" ? "FAIL" : "FLAKY"}</span>
          </div>
          <div class="desc">${esc(g.desc)}</div>
          <div class="count">${g.total - g.failed} / ${g.total} checks${g.flaky ? ` · ${g.flaky} flaky` : ""}</div>
        </div>`).join("")}
    </div>
  </section>

  <section>
    <h2>Results by project</h2>
    <div class="card scroll">
      <table class="tbl">
        <thead><tr><th>Project</th><th>Browser</th><th>Passed</th><th>Failed</th><th>Flaky</th><th>Skipped</th><th>Time</th></tr></thead>
        <tbody>
          ${Object.entries(byProject).map(([name, p]) => `
            <tr>
              <td>${esc(name)}</td>
              <td class="z">${BROWSER_OF[name] || "—"}</td>
              <td class="ok">${p.passed}</td>
              <td class="${p.failed ? "bad" : "z"}">${p.failed}</td>
              <td class="${p.flaky ? "warn" : "z"}">${p.flaky}</td>
              <td class="z">${p.skipped}</td>
              <td class="z">${fmt(p.durationMs)}</td>
            </tr>`).join("")}
        </tbody>
      </table>
    </div>
  </section>

  ${failures.length ? `
  <section>
    <h2>Failures</h2>
    ${failures.map((t) => `
      <div class="fail-item card">
        <div class="t">${esc(t.title)}</div>
        <div class="meta">${esc(t.file)} · ${esc(t.project)}</div>
        ${t.error ? `<pre>${esc(t.error)}</pre>` : ""}
      </div>`).join("")}
  </section>` : ""}

  ${flakies.length ? `
  <section>
    <h2>Flaky tests (passed on retry)</h2>
    ${flakies.map((t) => `
      <div class="fail-item flake card">
        <div class="t">${esc(t.title)}</div>
        <div class="meta">${esc(t.file)} · ${esc(t.project)}</div>
      </div>`).join("")}
  </section>` : ""}

  <section>
    <h2>Environment &amp; provenance</h2>
    <div class="env">
      <div class="cell"><div class="k">Commit</div><div class="v">${commitUrl ? `<a href="${commitUrl}">${shortSha}</a>` : shortSha}</div></div>
      <div class="cell"><div class="k">Branch</div><div class="v">${esc(branch)}</div></div>
      <div class="cell"><div class="k">CI Run</div><div class="v">${runUrl ? `<a href="${runUrl}">#${runNumber}</a>` : "local"}</div></div>
      <div class="cell"><div class="k">Playwright</div><div class="v">v${esc(pwVersion)}</div></div>
      <div class="cell"><div class="k">Node</div><div class="v">${esc(process.version)}</div></div>
      <div class="cell"><div class="k">Platform</div><div class="v">${esc(process.platform)} ${esc(process.arch)}</div></div>
      <div class="cell"><div class="k">Projects</div><div class="v">${Object.keys(byProject).length}</div></div>
      <div class="cell"><div class="k">Generated</div><div class="v">${esc(generatedAt)}</div></div>
    </div>
  </section>

  <footer>
    <div class="sig">Automated verification by <b>Automation Wright CI</b> — every check above ran on this commit, unattended. Recommendation: <b style="color:var(--${go ? "green" : "red"})">${verdict}</b>.</div>
    <div class="fine">Full interactive results, traces, and screenshots are attached to the pipeline run as the <b>playwright-report</b> artifact.</div>
  </footer>

</div>
</body>
</html>`;
}
