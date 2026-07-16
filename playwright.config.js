// @ts-check
const { defineConfig } = require("@playwright/test");

const isCI = !!process.env.CI;
const DESKTOP = { width: 1440, height: 900 };

module.exports = defineConfig({
  testDir: "./tests",
  fullyParallel: true,
  forbidOnly: isCI, // a stray test.only fails the CI build instead of silently shrinking the run
  retries: isCI ? 2 : 0, // retries are flake detectors in CI; a retry-pass is a defect to log, not a green light
  reporter: [
    ["list"],
    // Machine-readable results feed the release-report generator (scripts/generate-release-report.js).
    ["json", { outputFile: "test-results/results.json" }],
    // Full interactive report (with traces) as a CI artifact.
    ...(isCI ? [["html", { open: "never" }]] : []),
  ],
  use: {
    baseURL: "http://localhost:4173",
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
  webServer: {
    command: "python -m http.server 4173 --directory site",
    url: "http://localhost:4173",
    reuseExistingServer: !isCI,
    timeout: 15000,
  },
  projects: [
    // Full functional + accessibility + quality suite (Chromium), animations frozen for determinism.
    { name: "logic-reduced-motion", use: { viewport: DESKTOP }, grepInvert: /@motion|@visual/ },
    // Real animation timing.
    { name: "motion", use: { viewport: DESKTOP }, grep: /@motion/ },
    // Screenshot capture for manual review.
    { name: "visual", use: { viewport: DESKTOP }, grep: /@visual/ },
    // Cross-browser smoke of the critical path only (keeps the matrix fast).
    { name: "smoke-firefox", use: { browserName: "firefox", viewport: DESKTOP }, grep: /@smoke/ },
    { name: "smoke-webkit", use: { browserName: "webkit", viewport: DESKTOP }, grep: /@smoke/ },
  ],
});
