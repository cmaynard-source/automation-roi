// @ts-check
const { test, expect } = require("./support/fixtures");
const AxeBuilder = require("@axe-core/playwright").default;
const { PATHS } = require("./support/config");

test.describe("accessibility", () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
  });

  // Automated WCAG 2.0/2.1 A + AA scan on every page.
  for (const [name, path] of Object.entries(PATHS)) {
    test(`${name} page has no WCAG A/AA violations`, async ({ page }) => {
      await page.goto(path);
      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();
      // Message lists each rule id so a failure is actionable, not a bare array diff.
      const summary = results.violations.map((v) => `${v.id} (${v.impact})`).join(", ");
      expect(results.violations, summary).toEqual([]);
    });
  }

  test("primary controls are operable by keyboard", async ({ page, homePage }) => {
    await homePage.open();
    await homePage.muteButton.focus();
    await expect(homePage.muteButton).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(homePage.muteButton).toHaveAttribute("aria-pressed", "true");
  });

  test("site nav exposes the expected accessible structure", async ({ sitePage }) => {
    await sitePage.goto(PATHS.home);
    await expect(sitePage.nav).toMatchAriaSnapshot(`
      - navigation "Site":
        - link "work"
        - link "about"
    `);
  });
});
