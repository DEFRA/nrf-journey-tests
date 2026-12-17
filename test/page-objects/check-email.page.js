import { Page } from './page.js'

// "You have updated your email address": asked when the signed-in Defra ID
// account's email address differs from the one on the quote
class CheckEmailPage extends Page {
  open() {
    return super.open('/request-to-use/check-email')
  }

  get hint() {
    return this.page.getByText(
      'You are using a different email address from the one you used when you got your quote.'
    )
  }

  // The first option names the email address the user signed in with
  continueWithEmailOption(email) {
    return this.page.getByRole('radio', { name: `Continue with ${email}` })
  }

  get signInAgainOption() {
    return this.page.getByRole('radio', {
      name: 'Sign in again with a different email address'
    })
  }

  // Exact: the phase banner's "give your feedback" link contains "back"
  get backLink() {
    return this.page.getByRole('link', { name: 'Back', exact: true })
  }

  get signOutButton() {
    return this.page.getByRole('button', { name: 'Sign out', exact: true })
  }
}

export { CheckEmailPage }
