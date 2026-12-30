import assert from 'node:assert/strict'
import { navigationTimeoutMs } from '../../browserstack.js'

/** @typedef {import('playwright').Page} Page */

/** @param {Page} page */
const oneLoginOption = (page) =>
  page.getByRole('radio', { name: 'Sign in with GOV UK One Login' })

/**
 * Waits for Defra ID to either ask the user to sign in or, when the browser
 * already has a session there, send them straight back to the service.
 * @param {object} params
 * @param {Page} params.page
 * @param {string} params.serviceOrigin
 * @returns {Promise<boolean>} whether the user has to sign in
 */
export async function isAskedToSignIn({ page, serviceOrigin }) {
  const timeout = navigationTimeoutMs
  return Promise.race([
    oneLoginOption(page)
      .waitFor({ timeout })
      .then(() => true),
    page
      .waitForURL((url) => url.origin === serviceOrigin, { timeout })
      .then(() => false)
  ])
}

/**
 * One Login blocks an IP address that signs in too often, and every run on a
 * CDP environment shares one, so say so rather than time out on a missing field.
 * @param {Page} page
 */
async function waitForEmailField(page) {
  const blockedHeading = page.getByRole('heading', {
    name: 'The request could not be satisfied'
  })
  await page.locator('#email').or(blockedHeading).first().waitFor()
  assert.ok(
    !(await blockedHeading.isVisible()),
    'GOV.UK One Login blocked the sign-in (CloudFront 403), most likely for too many sign-ins from this IP address. Check whether several runs overlapped, and run again in a few minutes.'
  )
}

/**
 * Signs in with a real non-prod Defra ID account through GOV.UK One Login.
 * The non-prod accounts don't challenge for MFA on sign-in.
 * @param {object} options
 * @param {Page} options.page
 * @param {string} options.email
 * @param {string} options.password
 */
export async function signInWithRealDefraId({ page, email, password }) {
  // The non-prod Defra ID authorize page is sometimes slow to render, so the
  // first action gets as long as a page load rather than the default 30s
  // action timeout.
  await oneLoginOption(page).click({ timeout: navigationTimeoutMs })
  await page.getByRole('button', { name: 'Continue' }).click()

  await page.getByRole('button', { name: 'Sign in', exact: true }).click()

  await waitForEmailField(page)
  await page.locator('#email').fill(email)
  await page.getByRole('button', { name: 'Continue' }).click()

  await page.locator('#password').fill(password)
  await page.locator('button[type="submit"]').click()
}
