import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { Given, Then, When } from '@cucumber/cucumber'
import { waitForVisible } from '../support/wait-for-visible.js'
import { clickContinue } from '../support/click-continue.js'
import { whenAdminSignInIsOff } from '../support/when-admin-sign-in-is-off.js'
import { openPage, waitForAccessPage } from '../support/private-beta-access.js'

/** @typedef {import('../support/world.js').PlaywrightWorld} PlaywrightWorld */

const NO_ADDRESS_ADDED =
  'No email address was added to the private beta users earlier in this scenario'

// The browser's private beta access cookie, as the service sets it
const ACCESS_COOKIE_NAME = 'private-beta-access'

/**
 * Enters an email address on the private beta access page, which must be showing.
 * @this {PlaywrightWorld}
 * @param {string} email
 */
async function enterEmailAddress(email) {
  const { privateBetaSignupPage } = this.pageObjects
  await waitForVisible(
    this.page,
    privateBetaSignupPage.pageHeading,
    'the private beta access page heading'
  )
  await privateBetaSignupPage.fillEmail(email)
  await clickContinue(this.page)
}

/**
 * Asserts that the browser is on the private beta access page.
 * @this {PlaywrightWorld}
 */
async function onAccessPage() {
  assert.ok(
    await waitForAccessPage(this),
    `Expected to be on the private beta access page, but was on ${this.page.url()}`
  )
}

Given(
  'I am on the private beta access page',
  /** @this {PlaywrightWorld} */
  async function () {
    await this.pageObjects.privateBetaSignupPage.open()
  }
)

Given(
  'I open the {string} page without private beta access',
  /** @this {PlaywrightWorld} */
  async function (path) {
    await openPage(this, path)
  }
)

When(
  'I open the {string} page',
  /** @this {PlaywrightWorld} */
  async function (path) {
    await openPage(this, path)
  }
)

When(
  'my private beta access runs out and I open the {string} page',
  /** @this {PlaywrightWorld} */
  async function (path) {
    // Access runs out after two hours without a request. Dropping the access
    // cookie puts the browser in the same state at once: it holds no access,
    // while its session and answers stay.
    await this.context.clearCookies({ name: ACCESS_COOKIE_NAME })
    await openPage(this, path)
  }
)

When(
  'I enter {string} as my email address to access the service',
  /** @this {PlaywrightWorld} */
  async function (email) {
    await enterEmailAddress.call(this, email)
  }
)

When(
  'I enter the new email address to access the service',
  /** @this {PlaywrightWorld} */
  async function () {
    assert.ok(this.privateBetaUserEmail, NO_ADDRESS_ADDED)
    await enterEmailAddress.call(this, this.privateBetaUserEmail)
  }
)

Then(
  'I should be on the private beta access page',
  /** @this {PlaywrightWorld} */
  async function () {
    await onAccessPage.call(this)
  }
)

Given(
  'I am on the private beta users list in the admin',
  /** @this {PlaywrightWorld} */
  async function () {
    await whenAdminSignInIsOff({
      world: this,
      run: async () => {
        await this.pageObjects.adminPrivateBetaUsersPage.openAndWait()
      }
    })
  }
)

When(
  'I add a new email address to the private beta users for a request by {string} in {string}',
  /** @this {PlaywrightWorld} */
  async function (requestor, jiraTicket) {
    // A new address each time: a run that fails before its removal must not
    // make the next run's addition a duplicate
    this.privateBetaUserEmail = `private-beta-${randomUUID()}@example.com`
    await whenAdminSignInIsOff({
      world: this,
      run: async () => {
        await this.pageObjects.adminPrivateBetaUsersPage.addUser({
          email: this.privateBetaUserEmail,
          requestor,
          jiraTicket
        })
      }
    })
  }
)

Then(
  'the new email address is on the private beta users list, requested by {string} for {string}',
  /** @this {PlaywrightWorld} */
  async function (requestor, jiraTicket) {
    assert.ok(this.privateBetaUserEmail, NO_ADDRESS_ADDED)
    await whenAdminSignInIsOff({
      world: this,
      run: async () => {
        const cells =
          await this.pageObjects.adminPrivateBetaUsersPage.userRowCells(
            this.privateBetaUserEmail
          )

        assert.deepEqual(
          cells.slice(0, 3),
          [
            this.privateBetaUserEmail,
            requestor,
            `${jiraTicket} (opens in new tab)`
          ],
          'Expected the row to show the email address, who requested it and the Jira ticket'
        )
        assert.match(
          cells[3],
          /.+ \(.+@.+\)/,
          'Expected the row to show the name and email address of who added the user'
        )
        assert.match(
          cells[4],
          /^\d{1,2} [A-Z][a-z]{2} \d{4} at \d{2}:\d{2}$/,
          'Expected the row to show when the user was added'
        )
      }
    })
  }
)

When(
  'I remove the new email address from the private beta users for a request by {string} in {string}',
  /** @this {PlaywrightWorld} */
  async function (requestor, jiraTicket) {
    assert.ok(this.privateBetaUserEmail, NO_ADDRESS_ADDED)
    await whenAdminSignInIsOff({
      world: this,
      run: async () => {
        await this.pageObjects.adminPrivateBetaUsersPage.removeUser({
          email: this.privateBetaUserEmail,
          requestor,
          jiraTicket
        })
      }
    })
  }
)

Then(
  'the new email address is not on the private beta users list',
  /** @this {PlaywrightWorld} */
  async function () {
    assert.ok(this.privateBetaUserEmail, NO_ADDRESS_ADDED)
    await whenAdminSignInIsOff({
      world: this,
      run: async () => {
        const onTheList =
          await this.pageObjects.adminPrivateBetaUsersPage.hasUser(
            this.privateBetaUserEmail
          )
        assert.equal(
          onTheList,
          false,
          `Expected ${this.privateBetaUserEmail} to have been removed from the list`
        )
      }
    })
  }
)
