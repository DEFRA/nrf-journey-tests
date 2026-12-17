import { isAdminSignInOff } from './base-url.js'

/**
 * Runs the given steps against the admin only where its sign-in is switched
 * off, which is locally and in `test`. Elsewhere it records why nothing ran,
 * so the scenario passes without checking the admin.
 *
 * @param {import('./world.js').PlaywrightWorld} world
 * @param {() => Promise<void>} run
 */
async function whenAdminSignInIsOff(world, run) {
  if (!isAdminSignInOff) {
    world.attach(
      `Admin pages not checked: admin sign-in is on in ${process.env.ENVIRONMENT}`,
      'text/plain'
    )
    return
  }
  await run()
}

export { whenAdminSignInIsOff }
