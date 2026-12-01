import assert from 'node:assert/strict'
import { setTimeout as wait } from 'node:timers/promises'
import { fakeSsclUrl } from './base-url.js'

const pollMs = 500
const receiveTimeoutMs = 30_000
const requestTimeoutMs = 5000
// Clearing the pull folder opens an SFTP connection and removes each file
const clearTimeoutMs = 20_000

/**
 * @typedef {{ filename: string, accepted: boolean, problems: string[] }} FakeSsclRecord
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
  } catch (error) {
    assert.notEqual(
      error.name,
      'TimeoutError',
      `${method} ${path} on the fake SSCL took over ${timeoutMs / 1000}s`
    )
    assert.fail(
      `The fake SSCL is not reachable at ${fakeSsclUrl} (${error.cause?.code ?? error.name}). Is the local stack up (tilt up), with the fake-sscl service healthy?`
    )
  }
  assert.ok(
    response.ok,
    `${method} ${path} on the fake SSCL returned ${response.status}`
  )
  return response.json()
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
 * @param {string} filename
 * @returns {Promise<FakeSsclRecord>}
 */
export async function waitForFakeSsclToReceive(filename) {
  const stopAt = Date.now() + receiveTimeoutMs
  while (Date.now() < stopAt) {
    /** @type {FakeSsclRecord[]} */
    const records = await request({ path: '/received' })
    const record = records.find((entry) => entry.filename === filename)
    if (record) {
      return record
    }
    await wait(pollMs)
  }
  assert.fail(
    `The fake SSCL did not receive ${filename} within ${receiveTimeoutMs / 1000}s`
  )
}
