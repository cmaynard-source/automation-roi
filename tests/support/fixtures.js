// @ts-check
const base = require("@playwright/test");
const { BasePage } = require("../pages/BasePage");
const { HomePage } = require("../pages/HomePage");
const { WorkPage } = require("../pages/WorkPage");
const { AboutPage } = require("../pages/AboutPage");

/**
 * Page objects made available to every test as fixtures.
 * @typedef {object} PageObjects
 * @property {BasePage} sitePage
 * @property {HomePage} homePage
 * @property {WorkPage} workPage
 * @property {AboutPage} aboutPage
 */

/**
 * Custom fixtures hand each test its page objects, already bound to the page.
 * Fixtures compose and tear down cleanly — preferred over `beforeEach` chains.
 * Import `test`/`expect` from here instead of `@playwright/test`.
 *
 * @type {import('@playwright/test').TestType<
 *   import('@playwright/test').PlaywrightTestArgs & import('@playwright/test').PlaywrightTestOptions & PageObjects,
 *   import('@playwright/test').PlaywrightWorkerArgs & import('@playwright/test').PlaywrightWorkerOptions
 * >}
 */
const test = base.test.extend({
  sitePage: async ({ page }, use) => {
    await use(new BasePage(page));
  },
  homePage: async ({ page }, use) => {
    await use(new HomePage(page));
  },
  workPage: async ({ page }, use) => {
    await use(new WorkPage(page));
  },
  aboutPage: async ({ page }, use) => {
    await use(new AboutPage(page));
  },
});

module.exports = { test, expect: base.expect };
