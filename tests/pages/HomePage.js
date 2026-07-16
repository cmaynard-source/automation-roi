// @ts-check
const { BasePage } = require("./BasePage");
const { PATHS } = require("../support/config");

/**
 * The homepage ROI calculator: inputs, the live demo, and every derived output.
 * Locators are named for what they mean, not how they're found, so a spec reads
 * like a sentence and a DOM change only touches this file.
 */
class HomePage extends BasePage {
  /** @param {import('@playwright/test').Page} page */
  constructor(page) {
    super(page);

    // Hero / simulated demo
    this.heroHeading = page.getByRole("heading", { level: 1 });
    this.runner = page.locator("#runner");
    this.runnerCounter = page.locator("#runner-counter");
    this.runnerTimer = page.locator("#runner-timer");
    this.simulatedBadge = page.locator(".sim-badge");
    this.muteButton = page.getByRole("button", { name: "Toggle pass chime" });

    // Inputs (labelled controls → getByLabel, the accessible way a user finds them)
    this.testCasesInput = page.getByLabel("Test cases");
    this.engineersInput = page.getByLabel("QA engineers");
    this.automationSlider = page.locator("#in-pct");
    this.automationValue = page.locator("#pct-val");
    this.workloadInput = page.locator("#in-workload");

    // Derived outputs
    this.savedHours = page.locator("#res-hours");
    this.savedCost = page.locator("#res-cost");
    this.capacityEquiv = page.locator("#res-equiv");
    this.derivedAlt = page.locator("#derived-alt");
    this.closingHours = page.locator("#closing-hours");

    // Break-even chart + callout + tooltip
    this.breakEvenSection = page.locator("#break-even");
    this.breakEvenCallout = page.locator("#be-callout");
    this.chart = page.locator("#be-chart");
    this.chartLines = this.chart.locator("polyline.be-line");
    this.chartCrossover = this.chart.locator("circle.be-cross");
    this.chartTooltip = page.locator("#be-tip");

    // Comparison bento + manual-vs-automated race + live ticker
    this.bentoCards = page.locator(".bento-card");
    this.raceTrack = page.locator("#race-track");
    this.raceCaption = page.locator("#race-caption");
    this.autoLaneStatus = page.locator("#auto-lane-status");
    this.manualBar = page.locator("#manual-bar");
    this.tickerAuto = page.locator("#tick-auto");
    this.manualCasesStat = page.locator("#manual-timeline .stat-cases");

    // Hero eyebrow (slogan as a code comment) + builder bridge strip
    this.heroEyebrow = page.locator(".hero .eyebrow");
    this.wrightAccent = this.heroEyebrow.locator(".sc-wright");
    this.builder = page.locator("#builder");
    this.builderStats = this.builder.locator(".builder-stats");

    // Scroll-driven timeline + pipeline (exercised by the @motion project)
    this.manualTimeline = page.locator("#manual-timeline");
    this.timelineSteps = page.locator(".timeline-step");
    this.pipeAnnotation = page.locator("#pipe-annotation");
  }

  /** A builder-strip link to another page, by its href target. */
  builderLink(hrefTarget) {
    return this.builder.locator(`.builder-links a[href='${hrefTarget}']`);
  }

  /** Scroll a pipeline sentinel to viewport center to drive its stage active. */
  async scrollPipelineTo(stage) {
    await this.page
      .locator(`.pipe-sentinel[data-stage="${stage}"]`)
      .evaluate((el) => el.scrollIntoView({ block: "center" }));
  }

  pipeStage(stage) {
    return this.page.locator(`.pipe-stage[data-stage="${stage}"]`);
  }

  async open() {
    await this.goto(PATHS.home);
  }

  // --- input actions (each names the intent, not the mechanics) ---

  async setTestCases(count) {
    await this.testCasesInput.fill(String(count));
  }

  async setEngineers(count) {
    await this.engineersInput.fill(String(count));
  }

  async setAutomationPct(pct) {
    await this.automationSlider.fill(String(pct));
  }

  /** The workload toggle keeps `regression hours` and `min per test` in sync. */
  workloadModeButton(mode) {
    return this.page.locator(`.wl-btn[data-mode='${mode}']`);
  }

  async switchWorkloadMode(mode) {
    await this.workloadModeButton(mode).click();
  }

  async setWorkload(value) {
    await this.workloadInput.fill(String(value));
  }
}

module.exports = { HomePage };
