import { isAdminSignInOff } from './base-url.js'

/**
 * Runs the given steps against the admin only where its sign-in is switched
 * off, which is locally and in `test`. Elsewhere it records why nothing ran,
 * once per scenario, so the scenario passes without checking the admin.
 *
 * @param {{ world: import('./world.js').PlaywrightWorld, run: () => Promise<void> }} params
 */
async function whenAdminSignInIsOff({ world, run }) {
  if (!isAdminSignInOff) {
    if (!world.adminPagesNoted) {
      world.attach(
        `Admin pages not checked: admin sign-in is on in ${process.env.ENVIRONMENT}`,
        'text/plain'
      )
      world.adminPagesNoted = true
    }
    return
  }
  await run()
}

export { whenAdminSignInIsOff }
