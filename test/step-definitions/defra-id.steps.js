import assert from 'node:assert/strict'
import { Given, When, Then } from '@cucumber/cucumber'
import {
  chooseOrganisation,
  prepareDefraIdUser,
  signInToDefraId
} from '../support/defra-id/index.js'
import { waitForVisible } from '../support/wait-for-visible.js'
import { baseUrl } from '../support/base-url.js'

/** @typedef {import('../support/world.js').PlaywrightWorld} PlaywrightWorld */

Given(
  'I have a Defra ID account as an {word}',
  { timeout: 30_000 },
  /** @this {PlaywrightWorld} */
  async function (userType) {
    await prepareDefraIdUser({ world: this, userType })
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
    // Defra ID returns to the service in stub mode, or its own page in real mode
    await this.page.waitForLoadState('load')
  }
)

Then(
  'I should be signed out of the service and Defra ID',
  { timeout: 60_000 },
  /** @this {PlaywrightWorld} */
  async function () {
    await this.pageObjects.enterAddressPage.open()
    const serviceOrigin = new URL(baseUrl).origin
    // A signed-out user is sent to Defra ID rather than to the page
    await this.page.waitForURL((url) => url.origin !== serviceOrigin, {
      timeout: 30_000
    })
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
