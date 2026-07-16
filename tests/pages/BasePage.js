// @ts-check
const { PATHS } = require("../support/config");

/**
 * Chrome shared by every page: the header brand, nav, footer slogan, and CTAs.
 * Page-specific objects extend this, so a locator that lives in the header is
 * defined once and inherited everywhere.
 */
class BasePage {
  /** @param {import('@playwright/test').Page} page */
  constructor(page) {
    this.page = page;

    // Prefer role/label locators; fall back to a stable class only for
    // decorative nodes (the brand SVG) that carry no accessible role.
    this.wordmark = page.locator(".wordmark");
    this.brandMark = page.locator(".site-header .brand-mark");
    this.nav = page.getByRole("navigation", { name: "Site" });
    this.slogan = page.locator("footer .slogan-comment");
    this.ctas = page.locator("a.cta");
  }

  /** A nav link by its visible text, scoped to the site nav (never global). */
  navLink(name) {
    return this.nav.getByRole("link", { name });
  }

  /** Navigate to a route. Pass a value from `PATHS`. */
  async goto(path = PATHS.home) {
    await this.page.goto(path);
  }
}

module.exports = { BasePage };
