import fs from 'node:fs'
import {
  Before,
  After,
  BeforeAll,
  AfterAll,
  Status,
  setParallelCanAssign
} from '@cucumber/cucumber'
import {
  isBrowserStack,
  setSessionStatus,
  startBrowserStackLocal,
  stopBrowserStackLocal
} from './browserstack.js'
import { cleanUpDefraIdUser, cleanUpSharedSession } from './defra-id/index.js'
import { isAdminSignInOff } from './base-url.js'
import {
  canStartAlongside,
  raiseEdpCapacity,
  restoreEdpCapacity
} from './edp-capacity.js'
import {
  ADMIN_SIGN_IN_OFF_TAG,
  givePrivateBetaAccess,
  isWithoutPrivateBetaAccess,
  startWithoutPrivateBetaAccess
} from './private-beta-access.js'

// Scenarios run in parallel workers and the global hooks run once per worker
// thread, so failedCount is that worker's count. The FAILED file only needs to exist.
let failedCount = 0

/**
 * Deletes the quotes a scenario created, whether or not it passed, in one
 * batch in the admin frontend, so they don't build up. Quotes given a
 * commitment certificate also hold EDP capacity, which left behind would in
 * time fail the capacity check on continuing from the review page. The
 * references go in the report, to find a failed scenario's quotes in the
 * logs.
 * @param {import('./world.js').PlaywrightWorld} world
 */
async function deleteCreatedQuotes(world) {
  const references = world.createdReferences
  if (references.length === 0) return
  if (!isAdminSignInOff) {
    world.attach(
      `Quotes kept, as admin sign-in is on in ${process.env.ENVIRONMENT}: ${references.join(', ')}`,
      'text/plain'
    )
    return
  }
  try {
    await world.pageObjects.adminBulkDeleteQuotesPage.deleteQuotes(references)
    world.attach(`Quotes deleted: ${references.join(', ')}`, 'text/plain')
  } catch (error) {
    // Quotes left behind cost little, so a failed delete doesn't fail the
    // scenario
    world.attach(
      `Quotes not deleted (${references.join(', ')}): ${error.message}`,
      'text/plain'
    )
  }
}

setParallelCanAssign(canStartAlongside)

BeforeAll({ timeout: 120_000 }, async function () {
  if (isBrowserStack) await startBrowserStackLocal()
})

// A scenario tagged to use the admin can run only where the admin's sign-in is
// switched off
Before({ tags: ADMIN_SIGN_IN_OFF_TAG }, function () {
  if (!isAdminSignInOff) {
    return 'skipped'
  }
})

Before({ timeout: 120_000 }, async function ({ pickle }) {
  // Recorded before any quote email is sent, so the email lookup can ignore
  // older emails (reused NRL references across runs share the Notify account).
  this.scenarioStartedAt = new Date().toISOString()
  await this.openBrowser(pickle.name)
  await raiseEdpCapacity(this)

  if (isWithoutPrivateBetaAccess(pickle)) {
    // The analytics page is behind the private beta gate too, so analytics is
    // switched off without visiting it
    await this.pageObjects.analyticsInternalPage.disableAnalyticsWithCookie()
    await startWithoutPrivateBetaAccess(this)
    return
  }

  await givePrivateBetaAccess(this)
  await this.pageObjects.analyticsInternalPage.open()
  await this.pageObjects.analyticsInternalPage.disableAnalytics()
})

After({ timeout: 150_000 }, async function (scenario) {
  const failed = scenario.result?.status === Status.FAILED
  if (failed) {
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
  await restoreEdpCapacity(this)
  await deleteCreatedQuotes(this)
  await cleanUpDefraIdUser(this)
  await this.closeBrowser()
})

AfterAll({ timeout: 60_000 }, async function () {
  if (isBrowserStack) await stopBrowserStackLocal()
  await cleanUpSharedSession()

  if (failedCount > 0) {
    fs.writeFileSync('FAILED', JSON.stringify({ failed: failedCount }))
  }
})
