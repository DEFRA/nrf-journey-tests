import assert from 'node:assert/strict'
import { Given, When, Then } from '@cucumber/cucumber'
import {
  chooseOrganisation,
  prepareDefraIdUser,
  signInToDefraId,
  signInWithNamedAccount,
  waitForDefraIdPage,
  waitForSignOutToFinish
} from '../support/defra-id/index.js'
import { waitForVisible } from '../support/wait-for-visible.js'
import { clickContinue } from '../support/click-continue.js'

/** @typedef {import('../support/world.js').PlaywrightWorld} PlaywrightWorld */

Given(
  'I have a Defra ID account as an {word}',
  { timeout: 30_000 },
  /** @this {PlaywrightWorld} */
  async function (userType) {
    await prepareDefraIdUser({ world: this, userType })
  }
)

// The service emails this account. In stub mode it then holds the real test
// account's email address, as in real mode, which Notify can deliver to once
// that address is allowed for its key. No other scenario may register that
// address on the stub while this one runs
Given(
  'I have a Defra ID account as an {word} that can be emailed',
  { timeout: 30_000 },
  /** @this {PlaywrightWorld} */
  async function (userType) {
    await prepareDefraIdUser({ world: this, userType, useRealEmail: true })
  }
)

Given(
  'I have another Defra ID account as an {word}',
  { timeout: 30_000 },
  /** @this {PlaywrightWorld} */
  async function (userType) {
    await prepareDefraIdUser({ world: this, userType, name: 'other' })
  }
)

// The quote is created with the shared test mailbox's address, which the stub
// account then holds, so the account matches it. No other scenario registers
// that address on the stub
Given(
  'I have a matching Defra ID account as an {word}',
  { timeout: 30_000 },
  /** @this {PlaywrightWorld} */
  async function (userType) {
    await prepareDefraIdUser({
      world: this,
      userType,
      useSeedEmail: true,
      name: 'matching'
    })
  }
)

When(
  'I sign in to Defra ID',
  { timeout: 120_000 },
  /** @this {PlaywrightWorld} */
  async function () {
    await signInToDefraId(this)
  }
)

When(
  'I sign in to Defra ID and am asked about my email address',
  { timeout: 120_000 },
  /** @this {PlaywrightWorld} */
  async function () {
    await signInToDefraId(this, { stopAtEmailCheck: true })
  }
)

When(
  'I sign in to Defra ID with my {word} account',
  { timeout: 120_000 },
  /** @this {PlaywrightWorld} */
  async function (name) {
    await signInWithNamedAccount(this, { name, stopAtEmailCheck: true })
  }
)

When(
  'I sign in to Defra ID with my {word} account and am shown the organisation picker',
  { timeout: 120_000 },
  /** @this {PlaywrightWorld} */
  async function (name) {
    await signInWithNamedAccount(this, { name, expectOrganisationPicker: true })
  }
)

When(
  'I sign in to Defra ID and am shown the organisation picker',
  { timeout: 120_000 },
  /** @this {PlaywrightWorld} */
  async function () {
    await signInToDefraId(this, { expectOrganisationPicker: true })
  }
)

When(
  'I choose {string} on the organisation picker',
  { timeout: 120_000 },
  /** @this {PlaywrightWorld} */
  async function (organisationName) {
    await chooseOrganisation(this, organisationName)
  }
)

When(
  'I choose to change who I am representing',
  { timeout: 120_000 },
  /** @this {PlaywrightWorld} */
  async function () {
    // The organisation picker step waits for Defra ID, which can be slow on a
    // deployed environment
    await this.pageObjects.enterAddressPage.changeWhoYouAreRepresentingLink.click()
  }
)

Given(
  'I am signed in to Defra ID as an {word}',
  { timeout: 120_000 },
  /** @this {PlaywrightWorld} */
  async function (userType) {
    await prepareDefraIdUser({ world: this, userType })
    await this.pageObjects.enterAddressPage.open()
    await signInToDefraId(this)
  }
)

Then(
  'I should be signed in and can enter my address',
  /** @this {PlaywrightWorld} */
  async function () {
    await expectEnterAddressPage({
      world: this,
      organisationName: this.defraIdUser.organisationName
    })
  }
)

Then(
  'I should be asked about my updated email address',
  /** @this {PlaywrightWorld} */
  async function () {
    await expectCheckEmailPage(this)
  }
)

Then(
  'nothing is selected on the updated email address page',
  /** @this {PlaywrightWorld} */
  async function () {
    const { checkEmailPage } = this.pageObjects
    assert.equal(
      await checkEmailPage
        .continueWithEmailOption(this.defraIdUser.email)
        .isChecked(),
      false,
      'the option to continue with this email address is selected'
    )
    assert.equal(
      await checkEmailPage.signInAgainOption.isChecked(),
      false,
      'the option to sign in again is selected'
    )
  }
)

Then(
  'the option to continue with this email address is already selected',
  /** @this {PlaywrightWorld} */
  async function () {
    assert.equal(
      await this.pageObjects.checkEmailPage
        .continueWithEmailOption(this.defraIdUser.email)
        .isChecked(),
      true,
      'the option to continue with this email address is not selected'
    )
  }
)

When(
  'I continue with this email address',
  { timeout: 60_000 },
  /** @this {PlaywrightWorld} */
  async function () {
    await this.pageObjects.checkEmailPage
      .continueWithEmailOption(this.defraIdUser.email)
      .check()
    await clickContinue(this.page)
    await this.page.waitForURL(
      (url) => url.pathname === '/request-to-use/enter-address'
    )
  }
)

When(
  'I choose to sign in again with a different email address',
  { timeout: 120_000 },
  /** @this {PlaywrightWorld} */
  async function () {
    await this.pageObjects.checkEmailPage.signInAgainOption.check()
    await clickContinue(this.page)
    // The service signs the user out of Defra ID, which returns them to a page
    // that needs a sign-in, so another account can be picked
    await waitForDefraIdPage(this.page)
  }
)

Then(
  'I should be signed in as {string} and can enter my address',
  /** @this {PlaywrightWorld} */
  async function (organisationName) {
    await expectEnterAddressPage({ world: this, organisationName })
  }
)

Then(
  'I should see the sign out link',
  /** @this {PlaywrightWorld} */
  async function () {
    await waitForVisible(
      this.page,
      this.pageObjects.enterAddressPage.signOutLink,
      'the sign out link'
    )
  }
)

When(
  'I sign out',
  { timeout: 60_000 },
  /** @this {PlaywrightWorld} */
  async function () {
    await this.pageObjects.enterAddressPage.signOutLink.click()
    await waitForSignOutToFinish(this.page)
  }
)

Then(
  'I should be signed out of the service and Defra ID',
  { timeout: 60_000 },
  /** @this {PlaywrightWorld} */
  async function () {
    await this.pageObjects.enterAddressPage.open()
    // A signed-out user is sent to Defra ID rather than to the page
    await waitForDefraIdPage(this.page)
  }
)

/**
 * Waits until the enter address page is showing for one of the Defra ID
 * user's organisation links.
 * @param {object} params
 * @param {PlaywrightWorld} params.world
 * @param {string} [params.organisationName] - the link signed in as; left out for an individual
 */
async function expectEnterAddressPage({ world, organisationName }) {
  const { page, pageObjects, defraIdUser } = world
  const links = [defraIdUser, ...(defraIdUser.otherRelationships ?? [])]
  const link = links.find((item) => item.organisationName === organisationName)
  assert(
    link,
    `"${organisationName}" is not one of the Defra ID user's organisation links`
  )
  const { relationshipRole } = link

  // The change alias of the enter address page serves the same form
  await page.waitForURL((url) =>
    [
      '/request-to-use/enter-address',
      '/request-to-use/change/enter-address'
    ].includes(url.pathname)
  )
  const headingText = !organisationName
    ? 'What is your address?'
    : relationshipRole === 'Agent'
      ? `What are the details for ${organisationName}?`
      : `What is the address for ${organisationName}?`
  const heading = page.locator('h1', { hasText: headingText })
  await waitForVisible(page, heading, 'the enter address heading')

  // The page says who a user with several organisation links chose to act
  // for, and offers to change it
  if (links.length > 1) {
    const { enterAddressPage } = pageObjects
    await waitForVisible(
      page,
      enterAddressPage.organisationHeading.filter({
        hasText: organisationName
      }),
      'the organisation the user is representing'
    )
    await waitForVisible(
      page,
      enterAddressPage.changeWhoYouAreRepresentingLink,
      'the link to change who they are representing'
    )
  }
}

/**
 * Waits until the page asking about the signed-in user's email address is
 * showing. The stub gives each account a random one and the real accounts have
 * their own, so the email address named in the first option comes from the
 * Defra ID user.
 * @param {PlaywrightWorld} world
 */
async function expectCheckEmailPage(world) {
  const { page, pageObjects, defraIdUser } = world
  const { checkEmailPage } = pageObjects
  await page.waitForURL((url) => url.pathname === '/request-to-use/check-email')
  await waitForVisible(
    page,
    checkEmailPage.pageHeading,
    'the updated email address heading'
  )
  assert.equal(
    (await checkEmailPage.pageHeading.textContent()).trim(),
    'You have updated your email address'
  )
  await waitForVisible(
    page,
    checkEmailPage.hint,
    'the hint about the different email address'
  )
  await waitForVisible(
    page,
    checkEmailPage.continueWithEmailOption(defraIdUser.email),
    'the option to continue with the signed-in email address'
  )
  await waitForVisible(
    page,
    checkEmailPage.signInAgainOption,
    'the option to sign in again'
  )
  // It comes straight after signing in, so it has no back link, and before
  // the enter address page, so it has no sign out link
  assert.equal(
    await checkEmailPage.backLink.count(),
    0,
    'the page has a back link'
  )
  assert.equal(
    await checkEmailPage.signOutLink.count(),
    0,
    'the page has a sign out link'
  )
}
