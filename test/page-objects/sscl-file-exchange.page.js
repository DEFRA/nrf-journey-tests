import { Page } from './page.js'

// The admin app's SSCL file exchange page, which sends a test file to SSCL
// through the backend.
class SsclFileExchangePage extends Page {
  open() {
    return super.open('/sscl-file-exchange')
  }

  get sendButton() {
    return this.page.getByRole('button', { name: 'Send SSCL test file' })
  }

  // The success banner only, so an error banner is not read as the result.
  get successBanner() {
    return this.page.getByRole('alert', { name: 'Success' })
  }

  async send() {
    await this.sendButton.click()
  }
}

export { SsclFileExchangePage }
