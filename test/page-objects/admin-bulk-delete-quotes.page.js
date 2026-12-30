import { Page } from './page.js'

class AdminBulkDeleteQuotesPage extends Page {
  async deleteQuotes(references) {
    const query = new URLSearchParams(
      references.map((reference) => ['references', reference])
    )
    await super.open(`/quotes/delete?${query}`)
    // With none of them left to delete, such as when the scenario deleted its
    // own quote, the admin frontend goes back to the quotes list instead
    const notification = new URL(this.page.url()).searchParams.get(
      'notification'
    )
    if (notification === 'quotes-bulk-none-selected') return
    await this.page
      .getByRole('button', { name: /^Yes, delete \d+ quotes?$/ })
      .click()
    await this.page.waitForURL(/notification=quotes-deleted/)
  }
}

export { AdminBulkDeleteQuotesPage }
