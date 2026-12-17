import { Page } from './page.js'

class EnterAddressPage extends Page {
  open() {
    return super.open('/request-to-use/enter-address')
  }

  get signOutButton() {
    return this.page.getByRole('button', { name: 'Sign out' })
  }

  // Who the signed-in user is acting for, shown only when Defra ID asked them
  // to choose between several organisation links
  get organisationHeading() {
    return this.page.getByRole('region', {
      name: 'Change who you are representing'
    })
  }

  get changeWhoYouAreRepresentingLink() {
    return this.page.getByRole('link', {
      name: /Change\s*who you are representing/
    })
  }

  get fullNameInput() {
    return this.page.getByLabel('Full name')
  }

  async fillAddressDetails() {
    await this.page.getByLabel('Address line 1').fill('1 Development Road')
    await this.page.getByLabel('Address line 2 (optional)').fill('Building 2')
    await this.page.getByLabel('Town or city').fill('Development')
    await this.page.getByLabel('County (optional)').fill('Devonshire')
    // Lower case with no spacing on purpose: the service should accept and
    // normalise it.
    await this.page.getByLabel('Postcode').fill('dv16rp')
  }

  async fillDeveloperDetails() {
    await this.fullNameInput.fill('Trevor Barker')
    await this.fillAddressDetails()
  }

  // Different values to fillAddressDetails, so a scenario can check the
  // review details page shows what an amended answer changed. The optional
  // lines are cleared to check blank lines are dropped.
  async fillChangedAddressDetails() {
    await this.page.getByLabel('Address line 1').fill('2 Amended Street')
    await this.page.getByLabel('Address line 2 (optional)').fill('')
    await this.page.getByLabel('Town or city').fill('Amended')
    await this.page.getByLabel('County (optional)').fill('')
    await this.page.getByLabel('Postcode').fill('AM3 9ND')
  }

  confirm() {
    return this.page.getByRole('button', { name: 'Confirm' }).click()
  }
}

export { EnterAddressPage }
