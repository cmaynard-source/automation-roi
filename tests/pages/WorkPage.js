// @ts-check
const { BasePage } = require("./BasePage");
const { PATHS } = require("../support/config");

/** The Work page: three case studies, each with a problem/build/result and a stack. */
class WorkPage extends BasePage {
  /** @param {import('@playwright/test').Page} page */
  constructor(page) {
    super(page);
    this.caseStudyHeadings = page.locator(".case-study h2");
    this.pipelineNodes = page.locator("#ai-pipeline .flow-node");
    this.caseStudyIds = ["#ai-pipeline", "#migration", "#this-site"];
  }

  async open() {
    await this.goto(PATHS.work);
  }

  /** First "problem" label within a given case study. */
  problemLabel(caseId) {
    return this.page.locator(`${caseId} .cs-label`).first();
  }

  /** First stack chip within a given case study. */
  firstChip(caseId) {
    return this.page.locator(`${caseId} .chip`).first();
  }

  caseStudy(caseId) {
    return this.page.locator(caseId);
  }
}

module.exports = { WorkPage };
