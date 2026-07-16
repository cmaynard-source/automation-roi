// @ts-check
const { defineConfig } = require("@playwright/test");

module.exports = defineConfig({
  testDir: "./tests",
  fullyParallel: true,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: "http://localhost:4173",
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },
  webServer: {
    command: "python -m http.server 4173 --directory site",
    url: "http://localhost:4173",
    reuseExistingServer: !process.env.CI,
    timeout: 15000,
  },
  projects: [
    {
      name: "logic-reduced-motion",
      use: { reducedMotion: "reduce", viewport: { width: 1440, height: 900 } },
      grepInvert: /@motion|@visual/,
    },
    {
      name: "motion",
      use: { viewport: { width: 1440, height: 900 } },
      grep: /@motion/,
    },
    {
      name: "visual",
      use: { viewport: { width: 1440, height: 900 } },
      grep: /@visual/,
    },
  ],
});
