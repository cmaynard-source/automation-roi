# Automation ROI

An interactive single-page tool that models the real **cost *and* payback** of test automation — upfront scripting cost, ongoing maintenance, and break-even — with your team's own numbers driving every figure live.

**Live:** https://automationwright.com

---

## The point

Conversations about automation ROI usually run on vibes. This shows both halves honestly: the upfront cost most people don't see coming, and the long-run savings most people underestimate.

And — fittingly — **the site about test automation is covered by its own Playwright suite.** 26 checks, including the ROI math itself, pinned to hand-computed expected values.

```bash
npm install
npx playwright install
npm test          # runs the Playwright suite
```

## Stack

- **Vanilla JS, zero runtime dependencies** — loads in under a second
- No tracking, no analytics, no external calls (fully static)
- **Playwright** — 26 checks across three projects: `logic-reduced-motion`, `motion`, and `visual`
- SVG, `IntersectionObserver`, `requestAnimationFrame`

## Layout

| Path | What |
|------|------|
| `site/` | The app — HTML/CSS/JS, fully static |
| `tests/verify.spec.js` | The Playwright suite (including the ROI-math assertions) |
| `playwright.config.js` | Three projects: logic / motion / visual |

## The ROI model

Every number recalculates from the inputs — test cases, releases per month, hourly rate, % automatable. The model includes a one-time framework build cost, per-case scripting cost, and an ongoing maintenance share, so a bigger suite pays back *faster* (fixed framework cost spreads further) while rate scales both sides and leaves break-even unchanged. All assumptions are stated on the page, including the ones that work against automation.

---

Built by **Cale Maynard** — Senior Automation Engineer (SDET).
