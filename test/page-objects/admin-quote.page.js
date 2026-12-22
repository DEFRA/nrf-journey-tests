import { Page } from './page.js'
import { waitForVisible } from '../support/wait-for-visible.js'

class AdminQuotePage extends Page {
  open(reference) {
    return super.open(`/quote/${reference}`)
  }

  async openAndWait(reference) {
    await this.open(reference)
    await waitForVisible(
      this.page,
      this.pageHeading.filter({ hasText: `Quote ${reference}` }),
      'the admin quote heading'
    )
  }

  tab(name) {
    return this.page.getByRole('tab', { name })
  }

  get levyHistoryTable() {
    return this.page.getByRole('table', { name: 'Levy calculation history' })
  }

  // The body rows of the levy calculation history table, newest first
  get levyHistoryRows() {
    return this.levyHistoryTable.locator('tbody tr')
  }

  /**
   * The levy history rows, newest first, each keyed by its column headings so
   * a change to the column order cannot make a check read the wrong column.
   * @returns {Promise<Record<string, string>[]>} e.g. [{ Journey: 'Quote journey', Units: '10', ... }]
   */
  async levyHistory() {
    const headings = await this.levyHistoryTable
      .locator('thead th')
      .allTextContents()
    const rows = []
    for (const row of await this.levyHistoryRows.all()) {
      const cells = await row.locator('td, th').allTextContents()
      rows.push(
        Object.fromEntries(
          headings.map((heading, index) => [
            heading.trim(),
            cells[index]?.trim()
          ])
        )
      )
    }
    return rows
  }
}

export { AdminQuotePage }
