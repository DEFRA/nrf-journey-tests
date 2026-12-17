import fs from 'node:fs'
import { Before, After, BeforeAll, AfterAll, Status } from '@cucumber/cucumber'
import {
  isBrowserStack,
  setSessionStatus,
  startBrowserStackLocal,
  stopBrowserStackLocal
} from './browserstack.js'
import { cleanUpDefraIdUser } from './defra-id/index.js'
import { isAdminSignInOff } from './base-url.js'

// Scenarios run in parallel workers and the global hooks run once per worker
// process, so failedCount is that worker's count. The FAILED file only needs to exist.
let failedCount = 0

/**
 * Deletes the quotes the scenario gave a commitment certificate, in the admin
 * frontend. A certificate holds EDP capacity, so certificates left behind by
 * every run would use up the EDP and fail the capacity check on continuing
 * from the review page.
 * @param {import('./world.js').PlaywrightWorld} world
 */
async function deleteCommittedQuotes(world) {
  if (world.committedReferences.length === 0) return
  if (!isAdminSignInOff) {
    world.attach(
      `Committed quotes not deleted: admin sign-in is on in ${process.env.ENVIRONMENT}`,
      'text/plain'
    )
    return
  }
  for (const reference of world.committedReferences) {
    try {
      await world.pageObjects.adminQuotePage.delete(reference)
    } catch (error) {
      // Left behind, the quote only holds a little capacity, so a failed
      // delete doesn't fail the scenario
      world.attach(
        `Committed quote ${reference} not deleted: ${error.message}`,
        'text/plain'
      )
    }
  }
}

BeforeAll({ timeout: 120_000 }, async function () {
  if (isBrowserStack) await startBrowserStackLocal()
})

Before({ timeout: 120_000 }, async function ({ pickle }) {
  // Recorded before any quote email is sent, so the email lookup can ignore
  // older emails (reused NRL references across runs share the Notify account).
  this.scenarioStartedAt = new Date().toISOString()
  // The quotes given a commitment certificate, which the After hook deletes
  this.committedReferences = []
  await this.openBrowser(pickle.name)
  await this.pageObjects.analyticsInternalPage.open()
  await this.pageObjects.analyticsInternalPage.disableAnalytics()
})

After({ timeout: 90_000 }, async function (scenario) {
  if (scenario.result?.status === Status.FAILED) {
    // A failed attempt that will be retried doesn't count: only the final
    // outcome decides whether the run is marked as failed
    if (!scenario.willBeRetried) failedCount++
    try {
      const screenshot = await this.page.screenshot({ fullPage: true })
      this.attach(screenshot, 'image/png')
      this.attach(`URL at failure: ${this.page.url()}`, 'text/plain')
    } catch {
      // Screenshot failed (page already closed or unresponsive) — not critical
    }
  }
  if (isBrowserStack) {
    try {
      const failed = scenario.result?.status === Status.FAILED
      await setSessionStatus(
        this.page,
        failed ? 'failed' : 'passed',
        scenario.pickle.name
      )
    } catch {
      // Session already closed — the BrowserStack dashboard shows it as unmarked
    }
  }
  // After the screenshot, which must show the page the scenario failed on
  await deleteCommittedQuotes(this)
  await cleanUpDefraIdUser(this)
  await this.closeBrowser()
})

AfterAll({ timeout: 60_000 }, async function () {
  if (isBrowserStack) await stopBrowserStackLocal()

  if (failedCount > 0) {
    fs.writeFileSync('FAILED', JSON.stringify({ failed: failedCount }))
  }
})
