import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

// Workers are threads of one process, so they all find the same file, and
// another run on the machine doesn't
const sessionFile = path.join(
  os.tmpdir(),
  `nrf-journey-tests-defra-id-session-${process.pid}.json`
)

/** @typedef {import('playwright').BrowserContext} BrowserContext */

/**
 * Saves the browser's Defra ID session for the run's other scenarios.
 * @param {object} params
 * @param {BrowserContext} params.context
 * @param {RegExp} params.domain - matches the cookies to save
 */
export async function saveSharedSession({ context, domain }) {
  const cookies = await context.cookies()
  const sessionCookies = cookies.filter((cookie) => domain.test(cookie.domain))
  // Renamed into place, so another worker never reads a half-written file
  const partialFile = `${sessionFile}.${crypto.randomUUID()}`
  await fs.writeFile(partialFile, JSON.stringify(sessionCookies), {
    mode: 0o600
  })
  await fs.rename(partialFile, sessionFile)
}

/**
 * Gives the browser the Defra ID session an earlier scenario saved.
 * @param {BrowserContext} context
 * @returns {Promise<boolean>} whether there was one
 */
export async function restoreSharedSession(context) {
  let savedCookies
  try {
    savedCookies = await fs.readFile(sessionFile, 'utf8')
  } catch (error) {
    if (error.code === 'ENOENT') return false
    throw error
  }
  await context.addCookies(JSON.parse(savedCookies))
  return true
}

/** Deletes the saved session at the end of the run. */
export const deleteSharedSession = () => fs.rm(sessionFile, { force: true })
