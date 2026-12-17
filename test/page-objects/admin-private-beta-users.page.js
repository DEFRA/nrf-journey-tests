import { Page } from './page.js'
import { waitForVisible } from '../support/wait-for-visible.js'

class AdminPrivateBetaUsersPage extends Page {
  open() {
    return super.open('/private-beta-users')
  }

  async openAndWait() {
    await this.open()
    await waitForVisible(
      this.page,
      this.pageHeading.filter({ hasText: 'Private beta users' }),
      'the private beta users heading'
    )
  }

  /** The row of the user with the given email address */
  userRow(email) {
    return this.page.locator('table tbody tr').filter({ hasText: email })
  }

  /**
   * Adds a user and waits for the list they then appear on.
   *
   * @param {{ email: string, requestor: string, jiraTicket: string }} user
   */
  async addUser(user) {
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
   * Removes a user and waits for the list they then disappear from.
   *
   * @param {string} email
   * @param {{ requestor: string, jiraTicket: string }} request
   */
  async removeUser(email, request) {
    await this.userRow(email)
      .getByRole('link', { name: /^Remove/ })
      .click()
    await waitForVisible(
      this.page,
      this.pageHeading.filter({ hasText: 'Remove this private beta user?' }),
      'the remove private beta user heading'
    )
    await this.fillRequest(request)
    await this.page
      .getByRole('button', { name: 'Yes, remove this private beta user' })
      .click()
    await this.waitForList()
  }

  async fillRequest({ requestor, jiraTicket }) {
    await this.page.getByLabel('Requester', { exact: true }).fill(requestor)
    await this.page.getByLabel('Jira ticket', { exact: true }).fill(jiraTicket)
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
