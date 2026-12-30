import assert from 'node:assert/strict'
import { baseUrl, isLocalStack } from './base-url.js'
import { clickContinue } from './click-continue.js'
import { invitedEmail } from './invited-email.js'
import { waitForVisible } from './wait-for-visible.js'

// The browser's private beta access cookie, as the service sets it
const ACCESS_COOKIE_NAME = 'private-beta-access'

// Set once this worker has seen the invited address on the invite list, so
// that the access page is asked about it, and the admin visited, only until then
let invitedAddressIsListed = false

// A scenario tagged with it starts without access, to test the access page
export const WITHOUT_PRIVATE_BETA_ACCESS_TAG = '@without-private-beta-access'

// A scenario tagged with it uses the admin, such as to change the invite list
// or check a quote, which the suite can reach only where the admin's sign-in
// is switched off
export const ADMIN_SIGN_IN_OFF_TAG = '@admin-sign-in-off'

// What the admin records when the suite has to add its own invited address
const LIST_ENTRY = { requestor: 'Journey tests', jiraTicket: 'NRF2-1537' }

/** @typedef {import('./world.js').PlaywrightWorld} PlaywrightWorld */

/**
 * @param {{ pickle: import('@cucumber/cucumber').Pickle, tag: string }} params
 * @returns {boolean} whether the scenario carries the tag
 */
const hasTag = ({ pickle, tag }) => pickle.tags.some(({ name }) => name === tag)

/**
 * @param {import('@cucumber/cucumber').Pickle} pickle
 * @returns {boolean} whether the scenario starts without private beta access
 */
export const isWithoutPrivateBetaAccess = (pickle) =>
  hasTag({ pickle, tag: WITHOUT_PRIVATE_BETA_ACCESS_TAG })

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
  // Only the start page has the Start now button, so this settles when either page is showing
  await homePage.startNowButton
    .or(privateBetaSignupPage.refusal)
    .first()
    .waitFor()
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
  if (await enterInvitedEmail(world)) {
    await addInvitedAddressToList(world)
    // The admin visit moved the browser to another site, and the first entry
    // was refused, so the address is entered again to be given access
    assert.ok(
      !(await enterInvitedEmail(world)),
      `${invitedEmail} was added to the invite list but the access page still refused it`
    )
  }
  invitedAddressIsListed = true
}

/**
 * Adds the invited address to the invite list in the admin, which only a
 * local stack allows: elsewhere the list is the team's to manage, so a
 * missing address fails the scenario with the address to add.
 * @param {PlaywrightWorld} world
 */
async function addInvitedAddressToList(world) {
  assert.ok(
    isLocalStack,
    `${invitedEmail} is not on the private beta invite list of this environment. Add it in the admin, then run the journey tests again.`
  )
  const isListed = await world.pageObjects.adminPrivateBetaUsersPage.ensureUser(
    {
      email: invitedEmail,
      ...LIST_ENTRY
    }
  )
  assert.ok(
    isListed,
    `${invitedEmail} could not be added to the private beta invite list in the admin`
  )
}

/**
 * Leaves the browser without private beta access, as it is once access has
 * run out. Its session and answers stay.
 * @param {PlaywrightWorld} world
 */
export const dropPrivateBetaAccess = (world) =>
  world.context.clearCookies({ name: ACCESS_COOKIE_NAME })

/**
 * Prepares a scenario that starts without private beta access. The address
 * the scenario enters later has to be on the invite list already, and on a
 * fresh local stack no earlier scenario may have added it. So the list is
 * checked once per worker by entering the address, which adds it to a local
 * stack's list when it is missing, and the access that gives is then dropped.
 * @param {PlaywrightWorld} world
 */
export async function startWithoutPrivateBetaAccess(world) {
  if (!invitedAddressIsListed) {
    await givePrivateBetaAccess(world)
  }
  await dropPrivateBetaAccess(world)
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
 * @param {{ world: PlaywrightWorld, path: string }} params
 */
export const openPage = ({ world, path }) =>
  world.page.goto(`${baseUrl}${path}`)
