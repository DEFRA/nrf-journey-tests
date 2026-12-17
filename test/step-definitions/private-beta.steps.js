import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { Given, Then, When } from '@cucumber/cucumber'
import { waitForVisible } from '../support/wait-for-visible.js'
import { clickContinue } from '../support/click-continue.js'
import { whenAdminSignInIsOff } from '../support/when-admin-sign-in-is-off.js'

/** @typedef {import('../support/world.js').PlaywrightWorld} PlaywrightWorld */

const NO_ADDRESS_ADDED =
  'No email address was added to the private beta users earlier in this scenario'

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
