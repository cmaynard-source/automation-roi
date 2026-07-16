// @ts-check
const { test, expect } = require("@playwright/test");

/* Expected values (hrs derived = cases*minPerTest/60; upfront = (framework + per-case)*rate):
   defaults: cases=500, minPerTest=2, releases=4, rate=50, pct=0.80, maint=0.17, scriptPerCase=0.5, framework=80
   hrs        = 500*2/60                = 16.667
   savedHrs   = 16.667*4*12*(0.80-0.17) = 504
   savedCost  = 504*50                  = $25,200
   upfront    = (80 + 500*0.8*0.5)*50   = 280*50 = $14,000
   save/rel   = 16.667*50*0.63          = 525
   breakEven  = ceil(14000/525)         = release 27 (6.8 months at 4/mo)
   RESPONSIVE: cases, minPerTest, pct all slide break-even; a BIGGER suite pays back FASTER
   (fixed framework spreads further). Only rate leaves break-even unchanged (scales $ both sides). */

test.describe("logic (reduced motion: final states render immediately)", () => {
  test.beforeEach(async ({ page }) => {
    // use.reducedMotion is not applied by this runner version (verified via probe);
    // page.emulateMedia is, and must run BEFORE goto so app.js sees it at load.
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
  });

  test("loads with zero external requests", async ({ page }) => {
    const external = [];
    page.on("request", (r) => {
      const url = new URL(r.url());
      if (!["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) external.push(r.url());
    });
    await page.reload();
    await expect(page.getByRole("heading", { level: 1 })).toContainText("90 hours");
    expect(external).toEqual([]);
  });

  test("hero runner reaches full pass count", async ({ page }) => {
    await expect(page.locator("#runner-counter")).toHaveText("500 / 500 passed");
  });

  test("ROI calculator matches hand-computed model at defaults", async ({ page }) => {
    await expect(page.locator("#res-hours")).toHaveText("504");
    await expect(page.locator("#res-cost")).toHaveText("$25,200");
    await expect(page.locator("#res-equiv")).toContainText("63 workdays");
    await expect(page.locator("#be-callout")).toContainText("release 27");
    await expect(page.locator("#be-callout")).toContainText("6.8 month");
    await expect(page.locator("#be-callout")).toContainText("$525"); // moving per-release savings
    await expect(page.locator("#closing-hours")).toHaveText("504");
    await expect(page.locator("#derived-alt")).toContainText("min/test"); // hrs-mode caption shows the derived min/test
  });

  test("workload toggle: hrs <-> min/test stays consistent, model unchanged", async ({ page }) => {
    const wl = page.locator("#in-workload");
    await expect(page.locator(".wl-btn[data-mode='hrs']")).toHaveAttribute("aria-pressed", "true");
    expect(Number(await wl.inputValue())).toBeGreaterThanOrEqual(16); // ~17 hrs default
    await page.locator(".wl-btn[data-mode='min']").click();
    await expect(page.locator(".wl-btn[data-mode='min']")).toHaveAttribute("aria-pressed", "true");
    await expect(wl).toHaveValue("2"); // 500*2/60=16.67h -> 2 min/test
    await expect(page.locator("#res-hours")).toHaveText("504"); // toggling changes nothing in the model
  });

  test("bigger suite pays back FASTER; min/test also slides the crossover", async ({ page }) => {
    await expect(page.locator("#be-callout")).toContainText("release 27"); // default
    // bigger suite spreads the fixed framework cost -> FASTER payback (crossover moves left)
    await page.getByLabel("Test cases").fill("5000");
    await expect(page.locator("#manual-timeline .stat-cases")).toHaveText("5,000");
    await expect(page.locator("#be-callout")).toContainText("release 20"); // 27 -> 20
    await expect(page.locator("#be-callout")).not.toContainText("doesn't pay back");
    // slower manual testing => automation pays even faster (switch to min/test mode)
    await page.locator(".wl-btn[data-mode='min']").click();
    await page.locator("#in-workload").fill("4");
    await expect(page.locator("#be-callout")).toContainText("release 10");
  });

  test("automation share slider updates the model", async ({ page }) => {
    const slider = page.locator("#in-pct");
    await slider.fill("60");
    await expect(page.locator("#pct-val")).toHaveText("60%");
    // savedHrs = 800*(0.60-0.17) = 344
    await expect(page.locator("#res-hours")).toHaveText("344");
  });

  test("chart renders both series with direct labels and crossover", async ({ page }) => {
    const svg = page.locator("#be-chart");
    await expect(svg.locator("polyline.be-line")).toHaveCount(2);
    await expect(svg.locator("text", { hasText: "manual" })).toBeVisible();
    await expect(svg.locator("text", { hasText: "automated" })).toBeVisible();
    await expect(svg.locator("circle.be-cross")).toHaveCount(1);
  });

  test("chart hover shows nearest-release tooltip", async ({ page }) => {
    const svg = page.locator("#be-chart");
    await svg.scrollIntoViewIfNeeded();
    const box = await svg.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    const tip = page.locator("#be-tip");
    await expect(tip).toBeVisible();
    await expect(tip).toContainText(/release \d+/);
    await expect(tip).toContainText("manual $");
    await expect(tip).toContainText("automated $");
    await page.mouse.move(box.x - 40, box.y - 40); // leave
    await expect(tip).toBeHidden();
  });

  test("bento comparison numbers are visible without any interaction", async ({ page }) => {
    await expect(page.locator(".bento-card")).toHaveCount(4);
    const first = page.locator(".bento-card").first();
    await expect(first.locator(".bc-manual")).toBeVisible();
    await expect(first.locator(".bc-auto")).toBeVisible();
    await expect(first.locator(".bc-auto")).toContainText("automated 30 min");
  });

  test("live ticker counts up", async ({ page }) => {
    const auto = page.locator("#tick-auto");
    await expect(auto).not.toHaveText("0", { timeout: 5000 });
    const first = Number((await auto.textContent()).replace(/,/g, ""));
    await expect
      .poll(async () => Number((await auto.textContent()).replace(/,/g, "")), { timeout: 5000 })
      .toBeGreaterThan(first);
  });

  test("single repeated CTA: all primary CTAs share one mailto destination", async ({ page }) => {
    const ctas = page.locator("a.cta");
    await expect(ctas).toHaveCount(3); // header, hero, closing
    for (const href of await ctas.evaluateAll((els) => els.map((e) => e.getAttribute("href")))) {
      expect(href).toContain("mailto:cale@automationwright.com");
      expect(href).toContain("subject=QA%20Automation"); // subject must survive edits
    }
  });

  test("crossover is always shown; the false 'doesn't pay back' branch never fires", async ({ page }) => {
    const slider = page.locator("#in-pct");
    for (const v of ["40", "80", "95"]) {
      await slider.fill(v);
      await expect(page.locator("#be-chart circle.be-cross")).toHaveCount(1);
      await expect(page.locator("#be-callout")).toContainText("break-even at release");
      await expect(page.locator("#be-callout")).not.toContainText("doesn't pay back");
    }
  });

  test("team size drives capacity % AND upfront build weeks", async ({ page }) => {
    // 504 saved hrs / (3 * 2080) = 8.08 -> 8%; upfront 280 eng-hrs / (3*30) = 3.1 wks
    await expect(page.locator("#res-equiv")).toContainText("8%");
    await expect(page.locator("#res-equiv")).toContainText("3-engineer");
    await expect(page.locator("#res-equiv")).toContainText("3.1 weeks");
    await page.getByLabel("QA engineers").fill("6");
    await expect(page.locator("#res-equiv")).toContainText("4%");        // half the capacity share
    await expect(page.locator("#res-equiv")).toContainText("1.6 weeks"); // built ~twice as fast across 6
  });

  test("race re-derives from current state after input changes (reduced motion)", async ({ page }) => {
    await page.locator("#race-track").scrollIntoViewIfNeeded();
    // default 500 cases x 2 min / 60 = 16.67 hrs -> 16.67*60/30 = ~33x
    await expect(page.locator("#race-caption")).toContainText("~33× faster");
    await page.locator(".wl-btn[data-mode='min']").click();
    await page.locator("#in-workload").fill("4"); // 500x4/60 = 33.3 hrs -> ~67x
    await expect(page.locator("#race-caption")).toContainText("~67× faster");
  });

  test("mute toggle flips pressed state and icon", async ({ page }) => {
    const btn = page.getByRole("button", { name: "Toggle pass chime" });
    await expect(btn).toHaveAttribute("aria-pressed", "false");
    await btn.click();
    await expect(btn).toHaveAttribute("aria-pressed", "true");
    await expect(btn).toContainText("🔊");
  });

  test("simulated-demo disclosure is visible in the terminal bar", async ({ page }) => {
    await expect(page.locator(".sim-badge")).toBeVisible();
    await expect(page.locator(".sim-badge")).toContainText("simulated");
  });
});

test.describe("site pages (nav, slogan, case studies)", () => {
  test("all three pages load clean with nav, slogan, and one repeated CTA", async ({ page }) => {
    const external = [];
    page.on("request", (r) => {
      const url = new URL(r.url());
      if (!["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) external.push(r.url());
    });
    for (const path of ["/", "/work.html", "/about.html"]) {
      const resp = await page.goto(path);
      expect(resp.status(), path).toBe(200);
      await expect(page.locator(".wordmark"), path).toContainText("automationwright");
      await expect(page.locator(".site-nav a[href='work.html']"), path).toBeVisible();
      await expect(page.locator("footer .slogan-comment"), path).toContainText("automation done");
      expect(await page.locator("a.cta").count(), path).toBeGreaterThanOrEqual(1);
    }
    expect(external).toEqual([]);
  });

  test("homepage builder strip bridges to Work and About (no duplicated stat list)", async ({ page }) => {
    await page.goto("/");
    const builder = page.locator("#builder");
    await expect(builder.locator(".builder-links a[href='work.html']")).toBeVisible();
    await expect(builder.locator(".builder-links a[href='about.html']")).toBeVisible();
    await expect(builder.locator(".builder-stats")).toHaveCount(0); // slimmed: no full stat list on the homepage
  });

  test("forge mark (anvil) appears in the header on every page", async ({ page }) => {
    for (const path of ["/", "/work.html", "/about.html"]) {
      await page.goto(path);
      await expect(page.locator(".site-header .brand-mark"), path).toBeVisible();
    }
  });

  test("hero shows the slogan as a code comment", async ({ page }) => {
    await page.goto("/");
    const eyebrow = page.locator(".hero .eyebrow");
    await expect(eyebrow).toContainText("// automation done");
    await expect(eyebrow.locator(".sc-wright")).toHaveText("wright");
  });

  test("work page: three case studies, each with problem/build/result and stack chips", async ({ page }) => {
    await page.goto("/work.html");
    await expect(page.locator(".case-study h2")).toHaveCount(3);
    await expect(page.locator("#ai-pipeline .flow-node")).toHaveCount(5);
    for (const id of ["#ai-pipeline", "#migration", "#this-site"]) {
      await expect(page.locator(`${id} .cs-label`).first(), id).toContainText("problem");
      await expect(page.locator(`${id} .chip`).first(), id).toBeVisible();
    }
    // honesty markers survive edits
    await expect(page.locator("#ai-pipeline")).toContainText("paper");
    await expect(page.locator("#migration")).toContainText("described, not shown");
  });

  test("about page: story, principles, receipts, contact CTA (no availability declaration)", async ({ page }) => {
    await page.goto("/about.html");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Cale Maynard");
    await expect(page.locator(".about-photo")).toBeVisible();
    expect(await page.locator(".about-photo").evaluate((img) => img.naturalWidth)).toBeGreaterThan(0); // photo actually loads
    await expect(page.locator(".principles .practice")).toHaveCount(3);
    await expect(page.locator(".builder-stats li")).toHaveCount(6);
    await expect(page.locator(".closing")).toContainText("problem worth solving");
    await expect(page.locator(".closing")).not.toContainText("hrs/wk"); // no moonlighting/availability signal
  });

  test("internal links between pages resolve", async ({ page }) => {
    await page.goto("/work.html");
    await page.locator(".site-nav a[href='about.html']").click();
    await expect(page).toHaveURL(/about\.html/);
    await page.locator(".wordmark").click();
    await expect(page.locator("#runner")).toBeVisible(); // back on the index demo
  });
});

test.describe("motion (real animation timing)", () => {
  test("timeline reveals; pipeline tracks scroll DOWN and back UP @motion", async ({ page }) => {
    await page.goto("/");
    await page.locator("#manual-timeline").scrollIntoViewIfNeeded();
    await expect(page.locator(".timeline-step").first()).toHaveClass(/lit/);

    const toCenter = (s) => page.locator(`.pipe-sentinel[data-stage="${s}"]`).evaluate((el) => el.scrollIntoView({ block: "center" }));
    // scroll DOWN to the last stage
    await toCenter(3);
    await expect(page.locator('.pipe-stage[data-stage="3"]')).toHaveClass(/active/);
    await expect(page.locator("#pipe-annotation")).toContainText("Green pipeline");
    // scroll back UP — the annotation MUST revert (this is the item-3 bug fix)
    await toCenter(1);
    await expect(page.locator('.pipe-stage[data-stage="1"]')).toHaveClass(/active/);
    await expect(page.locator("#pipe-annotation")).toContainText("CI builds the app");
  });

  test("runner visibly counts up and race lanes progress @motion", async ({ page }) => {
    await page.goto("/");
    // counter leaves zero within a few seconds of the hero being visible
    await expect(page.locator("#runner-counter")).not.toHaveText("0 / 500 passed", { timeout: 8000 });
    // timer is ticking
    await expect(page.locator("#runner-timer")).not.toHaveText("0.0s", { timeout: 5000 });

    // scroll to the race; automated bar should record laps while manual crawls
    await page.locator("#race-track").scrollIntoViewIfNeeded();
    await expect(page.locator("#auto-lane-status")).toContainText("finished", { timeout: 15000 });
    const manualWidth = await page.locator("#manual-bar").evaluate((el) => parseFloat(el.style.width));
    expect(manualWidth).toBeLessThan(30); // manual is still crawling after auto finished once
  });
});

test.describe("visual", () => {
  test("full-page screenshots for review @visual", async ({ page, browser }) => {
    await page.goto("/");
    await page.waitForLoadState("load");
    await page.screenshot({ path: "test-results/desktop-top.png" });
    await page.locator("#break-even").scrollIntoViewIfNeeded();
    await expect(page.locator("#be-chart polyline.be-line")).toHaveCount(2);
    // wait for the draw-on-scroll animation to finish so lines are visible in the shot
    await expect
      .poll(async () =>
        page.locator("#be-chart polyline.be-line").first().evaluate((el) => parseFloat(getComputedStyle(el).strokeDashoffset)),
        { timeout: 6000 })
      .toBeLessThan(2);
    await page.screenshot({ path: "test-results/desktop-chart.png" });

    const mobile = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const mp = await mobile.newPage();
    await mp.emulateMedia({ reducedMotion: "reduce" });
    await mp.goto("http://localhost:4173/");
    await mp.screenshot({ path: "test-results/mobile-top.png" });
    await mp.locator("#calculator").scrollIntoViewIfNeeded();
    await mp.screenshot({ path: "test-results/mobile-calc.png" });
    await mobile.close();
  });
});
