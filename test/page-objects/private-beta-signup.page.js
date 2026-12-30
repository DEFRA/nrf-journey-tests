import { Page } from './page.js'

export const ACCESS_PAGE_PATH = '/private-beta-signup'

class PrivateBetaSignupPage extends Page {
  get path() {
    return ACCESS_PAGE_PATH
  }

  open() {
    return super.open(ACCESS_PAGE_PATH)
  }

  get emailInput() {
    return this.page.getByLabel('Enter your email address')
  }

  // The error for an email address that is not on the invite list
  get refusal() {
    return this.page.getByRole('link', {
      name: /has not been invited to take part in our private beta/
    })
  }

  async fillEmail(email) {
    await this.emailInput.waitFor({ state: 'visible' })
    await this.emailInput.fill(email)
  }
}

export { PrivateBetaSignupPage }
