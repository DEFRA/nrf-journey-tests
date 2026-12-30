import { Page } from './page.js'
import { waitForVisible } from '../support/wait-for-visible.js'

/**
 * The request behind a change to the list.
 * @typedef {object} PrivateBetaRequest
 * @property {string} requestor Name of the person who asked for the change
 * @property {string} jiraTicket Jira ticket of the request
 */

class AdminPrivateBetaUsersPage extends Page {
  open() {
    return super.open('/private-beta-users')
  }

  async openAndWait() {
    await this.open()
    await this.waitForList()
  }

  userRow(email) {
    return this.page.locator('table tbody tr').filter({ hasText: email })
  }

  /**
   * Adds a user and waits for the list they then appear on.
   *
   * @param {PrivateBetaRequest & { email: string }} user
   */
  async addUser(user) {
    await this.waitForList()
    await this.page
      .getByRole('button', { name: 'Add a private beta user' })
      .click()
    await waitForVisible(
      this.page,
      this.pageHeading.filter({ hasText: 'Add a private beta user' }),
      'the add private beta user heading'
    )
    await this.page.getByLabel('Email address').fill(user.email)
    await this.fillRequest(user)
    await this.page.getByRole('button', { name: 'Add', exact: true }).click()
    await this.waitForList()
  }

  /**
   * Adds a user unless they are already on the list. Runs that add the same
   * user at once all end with the user listed: a run told the address is
   * already on the list is sent back to the list too.
   *
   * @param {PrivateBetaRequest & { email: string }} user
   * @returns {Promise<boolean>} Whether the user is on the list afterwards
   */
  async ensureUser(user) {
    await this.openAndWait()
    if (await this.hasUser(user.email)) {
      return true
    }
    await this.addUser(user)
    return this.hasUser(user.email)
  }

  /**
   * Removes a user and waits for the list they then disappear from.
   *
   * @param {PrivateBetaRequest & { email: string }} user
   */
  async removeUser(user) {
    await this.waitForList()
    await this.userRow(user.email)
      .getByRole('link', { name: /^Remove/ })
      .click()
    await waitForVisible(
      this.page,
      this.pageHeading.filter({ hasText: 'Remove this private beta user?' }),
      'the remove private beta user heading'
    )
    await this.fillRequest(user)
    await this.page
      .getByRole('button', { name: 'Yes, remove this private beta user' })
      .click()
    await this.waitForList()
  }

  /** @param {PrivateBetaRequest} request */
  async fillRequest(request) {
    await this.page
      .getByLabel('Requester', { exact: true })
      .fill(request.requestor)
    await this.page
      .getByLabel('Jira ticket', { exact: true })
      .fill(request.jiraTicket)
  }

  /**
   * What the list shows for one user.
   *
   * @param {string} email
   * @returns {Promise<string[]>} The trimmed text of each cell in the user's row
   */
  async userRowCells(email) {
    const row = this.userRow(email)
    await waitForVisible(this.page, row, `the row for ${email}`)
    return row
      .locator('td')
      .evaluateAll((cells) => cells.map((cell) => cell.textContent.trim()))
  }

  /**
   * @param {string} email
   * @returns {Promise<boolean>} Whether the list has a row for the user
   */
  async hasUser(email) {
    await this.waitForList()
    return (await this.userRow(email).count()) > 0
  }

  async waitForList() {
    await waitForVisible(
      this.page,
      this.pageHeading.filter({ hasText: 'Private beta users' }),
      'the private beta users heading'
    )
  }
}

export { AdminPrivateBetaUsersPage }
