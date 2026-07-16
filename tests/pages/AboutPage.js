// @ts-check
const { BasePage } = require("./BasePage");
const { PATHS } = require("../support/config");

/** The About page: identity, working principles, receipts, and a contact CTA. */
class AboutPage extends BasePage {
  /** @param {import('@playwright/test').Page} page */
  constructor(page) {
    super(page);
    this.heading = page.getByRole("heading", { level: 1 });
    this.photo = page.locator(".about-photo");
    this.principles = page.locator(".principles .practice");
    this.receipts = page.locator(".builder-stats li");
    this.closing = page.locator(".closing");
  }

  async open() {
    await this.goto(PATHS.about);
  }

  /** Natural width of the headshot — proves the image actually decoded, not just rendered. */
  async photoNaturalWidth() {
    return this.photo.evaluate((/** @type {HTMLImageElement} */ img) => img.naturalWidth);
  }
}

module.exports = { AboutPage };
