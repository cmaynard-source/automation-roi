// @ts-check
/**
 * Functional coverage for the ROI site: the calculator model, the interactive
 * demos (runner, race, chart), and cross-page chrome. Data-driven from
 * `support/config.js` and driven through the Page Object Model in `pages/`.
 * Accessibility lives in `a11y.spec.js`; console/SEO/performance in `quality.spec.js`.
 */
const { test, expect } = require("./support/fixtures");
const {
  PATHS,
  MODEL,
  BREAK_EVEN_BY_SUITE_SIZE,
  SAVED_HOURS_BY_AUTOMATION,
  AUTOMATION_SWEEP,
  VIEWPORTS,
} = require("./support/config");

const exp = MODEL.expected;

/**
 * Collect external (non-localhost) requests for a page, to prove zero third-party calls.
 * @param {import('@playwright/test').Page} page
 * @returns {string[]}
 */
function trackExternalRequests(page) {
  /** @type {string[]} */
  const external = [];
  page.on("request", (r) => {
    const host = new URL(r.url()).hostname;
    if (!["localhost", "127.0.0.1", "[::1]"].includes(host)) external.push(r.url());
  });
  return external;
}

test.describe("ROI calculator", () => {
  // Animations are disabled so the final state renders immediately and deterministically.
  // Emulation must run before navigation so the app reads it at load.
  test.beforeEach(async ({ page, homePage }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await homePage.open();
  });

  test("loads with zero external requests", async ({ page, homePage }) => {
    const external = trackExternalRequests(page);
    await page.reload();
    await expect(homePage.heroHeading).toContainText(exp.heroHeadline);
    expect(external).toEqual([]);
  });

  test("hero runner reaches a full pass count", async ({ homePage }) => {
    await expect(homePage.runnerCounter).toHaveText(exp.runnerPassCount);
  });

  test("simulated-demo badge is visible in the terminal bar", async ({ homePage }) => {
    await expect(homePage.simulatedBadge).toBeVisible();
    await expect(homePage.simulatedBadge).toContainText("simulated");
  });

  test("outputs match the hand-computed model at defaults @smoke", async ({ homePage }) => {
    // Independent outputs → soft assertions surface every mismatch in one run.
    await expect.soft(homePage.savedHours).toHaveText(exp.savedHours);
    await expect.soft(homePage.savedCost).toHaveText(exp.savedCost);
    await expect.soft(homePage.capacityEquiv).toContainText(exp.capacityEquiv);
    await expect.soft(homePage.breakEvenCallout).toContainText(exp.breakEvenRelease);
    await expect.soft(homePage.breakEvenCallout).toContainText(exp.breakEvenMonths);
    await expect.soft(homePage.breakEvenCallout).toContainText(exp.perReleaseSavings);
    await expect.soft(homePage.closingHours).toHaveText(exp.savedHours);
    await expect.soft(homePage.derivedAlt).toContainText("min/test");
  });

  test("workload toggle keeps the model consistent (hours ↔ min/test)", async ({ homePage }) => {
    await expect(homePage.workloadModeButton("hrs")).toHaveAttribute("aria-pressed", "true");
    expect(Number(await homePage.workloadInput.inputValue())).toBeGreaterThanOrEqual(16);

    await homePage.switchWorkloadMode("min");
    await expect(homePage.workloadModeButton("min")).toHaveAttribute("aria-pressed", "true");
    await expect(homePage.workloadInput).toHaveValue("2"); // 500 * 2 / 60 = 16.67h → 2 min/test
    await expect(homePage.savedHours).toHaveText(exp.savedHours); // model unchanged by the toggle
  });

  // Data-driven: bigger suites spread the fixed framework cost and break even sooner.
  for (const { label, testCases, expectedRelease } of BREAK_EVEN_BY_SUITE_SIZE) {
    test(`break-even: ${label} → ${expectedRelease}`, async ({ homePage }) => {
      await homePage.setTestCases(testCases);
      await expect(homePage.manualCasesStat).toHaveText(testCases.toLocaleString("en-US"));
      await expect(homePage.breakEvenCallout).toContainText(expectedRelease);
      await expect(homePage.breakEvenCallout).not.toContainText("doesn't pay back");
    });
  }

  test("slower manual testing reaches break-even even sooner", async ({ homePage }) => {
    await test.step("10× suite alone", async () => {
      await homePage.setTestCases(5000);
      await expect(homePage.breakEvenCallout).toContainText("release 20");
    });
    await test.step("plus slower per-test manual work", async () => {
      await homePage.switchWorkloadMode("min");
      await homePage.setWorkload(4); // 5000 * 4 / 60 = 333 manual hrs/release
      await expect(homePage.breakEvenCallout).toContainText("release 10");
    });
  });

  // Data-driven: savedHrs = annualManualHrs (800) * (automation% − maintenance%).
  for (const { automationPct, expectedSavedHours } of SAVED_HOURS_BY_AUTOMATION) {
    test(`automation at ${automationPct}% → ${expectedSavedHours} hours saved`, async ({ homePage }) => {
      await homePage.setAutomationPct(automationPct);
      await expect(homePage.automationValue).toHaveText(`${automationPct}%`);
      await expect(homePage.savedHours).toHaveText(expectedSavedHours);
    });
  }

  test("crossover is always shown across the automation sweep", async ({ homePage }) => {
    for (const pct of AUTOMATION_SWEEP) {
      await homePage.setAutomationPct(pct);
      await expect(homePage.chartCrossover).toHaveCount(1);
      await expect(homePage.breakEvenCallout).toContainText("break-even at release");
      await expect(homePage.breakEvenCallout).not.toContainText("doesn't pay back");
    }
  });

  test("team size drives capacity share and build weeks", async ({ homePage }) => {
    await test.step("default 3-engineer team", async () => {
      await expect(homePage.capacityEquiv).toContainText(exp.capacityShare);
      await expect(homePage.capacityEquiv).toContainText(exp.teamLabel);
      await expect(homePage.capacityEquiv).toContainText(exp.buildWeeks);
    });
    await test.step("doubling the team halves each engineer's share and build time", async () => {
      await homePage.setEngineers(6);
      await expect(homePage.capacityEquiv).toContainText("4%");
      await expect(homePage.capacityEquiv).toContainText("1.6 weeks");
    });
  });

  test("break-even chart renders both series and the crossover", async ({ homePage }) => {
    await expect(homePage.chartLines).toHaveCount(2);
    await expect(homePage.chart.getByText("manual")).toBeVisible();
    await expect(homePage.chart.getByText("automated")).toBeVisible();
    await expect(homePage.chartCrossover).toHaveCount(1);
  });

  test("chart tooltip shows the nearest release on hover", async ({ page, homePage }) => {
    await homePage.chart.scrollIntoViewIfNeeded();
    const box = await homePage.chart.boundingBox();
    if (!box) throw new Error("chart has no bounding box (not visible)");
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await expect(homePage.chartTooltip).toBeVisible();
    await expect(homePage.chartTooltip).toContainText(/release \d+/);
    await expect(homePage.chartTooltip).toContainText("manual $");
    await expect(homePage.chartTooltip).toContainText("automated $");

    await page.mouse.move(box.x - 40, box.y - 40); // leave the plot
    await expect(homePage.chartTooltip).toBeHidden();
  });

  test("comparison numbers render without any interaction", async ({ homePage }) => {
    await expect(homePage.bentoCards).toHaveCount(4);
    const first = homePage.bentoCards.first();
    await expect(first.locator(".bc-manual")).toBeVisible();
    await expect(first.locator(".bc-auto")).toBeVisible();
    await expect(first.locator(".bc-auto")).toContainText("automated 30 min");
  });

  test("live counter increments", async ({ homePage }) => {
    await expect(homePage.tickerAuto).not.toHaveText("0", { timeout: 5000 });
    const readCount = async () => Number(((await homePage.tickerAuto.textContent()) ?? "").replace(/,/g, ""));
    const start = await readCount();
    await expect.poll(readCount, { timeout: 5000 }).toBeGreaterThan(start);
  });

  test("race re-derives from the current inputs", async ({ homePage }) => {
    await homePage.raceTrack.scrollIntoViewIfNeeded();
    await expect(homePage.raceCaption).toContainText(exp.raceSpeedup); // 500 * 2 / 60 → ~33×
    await homePage.switchWorkloadMode("min");
    await homePage.setWorkload(4); // 500 * 4 / 60 → ~67×
    await expect(homePage.raceCaption).toContainText("~67× faster");
  });

  test("all primary CTAs share one mailto destination", async ({ homePage }) => {
    await expect(homePage.ctas).toHaveCount(3); // header, hero, closing
    const hrefs = await homePage.ctas.evaluateAll((els) => els.map((e) => e.getAttribute("href")));
    for (const href of hrefs) {
      expect(href).toContain("mailto:cale@automationwright.com");
      expect(href).toContain("subject=QA%20Automation");
    }
  });

  test("mute toggle flips its pressed state and icon", async ({ homePage }) => {
    await expect(homePage.muteButton).toHaveAttribute("aria-pressed", "false");
    await homePage.muteButton.click();
    await expect(homePage.muteButton).toHaveAttribute("aria-pressed", "true");
    await expect(homePage.muteButton).toContainText("🔊");
  });
});

test.describe("site pages", () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
  });

  // Data-driven over every route: the shared chrome must be present on each.
  for (const [name, path] of Object.entries(PATHS)) {
    test(`${name} page loads with header, nav, slogan, and a CTA`, async ({ page, sitePage }) => {
      const external = trackExternalRequests(page);
      const response = await page.goto(path);
      if (!response) throw new Error(`no response for ${path}`);
      expect(response.status()).toBe(200);
      await expect(sitePage.wordmark).toContainText("automationwright");
      await expect(sitePage.navLink("work")).toBeVisible();
      await expect(sitePage.slogan).toContainText("automation done");
      expect(await sitePage.ctas.count()).toBeGreaterThanOrEqual(1);
      expect(external).toEqual([]);
    });

    test(`${name} page shows the forge-mark logo in the header`, async ({ sitePage }) => {
      await sitePage.goto(path);
      await expect(sitePage.brandMark).toBeVisible();
    });
  }

  test("hero shows the slogan as a code comment", async ({ homePage }) => {
    await homePage.open();
    await expect(homePage.heroEyebrow).toContainText("// automation done");
    await expect(homePage.wrightAccent).toHaveText("wright");
  });

  test("homepage bridges to Work and About without a duplicated stat list", async ({ homePage }) => {
    await homePage.open();
    await expect(homePage.builderLink("work.html")).toBeVisible();
    await expect(homePage.builderLink("about.html")).toBeVisible();
    await expect(homePage.builderStats).toHaveCount(0);
  });

  test("work page shows three case studies with problem/build/result and stacks", async ({ workPage }) => {
    await workPage.open();
    await expect(workPage.caseStudyHeadings).toHaveCount(3);
    await expect(workPage.pipelineNodes).toHaveCount(5);
    for (const id of workPage.caseStudyIds) {
      await expect(workPage.problemLabel(id), id).toContainText("problem");
      await expect(workPage.firstChip(id), id).toBeVisible();
    }
    // Content disclaimers must survive copy edits.
    await expect(workPage.caseStudy("#ai-pipeline")).toContainText("paper");
    await expect(workPage.caseStudy("#migration")).toContainText("described, not shown");
  });

  test("about page shows identity, principles, receipts, and a contact CTA", async ({ aboutPage }) => {
    await aboutPage.open();
    await expect(aboutPage.heading).toHaveText("Cale Maynard");
    await expect(aboutPage.photo).toBeVisible();
    expect(await aboutPage.photoNaturalWidth()).toBeGreaterThan(0);
    await expect(aboutPage.principles).toHaveCount(3);
    await expect(aboutPage.receipts).toHaveCount(6);
    await expect(aboutPage.closing).toContainText("problem worth solving");
  });

  test("internal links resolve between pages", async ({ page, workPage }) => {
    await workPage.open();
    await workPage.navLink("about").click();
    await expect(page).toHaveURL(/about\.html/);
    await workPage.wordmark.click();
    await expect(page.locator("#runner")).toBeVisible(); // back on the homepage demo
  });
});

test.describe("animations", () => {
  test("timeline reveals and the pipeline tracks scroll in both directions @motion", async ({ homePage }) => {
    await homePage.open();
    await homePage.manualTimeline.scrollIntoViewIfNeeded();
    await expect(homePage.timelineSteps.first()).toHaveClass(/lit/);

    await test.step("scroll DOWN to the final pipeline stage", async () => {
      await homePage.scrollPipelineTo(3);
      await expect(homePage.pipeStage(3)).toHaveClass(/active/);
      await expect(homePage.pipeAnnotation).toContainText("Green pipeline");
    });
    await test.step("scroll UP — the annotation must revert", async () => {
      await homePage.scrollPipelineTo(1);
      await expect(homePage.pipeStage(1)).toHaveClass(/active/);
      await expect(homePage.pipeAnnotation).toContainText("CI builds the app");
    });
  });

  test("runner counts up and race lanes progress @motion", async ({ homePage }) => {
    await homePage.open();
    await expect(homePage.runnerCounter).not.toHaveText("0 / 500 passed", { timeout: 8000 });
    await expect(homePage.runnerTimer).not.toHaveText("0.0s", { timeout: 5000 });

    await homePage.raceTrack.scrollIntoViewIfNeeded();
    await expect(homePage.autoLaneStatus).toContainText("finished", { timeout: 15000 });
    const manualWidth = await homePage.manualBar.evaluate((el) => parseFloat(el.style.width));
    expect(manualWidth).toBeLessThan(30); // manual still crawling after automation finished a lap
  });
});

test.describe("visual", () => {
  test("capture full-page screenshots for review @visual", async ({ page, browser, homePage }) => {
    await homePage.open();
    await page.waitForLoadState("load");
    await page.screenshot({ path: "test-results/desktop-top.png" });

    await homePage.breakEvenSection.scrollIntoViewIfNeeded();
    await expect(homePage.chartLines).toHaveCount(2);
    // Wait for the draw-on-scroll animation to settle so the lines are captured.
    await expect
      .poll(
        async () =>
          homePage.chartLines.first().evaluate((el) => parseFloat(getComputedStyle(el).strokeDashoffset)),
        { timeout: 6000 }
      )
      .toBeLessThan(2);
    await page.screenshot({ path: "test-results/desktop-chart.png" });

    const mobile = await browser.newContext({ viewport: VIEWPORTS.mobile });
    const mobilePage = await mobile.newPage();
    await mobilePage.emulateMedia({ reducedMotion: "reduce" });
    await mobilePage.goto(PATHS.home);
    await mobilePage.screenshot({ path: "test-results/mobile-top.png" });
    await mobilePage.locator("#calculator").scrollIntoViewIfNeeded();
    await mobilePage.screenshot({ path: "test-results/mobile-calc.png" });
    await mobile.close();
  });
});
