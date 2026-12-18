import assert from 'node:assert/strict'
import { Page } from './page.js'

class AdminEdpCapacityPage extends Page {
  /**
   * Sets every EDP's capacity, from the admin's EDP capacity page.
   * @param {object} params
   * @param {number} params.capacity
   * @param {Map<string, number>} [params.previousCapacities] - filled in with
   * each EDP's capacity before the change, by the path of its change page, as
   * each one is saved, so those changed before a failure can still be restored
   */
  async setEveryEdpCapacity({ capacity, previousCapacities = new Map() }) {
    await this.open('/edp-capacity')
    const changePaths = await this.page
      .getByRole('link', { name: /^Change\s*the capacity of / })
      .evaluateAll((links) => links.map((link) => link.getAttribute('href')))
    for (const changePath of changePaths) {
      const previousCapacity = await this.#setCapacity({ changePath, capacity })
      previousCapacities.set(changePath, previousCapacity)
    }
  }

  /**
   * Gives each EDP back the capacity it had before setEveryEdpCapacity.
   * @param {Map<string, number>} capacities - by the path of its change page
   */
  async restoreCapacities(capacities) {
    for (const [changePath, capacity] of capacities) {
      await this.#setCapacity({ changePath, capacity })
    }
  }

  /**
   * @param {{ changePath: string, capacity: number }} params
   * @returns {Promise<number>} the EDP's capacity before the change
   */
  async #setCapacity({ changePath, capacity }) {
    await this.open(changePath)
    const input = this.page.getByLabel(/Change the capacity of /)
    const previousCapacity = Number(await input.inputValue())
    await input.fill(String(capacity))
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
    return previousCapacity
  }
}

export { AdminEdpCapacityPage }
