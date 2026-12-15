import { Given, When } from '@cucumber/cucumber'
import { waitForVisible } from '../support/wait-for-visible.js'
import { clickContinue } from '../support/click-continue.js'

/** @typedef {import('../support/world.js').PlaywrightWorld} PlaywrightWorld */

Given(
  'I am on the private beta access page',
  /** @this {PlaywrightWorld} */
  async function () {
    await this.pageObjects.privateBetaSignupPage.open()
  }
)

When(
  'I enter {string} as my email address to access the service',
  /** @this {PlaywrightWorld} */
  async function (email) {
    await waitForVisible(
      this.page,
      this.pageObjects.privateBetaSignupPage.pageHeading,
      'the private beta access page heading'
    )
    await this.pageObjects.privateBetaSignupPage.fillEmail(email)
    await clickContinue(this.page)
  }
)
