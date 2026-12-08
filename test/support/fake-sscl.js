import assert from 'node:assert/strict'
import { setTimeout as wait } from 'node:timers/promises'
import { fakeSsclUrl } from './base-url.js'

const pollMs = 500
// Over the 30s the fake SSCL's slow-reply fault can hold it up for
const receiveTimeoutMs = 45_000
const requestTimeoutMs = 5000
// Clearing the pull folder opens an SFTP connection and removes each file
const clearTimeoutMs = 20_000

/**
 * A file the fake SSCL has received.
 * @typedef {object} FakeSsclRecord
 * @property {string} filename
 * @property {boolean} accepted
 * @property {string[]} problems
 * @property {string} [replyFilename] - the reply the fake SSCL sent, if any
 */

/**
 * @param {{ path: string, method?: string, timeoutMs?: number }} params
 * @returns {Promise<any>}
 */
async function request({ path, method = 'GET', timeoutMs = requestTimeoutMs }) {
  let response
  try {
    response = await fetch(`${fakeSsclUrl}${path}`, {
      method,
      signal: AbortSignal.timeout(timeoutMs)
    })
    if (response.ok) {
      return await response.json()
    }
  } catch (error) {
    assert.fail(
      error.name === 'TimeoutError'
        ? `${method} ${path} on the fake SSCL took over ${timeoutMs / 1000}s`
        : `The fake SSCL is not reachable at ${fakeSsclUrl} (${error.cause?.code ?? error.message}). Is the local stack up (tilt up), with the fake-sscl service healthy?`
    )
  }
  assert.fail(`${method} ${path} on the fake SSCL returned ${response.status}`)
}

/**
 * Clears any fault set on the fake SSCL, and any faulty reply it left for the
 * backend, which would fail every send until it is removed.
 */
export async function resetFakeSscl() {
  await request({ path: '/fault', method: 'PUT' })
  await request({
    path: '/pull-folder',
    method: 'DELETE',
    timeoutMs: clearTimeoutMs
  })
}

/**
 * Waits for the fake SSCL to receive `filename` and, if it accepted it, to
 * reply. It records a file as received before it sends the reply.
 * @param {string} filename
 * @returns {Promise<FakeSsclRecord>}
 */
export async function waitForFakeSsclToReply(filename) {
  const stopAt = Date.now() + receiveTimeoutMs
  let record
  while (Date.now() < stopAt) {
    /** @type {FakeSsclRecord[]} */
    const records = await request({ path: '/received' })
    record = records.find((entry) => entry.filename === filename)
    if (record && (!record.accepted || record.replyFilename)) {
      return record
    }
    await wait(pollMs)
  }
  assert.fail(
    record
      ? `The fake SSCL accepted ${filename} but sent no reply within ${receiveTimeoutMs / 1000}s`
      : `The fake SSCL did not receive ${filename} within ${receiveTimeoutMs / 1000}s`
  )
}
