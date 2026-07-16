// @ts-check
/**
 * Single source of truth for everything tunable in the suite.
 * Change an input or an expected figure here and the whole suite follows —
 * no hunting through spec files.
 */

/** Routes under test (relative to `baseURL` in playwright.config.js). */
const PATHS = {
  home: "/",
  work: "/work.html",
  about: "/about.html",
};

/**
 * The ROI model's default inputs and the exact outputs they produce.
 * The derivation lives next to the numbers so a reviewer can re-check the math:
 *   manualHrs/release = testCases * minutesPerTest / 60          = 500 * 2 / 60        = 16.667
 *   annualManualHrs   = manualHrs/release * releasesPerMonth * 12 = 16.667 * 4 * 12     = 800
 *   savedHrs          = annualManualHrs * (automation% - maint%)  = 800 * (0.80 - 0.17) = 504
 *   savedCost         = savedHrs * hourlyRate                     = 504 * 50            = $25,200
 *   upfront           = (framework + testCases*auto%*scriptHrs) * rate = (80 + 500*0.8*0.5)*50 = $14,000
 *   savings/release   = manualHrs/release * rate * (auto% - maint%)    = 16.667 * 50 * 0.63    ≈ $525
 *   break-even        = ceil(upfront / savings-per-release) = ceil(14000 / 525) = release 27 (≈6.8 mo at 4/mo)
 */
const MODEL = {
  maintenanceShare: 0.17,
  defaults: {
    testCases: 500,
    engineers: 3,
    releasesPerMonth: 4,
    minutesPerTest: 2,
    automationPct: 80,
    hourlyRate: 50,
  },
  expected: {
    runnerPassCount: "500 / 500 passed",
    heroHeadline: "90 hours",
    savedHours: "504",
    savedCost: "$25,200",
    capacityEquiv: "63 workdays",
    capacityShare: "8%",
    teamLabel: "3-engineer",
    buildWeeks: "3.1 weeks",
    breakEvenRelease: "release 27",
    breakEvenMonths: "6.8 month",
    perReleaseSavings: "$525",
    raceSpeedup: "~33× faster",
  },
};

/** Data-driven: a bigger suite spreads the fixed framework cost, so it breaks even sooner. */
const BREAK_EVEN_BY_SUITE_SIZE = [
  { label: "default 500-case suite", testCases: 500, expectedRelease: "release 27" },
  { label: "10× (5,000-case) suite", testCases: 5000, expectedRelease: "release 20" },
];

/** Data-driven: savedHrs = annualManualHrs (800) * (automation% − maintenance%). */
const SAVED_HOURS_BY_AUTOMATION = [
  { automationPct: 60, expectedSavedHours: "344" },
  { automationPct: 80, expectedSavedHours: "504" },
];

/** Automation shares to sweep when proving the crossover is always present. */
const AUTOMATION_SWEEP = ["40", "80", "95"];

/** Non-default viewports used by the visual project. */
const VIEWPORTS = {
  mobile: { width: 390, height: 844 },
};

/** Per-page SEO expectations (canonical URL keyed by the same names as PATHS). */
const SEO = {
  home: { canonical: "https://automationwright.com/" },
  work: { canonical: "https://automationwright.com/work.html" },
  about: { canonical: "https://automationwright.com/about.html" },
};

/** Performance budget for the (fully static, zero-dependency) homepage. */
const PERF = {
  maxRequests: 6, // html + css + js, and little else — catches accidental bloat or a new tracker
  maxLoadMs: 3000, // generous enough for CI browsers; still fails on a real regression
};

module.exports = {
  PATHS,
  MODEL,
  BREAK_EVEN_BY_SUITE_SIZE,
  SAVED_HOURS_BY_AUTOMATION,
  AUTOMATION_SWEEP,
  VIEWPORTS,
  SEO,
  PERF,
};
