import assert from 'node:assert/strict'
import { Given, When, Then } from '@cucumber/cucumber'
import {
  resetFakeSscl,
  waitForFakeSsclToReceive
} from '../support/fake-sscl.js'
import { waitForVisible } from '../support/wait-for-visible.js'

/** @typedef {import('../support/world.js').PlaywrightWorld} PlaywrightWorld */

// The backend pushes a file, lists the push folder and pulls, one SFTP
// connection each through the proxy, so a send takes a few seconds.
const sendTimeoutMs = 90_000

const sentBanner =
  /SSCL test file (rainv_NRL(?:INV|CUST)_\d{14}\.dat\.pgp) sent to SSCL\. \d+ files? received and verified\./

Given(
  'the fake SSCL has no fault set and no files waiting',
  { timeout: 30_000 },
  async function () {
    await resetFakeSscl()
  }
)

When(
  'I open the SSCL file exchange page in the admin app',
  /** @this {PlaywrightWorld} */
  async function () {
    await this.pageObjects.ssclFileExchangePage.open()
    await waitForVisible(
      this.page,
      this.pageObjects.ssclFileExchangePage.sendButton,
      'the "Send SSCL test file" button'
    )
  }
)

When(
  'I send the SSCL test file',
  /** @this {PlaywrightWorld} */
  async function () {
    await this.pageObjects.ssclFileExchangePage.send()
  }
)

Then(
  'I should see a banner saying the test file was sent to SSCL',
  { timeout: sendTimeoutMs },
  /** @this {PlaywrightWorld} */
  async function () {
    const { successBanner } = this.pageObjects.ssclFileExchangePage
    await waitForVisible(this.page, successBanner, 'the success banner', {
      timeoutMs: sendTimeoutMs - 10_000
    })
    const text = (await successBanner.textContent()).replace(/\s+/g, ' ').trim()
    const match = sentBanner.exec(text)
    assert.ok(
      match,
      `Expected the "test file sent" banner, but it said: "${text}"`
    )
    this.ssclTestFilename = match[1]
  }
)

Then(
  'the fake SSCL should have accepted that file',
  { timeout: 60_000 },
  /** @this {PlaywrightWorld} */
  async function () {
    const record = await waitForFakeSsclToReceive(this.ssclTestFilename)
    assert.deepEqual(
      { accepted: record.accepted, problems: record.problems },
      { accepted: true, problems: [] }
    )
  }
)
