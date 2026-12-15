// The only module step definitions and hooks import for Defra ID sign-in. It
// picks the defra-id-stub or the real Defra ID from DEFRA_ID_MODE (default
// "real"); everything specific to one of them lives in its own subfolder.
import { baseUrl } from '../base-url.js'
import { getDefraIdUser } from './users.js'
import { registerStubUser, expireStubUser } from './stub/api.js'
import { signInWithStub } from './stub/sign-in.js'
import { signInWithRealDefraId } from './real/sign-in.js'
import { clickContinue } from '../click-continue.js'
import { seedMailboxAddress } from '../test-mailbox.js'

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

/**
 * The email address to register a stub user with: a fixed alias of the shared
 * test mailbox when the scenario emails the account, the real account's
 * address when the account should match a quote created with it, and otherwise
 * none, so the stub makes a unique one up.
 * @param {object} params
 * @param {string | undefined} params.inboxTag
 * @param {boolean} params.useRealEmail
 * @param {string} params.realEmail
 * @returns {string | undefined} the email address
 */
function stubUserEmail({ inboxTag, useRealEmail, realEmail }) {
  if (inboxTag) {
    return seedMailboxAddress(inboxTag)
  }
  return useRealEmail ? realEmail : undefined
}

/**
 * Prepares a Defra ID account for the scenario. It becomes `world.defraIdUser`,
 * the account the scenario signs in with, unless `name` is given: a named
 * account is kept aside for a scenario that signs in with more than one.
 * In stub mode it registers the user with the stub, so call it before the
 * browser navigates to the sign-in page (the stub lists users when it renders).
 * A real account has a fixed email address. The stub makes one up for each
 * account so parallel scenarios don't clash, unless `useRealEmail` is passed:
 * the stub account then has the real account's email address, which a scenario
 * can give the quote so that the account matches it, as in real mode. Pass
 * `inboxTag` for an account the service must email: the stub account then has
 * a fixed alias of the shared test mailbox, which Notify can deliver to. It is
 * fixed, so two scenarios that run at the same time must not share a tag: the
 * service keys the request to use user on the email address, and a second
 * Defra ID signing in with it takes the first one's user over.
 * @param {object} options
 * @param {PlaywrightWorld} options.world
 * @param {import('./users.js').DefraIdUserType} options.userType
 * @param {boolean} [options.useRealEmail]
 * @param {string} [options.inboxTag]
 * @param {string} [options.name]
 */
export async function prepareDefraIdUser({
  world,
  userType,
  useRealEmail = false,
  inboxTag,
  name
}) {
  const user = getDefraIdUser(userType)
  const realEmail = process.env[user.emailEnvVar] || user.realEmail
  let accountEmail = realEmail
  if (isStubMode) {
    const stubUser = await registerStubUser(user, {
      email: stubUserEmail({ inboxTag, useRealEmail, realEmail })
    })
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
  const serviceOrigin = new URL(baseUrl).origin
  await page.waitForURL((url) => url.origin !== serviceOrigin, { timeout })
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
  const serviceOrigin = new URL(baseUrl).origin
  await page.waitForURL(
    (url) => url.origin === serviceOrigin && url.pathname === SIGNED_OUT_PATH,
    { timeout: REDIRECT_TIMEOUT_MS }
  )
}

/**
 * Removes the scenario's stub users. Does nothing in real mode.
 * @param {PlaywrightWorld} world
 */
export async function cleanUpDefraIdUser(world) {
  for (const userId of world.stubUserIds ?? []) {
    await expireStubUser(userId)
  }
}
