import { Page } from './page.js'

// The cookie the page sets when analytics is switched off on it
const DISABLE_ANALYTICS_COOKIE = 'disable_analytics_audit'

class AnalyticsInternalPage extends Page {
  open() {
    return this.page.goto(`${this.baseUrl}/analytics-internal`, {
      waitUntil: 'domcontentloaded'
    })
  }

  async disableAnalytics() {
    await this.page.getByRole('radio', { name: 'No' }).click()
    await this.page.getByRole('button', { name: 'Save' }).click()
  }

  /**
   * Switches analytics off without visiting the page, for a scenario that
   * cannot reach it.
   */
  async disableAnalyticsWithCookie() {
    await this.page
      .context()
      .addCookies([
        { name: DISABLE_ANALYTICS_COOKIE, value: '1', url: this.baseUrl }
      ])
  }
}

export { AnalyticsInternalPage }
