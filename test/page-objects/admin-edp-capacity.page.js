import assert from 'node:assert/strict'
import { Page } from './page.js'

class AdminEdpCapacityPage extends Page {
  /**
   * Sets every EDP's capacity, from the admin's EDP capacity page.
   * @param {number} capacity
   */
  async setEveryEdpCapacity(capacity) {
    await super.open('/edp-capacity')
    const changePaths = await this.page
      .getByRole('link', { name: /^Change\s*the capacity of / })
      .evaluateAll((links) => links.map((link) => link.getAttribute('href')))
    for (const changePath of changePaths) {
      await super.open(changePath)
      await this.page
        .getByLabel(/Change the capacity of /)
        .fill(String(capacity))
      await this.page.getByRole('button', { name: 'Save' }).click()
      await this.page.waitForURL(/notification=/)
      const notification = new URL(this.page.url()).searchParams.get(
        'notification'
      )
      assert.equal(
        notification,
        'capacity-changed',
        `The admin did not change the capacity at ${changePath}`
      )
    }
  }
}

export { AdminEdpCapacityPage }
