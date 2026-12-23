import assert from 'node:assert/strict'
import { Page } from './page.js'

class AdminEdpCapacityPage extends Page {
  /**
   * Sets every EDP's capacity, from the admin's EDP capacity page.
   * @param {object} params
   * @param {number} params.capacity
   * @param {Map<string, number>} [params.previousCapacities] - filled in with
   * each EDP's capacity before the change, by the path of its change page,
   * before each one is saved, so any that may have changed before a failure
   * can still be restored
   */
  async setEveryEdpCapacity({ capacity, previousCapacities = new Map() }) {
    await this.open('/edp-capacity')
    const changePaths = await this.page
      .getByRole('link', { name: /^change\s*the capacity of /i })
      .evaluateAll((links) => links.map((link) => link.getAttribute('href')))
    assert.ok(
      changePaths.length > 0,
      'The admin EDP capacity page lists no EDPs to change'
    )
    for (const changePath of changePaths) {
      await this.#setCapacity({ changePath, capacity, previousCapacities })
    }
  }

  /**
   * Gives each EDP back the capacity it had before setEveryEdpCapacity. Tries
   * every EDP, then throws one error naming each that could not be restored.
   * @param {Map<string, number>} capacities - by the path of its change page
   */
  async restoreCapacities(capacities) {
    const failures = []
    for (const [changePath, capacity] of capacities) {
      try {
        await this.#setCapacity({ changePath, capacity })
      } catch (error) {
        failures.push(`${changePath} (${capacity}): ${error.message}`)
      }
    }
    if (failures.length) {
      throw new Error(failures.join('\n'))
    }
  }

  /**
   * @param {object} params
   * @param {string} params.changePath
   * @param {number} params.capacity
   * @param {Map<string, number>} [params.previousCapacities] - given the EDP's
   * capacity before Save is clicked
   */
  async #setCapacity({ changePath, capacity, previousCapacities }) {
    await this.open(changePath)
    const input = this.page.getByLabel(/Change the capacity of /)
    previousCapacities?.set(changePath, Number(await input.inputValue()))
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
  }
}

export { AdminEdpCapacityPage }
