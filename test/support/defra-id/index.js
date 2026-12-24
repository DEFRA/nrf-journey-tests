// The only module step definitions and hooks import for Defra ID sign-in. It
// picks the defra-id-stub or the real Defra ID from DEFRA_ID_MODE (default
// "real"); everything specific to one of them lives in its own subfolder.
import { adminBaseUrl, baseUrl } from '../base-url.js'
import { getDefraIdUser } from './users.js'
import { registerStubUser, expireStubUser } from './stub/api.js'
import { signInWithStub } from './stub/sign-in.js'
import { isAskedToSignIn, signInWithRealDefraId } from './real/sign-in.js'
import {
  deleteSharedSession,
  restoreSharedSession,
  saveSharedSession
} from './real/shared-session.js'
import { clickContinue } from '../click-continue.js'
import { SEED_EMAIL } from '../seed-quote.js'

const mode = process.env.DEFRA_ID_MODE || 'real'
if (mode !== 'real' && mode !== 'stub') {
  throw new Error(`DEFRA_ID_MODE must be "real" or "stub", got "${mode}"`)
}

export const isStubMode = mode === 'stub'

/** @typedef {import('../world.js').PlaywrightWorld} PlaywrightWorld */

/**
 * Options of the sign-in helpers.
 * @typedef {object} SignInOptions
 * @property {boolean} [expectOrganisationPicker] - the user has several organisation links, so the redirect back only happens once chooseOrganisation has been called
 * @property {boolean} [stopAtEmailCheck] - leave the browser on the page asking about a differing email address instead of answering it
 */

// Shared password of the non-prod test accounts (listed on the NRF "Test users
// (non-prod)" Confluence page). Not a secret.
const DEFAULT_USER_PASSWORD = 'P4ssw0rd!$'

const REQUEST_TO_USE_PREFIX = '/request-to-use/'
const CHECK_EMAIL_PATH = '/request-to-use/check-email'
const REDIRECT_TIMEOUT_MS = 60_000
const SIGNED_OUT_PATH = '/manage/start-page'
const SERVICE_SESSION_COOKIE = 'session'

const serviceUrl = new URL(baseUrl)
const SHARED_SESSION_LOCK = 'shared-defra-id-session'
// Cookies of any host but our own: Defra ID's, and One Login's behind it
const ownHosts = [serviceUrl.hostname, new URL(adminBaseUrl).hostname]
const DEFRA_ID_COOKIE_DOMAIN = new RegExp(
  `^(?!(${ownHosts.map(RegExp.escape).join('|')})$)`
)

/**
 * Prepares a Defra ID account for the scenario. It becomes `world.defraIdUser`,
 * the account the scenario signs in with, unless `name` is given: a named
 * account is kept aside for a scenario that signs in with more than one.
 * In stub mode it registers the user with the stub, so call it before the
 * browser navigates to the sign-in page (the stub lists users when it renders).
 * A real account has a fixed email address. The stub makes one up for each
 * account so parallel scenarios don't clash, unless `stubEmail` asks for a
 * fixed one, and then no other scenario may register the same address while
 * this one runs. On the stub a second registration with an email removes the
 * first, so the first scenario then signs in as a different Defra ID and
 * cannot sign in at all once the second has expired. And the service keys the
 * request to use user on the email address, so a second Defra ID signing in
 * with it takes the first one's user over.
 *
 * `stubEmail` applies in stub mode only; a real account always signs in on
 * its own address. `'real'` gives the stub account the real account's email
 * address, as real mode would, for a scenario the service emails the account
 * in: Notify delivers only to addresses allowed for its key. `'seed'` gives
 * it the shared test mailbox's address, so the account matches a quote created
 * with that address.
 * @param {object} options
 * @param {PlaywrightWorld} options.world
 * @param {import('./users.js').DefraIdUserType} options.userType
 * @param {'real' | 'seed'} [options.stubEmail]
 * @param {string} [options.name]
 */
export async function prepareDefraIdUser({ world, userType, stubEmail, name }) {
  const user = getDefraIdUser(userType)
  const realEmail = process.env[user.emailEnvVar] || user.realEmail
  let accountEmail = realEmail
  if (isStubMode) {
    let email
    if (stubEmail === 'real') {
      email = realEmail
    } else if (stubEmail === 'seed') {
      email = SEED_EMAIL
    }
    const stubUser = await registerStubUser(user, { email })
    world.stubUserIds = [...(world.stubUserIds ?? []), stubUser.userId]
    accountEmail = stubUser.email
  }
  const account = { ...user, email: accountEmail }

  if (name) {
    world.defraIdAccounts = { ...world.defraIdAccounts, [name]: account }
  } else {
    world.defraIdUser = account
  }
}

/**
 * Completes sign-in on the Defra ID page the browser has been redirected to,
 * then waits for the request to use page the service sends the browser back to.
 * A user whose Defra ID email address differs from the quote's is first asked
 * to confirm it: that page is answered with "Continue with this email address"
 * unless `stopAtEmailCheck` is passed. Pass `expectOrganisationPicker` for a
 * user with several organisation links: the redirect only happens once
 * chooseOrganisation has been called.
 * @param {PlaywrightWorld} world
 * @param {SignInOptions} [options]
 */
export async function signInToDefraId(
  world,
  { expectOrganisationPicker = false, stopAtEmailCheck = false } = {}
) {
  const { page, defraIdUser } = world
  if (!defraIdUser) {
    throw new Error('No Defra ID user: call prepareDefraIdUser first')
  }

  if (isStubMode) {
    await signInWithStub({ page, email: defraIdUser.email })
  } else {
    await signInWithRealDefraId({
      page,
      email: defraIdUser.email,
      password: process.env.DEFRA_ID_USER_PASSWORD || DEFAULT_USER_PASSWORD
    })
  }

  if (!expectOrganisationPicker) {
    await waitForRequestToUsePage(page, { stopAtEmailCheck })
  }
}

/**
 * Signs in as the employee, for a scenario that needs a signed-in user but
 * isn't testing sign-in. Real mode signs in once and shares that Defra ID
 * session with the rest of the run, because One Login blocks an IP address that
 * signs in too often. So end it with leaveSharedSession: signing out would end
 * it for every scenario.
 * @param {PlaywrightWorld} world
 */
export async function signInWithSharedSession(world) {
  await prepareDefraIdUser({ world, userType: 'employee' })
  if (isStubMode) {
    await world.pageObjects.enterAddressPage.open()
    await signInToDefraId(world)
    return
  }
  // One worker at a time, so the others wait for the first sign-in and use its
  // session rather than each signing in
  await navigator.locks.request(SHARED_SESSION_LOCK, () =>
    signInWithSavedSession(world)
  )
}

/** @param {PlaywrightWorld} world */
async function signInWithSavedSession(world) {
  const { page, context, pageObjects } = world
  const hasSession = await restoreSharedSession(context)
  await pageObjects.enterAddressPage.open()

  if (
    hasSession &&
    !(await isAskedToSignIn({ page, serviceOrigin: serviceUrl.origin }))
  ) {
    await waitForRequestToUsePage(page, { stopAtEmailCheck: false })
    return
  }

  await signInToDefraId(world)
  await saveSharedSession({ context, domain: DEFRA_ID_COOKIE_DOMAIN })
}

/**
 * Leaves the browser signed out of the service and Defra ID, with no journey
 * answers, but keeps the shared Defra ID session alive for other scenarios.
 * @param {PlaywrightWorld} world
 */
export async function leaveSharedSession({ context }) {
  await context.clearCookies({ name: SERVICE_SESSION_COOKIE })
  await context.clearCookies({ domain: DEFRA_ID_COOKIE_DOMAIN })
}

/**
 * Signs in, on the Defra ID sign-in page the browser is on, with an account
 * prepared under a name (see prepareDefraIdUser). It becomes the scenario's
 * Defra ID user.
 * @param {PlaywrightWorld} world
 * @param {{ name: string } & SignInOptions} params
 */
export async function signInWithNamedAccount(world, { name, ...options }) {
  const account = world.defraIdAccounts?.[name]
  if (!account) {
    throw new Error(`No Defra ID account named "${name}": prepare it first`)
  }

  world.defraIdUser = account
  await signInToDefraId(world, options)
}

/**
 * Chooses an organisation on the Defra ID organisation picker, then waits for
 * the request to use page the service sends the browser back to.
 * @param {PlaywrightWorld} world
 * @param {string} organisationName
 */
export async function chooseOrganisation(world, organisationName) {
  const { page } = world
  await page.getByRole('radio', { name: organisationName }).check()
  await page.getByRole('button', { name: 'Continue' }).click()
  await waitForRequestToUsePage(page, { stopAtEmailCheck: false })
}

async function waitForRequestToUsePage(page, { stopAtEmailCheck }) {
  // The OAuth callback is on the service's origin too, so wait for the page
  // it goes on to
  await page.waitForURL(
    (url) => url.pathname.startsWith(REQUEST_TO_USE_PREFIX),
    {
      timeout: REDIRECT_TIMEOUT_MS
    }
  )

  if (!stopAtEmailCheck) {
    await continueWithEmailIfAsked(page)
  }
}

async function continueWithEmailIfAsked(page) {
  if (new URL(page.url()).pathname !== CHECK_EMAIL_PATH) {
    return
  }

  await page.getByRole('radio', { name: /^Continue with / }).check()
  await clickContinue(page)
  await page.waitForURL(
    (url) =>
      url.pathname.startsWith(REQUEST_TO_USE_PREFIX) &&
      url.pathname !== CHECK_EMAIL_PATH,
    { timeout: REDIRECT_TIMEOUT_MS }
  )
}

/**
 * Waits until the browser has left the service for Defra ID, as it does to
 * sign in or when the service signs the user out.
 * @param {import('playwright').Page} page
 * @param {{ timeout?: number }} [options] - how long to wait, in ms
 */
export async function waitForDefraIdPage(
  page,
  { timeout = REDIRECT_TIMEOUT_MS } = {}
) {
  await page.waitForURL((url) => url.origin !== serviceUrl.origin, { timeout })
}

/**
 * Waits for a sign-out the browser has just started to finish. Defra ID (and
 * One Login behind it) only ends its session once its sign-out redirects have
 * all run and sent the browser back to the service. Navigating away earlier
 * leaves the user signed in at Defra ID, which then signs them straight back
 * in, with no sign-in form, the next time they are sent there. The service
 * always ends a sign-out on the start page, in stub and real mode alike.
 * @param {import('playwright').Page} page
 */
export async function waitForSignOutToFinish(page) {
  await page.waitForURL(
    (url) =>
      url.origin === serviceUrl.origin && url.pathname === SIGNED_OUT_PATH,
    { timeout: REDIRECT_TIMEOUT_MS }
  )
}

/** Forgets the shared Defra ID session at the end of the run. */
export const cleanUpSharedSession = () => deleteSharedSession()

/**
 * Removes the scenario's stub users. Does nothing in real mode.
 * @param {PlaywrightWorld} world
 */
export async function cleanUpDefraIdUser(world) {
  for (const userId of world.stubUserIds ?? []) {
    await expireStubUser(userId)
  }
}
