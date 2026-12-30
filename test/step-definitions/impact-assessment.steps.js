import assert from 'node:assert/strict'
import { Given, Then } from '@cucumber/cucumber'
import { navigationTimeoutMs } from '../support/browserstack.js'

/** @typedef {import('../support/world.js').PlaywrightWorld} PlaywrightWorld */
/** @typedef {import('../page-objects/admin-quote.page.js').AdminQuotePage} AdminQuotePage */

// The impact assessment arrives asynchronously, after the impact assessor has
// picked up the SNS message, so the admin page is reloaded until it shows
const IMPACT_WAIT_MS = 90_000
const POLL_INTERVAL_MS = 3_000
// A load that starts just before the deadline can take the whole navigation
// timeout plus the wait for the heading, so the step allows for one more load
// and still reports the last totals seen rather than a bare Cucumber timeout
const HEADING_WAIT_MS = 10_000
const IMPACT_STEP_TIMEOUT_MS =
  IMPACT_WAIT_MS + navigationTimeoutMs + HEADING_WAIT_MS + 10_000

const IMPACT_TOTAL_KEYS = [
  'Nitrogen total (kg per year)',
  'Phosphorus total (kg per year)'
]

/**
 * The EDP's impact totals as the admin EDPs tab shows them, or null before
 * the impact assessment has been received. Reads one EDP only: with several,
 * each key matches a row per EDP.
 * @param {AdminQuotePage} adminQuotePage
 * @returns {Promise<string | null>}
 */
async function readImpactTotals(adminQuotePage) {
  const totals = []
  for (const key of IMPACT_TOTAL_KEYS) {
    const value = adminQuotePage.summaryRowValue(key)
    if ((await value.count()) === 0) {
      return null
    }
    totals.push(`${key} ${(await value.textContent()).trim()}`)
  }
  return totals.join(', ')
}

/**
 * Reloads the admin quote page until its impact totals pass `isWanted`.
 * @param {object} params
 * @param {PlaywrightWorld} params.world
 * @param {(totals: string) => boolean} params.isWanted
 * @param {string} params.description - what is waited for, for the failure message
 * @returns {Promise<string>} the impact totals shown
 */
async function waitForImpactTotals({ world, isWanted, description }) {
  const { adminQuotePage } = world.pageObjects
  const deadline = Date.now() + IMPACT_WAIT_MS
  let totals = null
  while (Date.now() < deadline) {
    await adminQuotePage.openAndWait(world.nrfReference)
    totals = await readImpactTotals(adminQuotePage)
    if (totals && isWanted(totals)) {
      return totals
    }
    await world.page.waitForTimeout(
      Math.min(POLL_INTERVAL_MS, Math.max(0, deadline - Date.now()))
    )
  }
  return assert.fail(
    `Expected ${description} within ${IMPACT_WAIT_MS / 1000}s, but the admin quote page showed ${totals ?? 'no impact assessment'}`
  )
}

// The admin quote page is the only place the impact shows, so these steps are
// only for a scenario tagged @admin-sign-in-off, which runs only where the
// admin can be reached

Given(
  'the impact assessment of my quote has been received',
  { timeout: IMPACT_STEP_TIMEOUT_MS },
  /** @this {PlaywrightWorld} */
  async function () {
    this.impactTotals = await waitForImpactTotals({
      world: this,
      isWanted: () => true,
      description: 'the impact assessment of the quote'
    })
  }
)

Then(
  'the admin quote page should show a new impact assessment',
  { timeout: IMPACT_STEP_TIMEOUT_MS },
  /** @this {PlaywrightWorld} */
  async function () {
    assert.ok(
      this.impactTotals,
      'No impact assessment was noted earlier in this scenario'
    )
    await waitForImpactTotals({
      world: this,
      isWanted: (totals) => totals !== this.impactTotals,
      description: `impact totals other than "${this.impactTotals}"`
    })
  }
)
