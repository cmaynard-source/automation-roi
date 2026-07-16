# Automation ROI

[![Playwright Tests](https://github.com/cmaynard-source/automation-roi/actions/workflows/playwright.yml/badge.svg)](https://github.com/cmaynard-source/automation-roi/actions/workflows/playwright.yml)

An interactive single-page tool that models the real **cost *and* payback** of test automation — upfront scripting cost, ongoing maintenance, and break-even — with your team's own numbers driving every figure live.

**Live:** https://automationwright.com

---

## The point

Conversations about automation ROI usually run on vibes. This shows both halves honestly: the upfront cost most people don't see coming, and the long-run savings most people underestimate.

And — fittingly — **the site about test automation is covered by its own Playwright suite**: functional, accessibility, and cross-browser checks, with the ROI math itself pinned to hand-computed expected values, running in CI on every push.

```bash
npm install
npx playwright install
npm test            # full suite
npm run test:smoke  # cross-browser critical path only
```

## The test suite (the part worth reading)

Built the way a suite on a larger site should scale:

- **Page Object Model** — `tests/pages/` wraps each page's locators and actions, so a spec reads like a sentence and a DOM change touches one file. `BasePage` holds the shared header/nav/footer chrome; page objects extend it.
- **Single source of truth** — `tests/support/config.js` holds every tunable input and expected figure, with the ROI math derived right next to the numbers. Change a value in one place and the whole suite follows.
- **Custom fixtures** — `tests/support/fixtures.js` hands each test its page objects (typed via JSDoc); no `beforeEach` chains.
- **Data-driven** — break-even, saved-hours, per-page chrome, a11y, and SEO checks are parametrized from config, not copy-pasted.
- **Accessibility** — automated WCAG 2.0/2.1 A+AA scans (`@axe-core/playwright`) on every page, keyboard-operability, and an ARIA structure snapshot. *(The scan caught a real resting-state contrast issue in the pipeline cards — since fixed.)*
- **Cross-browser** — the critical path (`@smoke`) runs on Chromium, Firefox, and WebKit; the long tail stays Chromium-only to keep the matrix fast.
- **Quality gates** — no console/page errors on load, core SEO metadata present, and a performance budget (request count + load time) on the static homepage.
- **Resilient locators** — `getByRole` / `getByLabel` first (they double as a11y checks); stable IDs only for display nodes that carry no role.
- **Web-first assertions, zero sleeps** — every wait is an auto-retrying assertion on a real UI state; `test.step` groups multi-phase flows and `expect.soft` collects independent checks in one run.
- **CI** — GitHub Actions runs the whole suite on every push and PR, uploading the HTML report + traces on failure.

## Release Quality Report

Every pipeline run generates a self-contained **release-readiness report** — a verdict-first (Go / No-Go), gate-organized summary of the run, produced by [`scripts/generate-release-report.js`](scripts/generate-release-report.js) from Playwright's JSON output and attached to the run as the `release-report` artifact. It reports even on failure — a No-Go report is when it matters most.

[**→ View a sample report**](docs/release-report-sample.html) &nbsp;·&nbsp; generate one locally with `npm run report:release` (after `npm test`).

![Release Quality Report](docs/release-report.png)

## Layout

| Path | What |
|------|------|
| `site/` | The app — HTML/CSS/JS, fully static |
| `tests/verify.spec.js` | Functional specs — concise, parametrized, POM-driven |
| `tests/a11y.spec.js` | Accessibility — axe scans, keyboard, ARIA snapshot |
| `tests/quality.spec.js` | Console-error, SEO, and performance-budget gates |
| `tests/pages/` | Page Object Model (`BasePage` + `Home`/`Work`/`About`) |
| `tests/support/config.js` | All tunable inputs + expected figures (one place to change) |
| `tests/support/fixtures.js` | Typed custom fixtures that provide the page objects |
| `scripts/generate-release-report.js` | Builds the HTML release report from Playwright's JSON |
| `docs/` | Sample release report + preview image |
| `playwright.config.js` | Five projects: `logic` / `motion` / `visual` / `smoke-firefox` / `smoke-webkit` |
| `.github/workflows/` | CI: run on every push, upload report artifacts |

## Stack

- **Vanilla JS, zero runtime dependencies** — loads in under a second
- No tracking, no analytics, no external calls (fully static)
- **Playwright** across five projects, tagged `@motion` / `@visual` / `@smoke` for tiered runs
- **axe-core** for accessibility; **GitHub Actions** for CI
- SVG, `IntersectionObserver`, `requestAnimationFrame`

## The ROI model

Every number recalculates from the inputs — test cases, releases per month, hourly rate, % automatable. The model includes a one-time framework build cost, per-case scripting cost, and an ongoing maintenance share, so a bigger suite pays back *faster* (fixed framework cost spreads further) while rate scales both sides and leaves break-even unchanged. All assumptions are stated on the page, including the ones that work against automation.

---

Built by **Cale Maynard** — Senior Automation Engineer (SDET).
