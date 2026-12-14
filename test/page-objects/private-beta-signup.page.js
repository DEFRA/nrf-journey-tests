import { Page } from './page.js'

class PrivateBetaSignupPage extends Page {
  open() {
    return super.open('/private-beta-signup')
  }

  get emailInput() {
    return this.page.getByLabel('Enter your email address')
  }

  async fillEmail(email) {
    await this.emailInput.waitFor({ state: 'visible' })
    await this.emailInput.fill(email)
  }
}

export { PrivateBetaSignupPage }
