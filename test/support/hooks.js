import fs from 'node:fs'
import { Before, After, BeforeAll, AfterAll, Status } from '@cucumber/cucumber'
import {
  isBrowserStack,
  setSessionStatus,
  startBrowserStackLocal,
  stopBrowserStackLocal
} from './browserstack.js'
import { isLocalStack } from './base-url.js'
import { cleanUpDefraIdUser } from './defra-id/index.js'

// Scenarios run in parallel workers and the global hooks run once per worker
// process, so failedCount is that worker's count. The FAILED file only needs to exist.
let failedCount = 0

BeforeAll({ timeout: 120_000 }, async function () {
  if (isBrowserStack) await startBrowserStackLocal()
})

Before({ timeout: 120_000 }, async function ({ pickle }) {
  const tags = pickle.tags.map(({ name }) => name)
  if (tags.includes('@local-stack') && !isLocalStack) return 'skipped'
  // Recorded before any quote email is sent, so the email lookup can ignore
  // older emails (reused NRL references across runs share the Notify account).
  this.scenarioStartedAt = new Date().toISOString()
  await this.openBrowser(pickle.name)
  // The analytics setting is the frontend's; the admin app has none.
  if (!tags.includes('@admin')) {
    await this.pageObjects.analyticsInternalPage.open()
    await this.pageObjects.analyticsInternalPage.disableAnalytics()
  }
})

After({ timeout: 30_000 }, async function (scenario) {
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
  await cleanUpDefraIdUser(this)
  await this.closeBrowser()
})

AfterAll({ timeout: 60_000 }, async function () {
  if (isBrowserStack) await stopBrowserStackLocal()

  if (failedCount > 0) {
    fs.writeFileSync('FAILED', JSON.stringify({ failed: failedCount }))
  }
})
