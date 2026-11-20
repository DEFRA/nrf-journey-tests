import assert from 'node:assert/strict'
import { fakeSsclUrl } from './base-url.js'

const pollMs = 500
const requestTimeoutMs = 5000

/**
 * @param {{ path: string, method?: string }} params
 */
async function request({ path, method = 'GET' }) {
  let response
  try {
    response = await fetch(`${fakeSsclUrl}${path}`, {
      method,
      signal: AbortSignal.timeout(requestTimeoutMs)
    })
  } catch (error) {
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
  await request({ path: '/pull-folder', method: 'DELETE' })
}

/**
 * Waits for the fake SSCL to receive a file and returns its record.
 * @param {string} filename
 * @param {{ timeoutMs?: number }} [options]
 */
export async function waitForFakeSsclToReceive(
  filename,
  { timeoutMs = 30_000 } = {}
) {
  const stopAt = Date.now() + timeoutMs
  while (Date.now() < stopAt) {
    const records = await request({ path: '/received' })
    const record = records.find((entry) => entry.filename === filename)
    if (record) {
      return record
    }
    await new Promise((resolve) => setTimeout(resolve, pollMs))
  }
  assert.fail(
    `The fake SSCL did not receive ${filename} within ${timeoutMs / 1000}s`
  )
}
