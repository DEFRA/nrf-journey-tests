import { Page } from './page.js'

class SsclFileExchangePage extends Page {
  open() {
    return super.open('/sscl-file-exchange')
  }

  get sendButton() {
    return this.page.getByRole('button', { name: 'Send SSCL test file' })
  }

  get banner() {
    return this.page.getByRole('alert')
  }

  get successBanner() {
    return this.page.getByRole('alert', { name: 'Success' })
  }

  // The page answers only once the exchange is done, so the click doesn't wait
  // for it: the wait for the banner does.
  async send() {
    await this.sendButton.click({ noWaitAfter: true })
  }
}

export { SsclFileExchangePage }
