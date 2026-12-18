import assert from 'node:assert/strict'
import { baseUrl, isLocalStack } from './base-url.js'
import { clickContinue } from './click-continue.js'
import { invitedEmail } from './invited-email.js'
import { waitForVisible } from './wait-for-visible.js'

export const ACCESS_PAGE_PATH = '/private-beta-signup'

// A scenario tagged with it starts without access, to test the access page
export const WITHOUT_PRIVATE_BETA_ACCESS_TAG = '@without-private-beta-access'

// A scenario tagged with it changes the invite list in the admin, which the
// suite can only do where the admin's sign-in is switched off
export const ADMIN_SIGN_IN_OFF_TAG = '@admin-sign-in-off'

// What the admin records when the suite has to add its own invited address
const LIST_ENTRY = { requestor: 'Journey tests', jiraTicket: 'NRF2-1537' }

/** @typedef {import('./world.js').PlaywrightWorld} PlaywrightWorld */

/**
 * @param {import('@cucumber/cucumber').Pickle} pickle
 * @param {string} tag
 * @returns {boolean}
 */
const hasTag = (pickle, tag) => pickle.tags.some(({ name }) => name === tag)

/**
 * @param {import('@cucumber/cucumber').Pickle} pickle
 * @returns {boolean} whether the scenario starts without private beta access
 */
export const isWithoutPrivateBetaAccess = (pickle) =>
  hasTag(pickle, WITHOUT_PRIVATE_BETA_ACCESS_TAG)

/**
 * Enters the invited email address on the access page.
 * @param {PlaywrightWorld} world
 * @returns {Promise<boolean>} whether the address was refused
 */
async function enterInvitedEmail(world) {
  const { privateBetaSignupPage, homePage } = world.pageObjects
  await privateBetaSignupPage.open()
  await privateBetaSignupPage.fillEmail(invitedEmail)
  await clickContinue(world.page)
  await homePage.pageHeading.or(privateBetaSignupPage.refusal).first().waitFor()
  return privateBetaSignupPage.refusal.isVisible()
}

/**
 * Gives the browser private beta access before a scenario, as a user who has
 * entered the invited email address.
 *
 * On the local stack, where the admin needs no sign-in, an address missing
 * from the invite list is added. Elsewhere the list is the team's to manage,
 * so a missing address fails the scenario with the address to add.
 * @param {PlaywrightWorld} world
 */
export async function givePrivateBetaAccess(world) {
  if (!(await enterInvitedEmail(world))) {
    return
  }

  assert.ok(
    isLocalStack,
    `${invitedEmail} is not on the private beta invite list of this environment. Add it in the admin, then run the journey tests again.`
  )
  await world.pageObjects.adminPrivateBetaUsersPage.ensureUser({
    email: invitedEmail,
    ...LIST_ENTRY
  })
  assert.ok(
    !(await enterInvitedEmail(world)),
    `${invitedEmail} could not be added to the private beta invite list in the admin`
  )
}

/**
 * @param {PlaywrightWorld} world
 * @returns {Promise<boolean>} whether the browser is on the private beta access page
 */
export async function waitForAccessPage(world) {
  const { privateBetaSignupPage } = world.pageObjects
  await waitForVisible(
    world.page,
    privateBetaSignupPage.pageHeading,
    'the private beta access page heading'
  )
  return new URL(world.page.url()).pathname === privateBetaSignupPage.path
}

/**
 * @param {PlaywrightWorld} world
 * @param {string} path
 */
export const openPage = (world, path) => world.page.goto(`${baseUrl}${path}`)
