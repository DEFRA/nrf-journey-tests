import assert from 'node:assert/strict'
import { Given, Then } from '@cucumber/cucumber'
import { whenAdminSignInIsOff } from '../support/when-admin-sign-in-is-off.js'

/** @typedef {import('../support/world.js').PlaywrightWorld} PlaywrightWorld */
/** @typedef {import('../page-objects/admin-quote.page.js').AdminQuotePage} AdminQuotePage */

// The impact assessment arrives asynchronously, after the impact assessor has
// picked up the SNS message, so the admin page is reloaded until it shows
const IMPACT_WAIT_MS = 90_000
const POLL_INTERVAL_MS = 3_000
const IMPACT_STEP_TIMEOUT_MS = 120_000

const IMPACT_TOTAL_KEYS = [
  'Nitrogen total (kg per year)',
  'Phosphorus total (kg per year)'
]

/**
 * The EDP's impact totals as the admin EDPs tab shows them, or null before
 * the impact assessment has been received.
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
    await world.page.waitForTimeout(POLL_INTERVAL_MS)
  }
  return assert.fail(
    `Expected ${description} within ${IMPACT_WAIT_MS / 1000}s, but the admin quote page showed ${totals ?? 'no impact assessment'}`
  )
}

Given(
  'the impact assessment of my quote has been received',
  { timeout: IMPACT_STEP_TIMEOUT_MS },
  /** @this {PlaywrightWorld} */
  async function () {
    await whenAdminSignInIsOff({
      world: this,
      run: async () => {
        this.impactTotals = await waitForImpactTotals({
          world: this,
          isWanted: () => true,
          description: 'the impact assessment of the quote'
        })
      }
    })
  }
)

Then(
  'the admin quote page should show a new impact assessment',
  { timeout: IMPACT_STEP_TIMEOUT_MS },
  /** @this {PlaywrightWorld} */
  async function () {
    await whenAdminSignInIsOff({
      world: this,
      run: async () => {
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
    })
  }
)

Then(
  'the admin quote page should show the levy history',
  /** @this {PlaywrightWorld} */
  async function (expectedRows) {
    await whenAdminSignInIsOff({
      world: this,
      run: async () => {
        const { adminQuotePage } = this.pageObjects
        await adminQuotePage.openAndWait(this.nrfReference)
        await adminQuotePage.tab('Levy').click()

        const expected = expectedRows.hashes()
        const rows = adminQuotePage.levyHistoryRows
        assert.equal(
          await rows.count(),
          expected.length,
          `Expected ${expected.length} levy history rows`
        )
        for (const [index, { journey, units }] of expected.entries()) {
          const cells = rows.nth(index).locator('td, th')
          assert.equal((await cells.nth(1).textContent()).trim(), journey)
          assert.equal((await cells.nth(2).textContent()).trim(), units)
        }
      }
    })
  }
)
