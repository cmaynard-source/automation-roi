// @ts-check
const { test, expect } = require("@playwright/test");
const { PATHS, SEO, PERF } = require("./support/config");

test.describe("quality gates", () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
  });

  for (const [name, path] of Object.entries(PATHS)) {
    test(`${name} page loads with no console or page errors`, async ({ page }) => {
      /** @type {string[]} */
      const problems = [];
      page.on("console", (m) => m.type() === "error" && problems.push(`console: ${m.text()}`));
      page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
      await page.goto(path);
      await page.waitForLoadState("load");
      expect(problems, problems.join("\n")).toEqual([]);
    });

    test(`${name} page exposes core SEO metadata`, async ({ page }) => {
      await page.goto(path);
      await expect(page).toHaveTitle(/.+/); // non-empty title
      await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", /.{20,}/);
      await expect(page.locator('meta[property="og:image"]')).toHaveCount(1);
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", SEO[name].canonical);
    });
  }

  test("homepage stays within its performance budget", async ({ page }) => {
    /** @type {string[]} */
    const requests = [];
    page.on("request", (r) => requests.push(r.url()));
    await page.goto(PATHS.home);
    await page.waitForLoadState("load");

    expect(requests.length, `requests:\n${requests.join("\n")}`).toBeLessThanOrEqual(PERF.maxRequests);

    const loadMs = await page.evaluate(() => {
      const nav = performance.getEntriesByType("navigation")[0];
      return nav ? nav.duration : 0;
    });
    expect(loadMs).toBeLessThan(PERF.maxLoadMs);
  });
});
