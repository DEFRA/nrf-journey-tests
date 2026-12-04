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
}

export { AdminQuotePage }
