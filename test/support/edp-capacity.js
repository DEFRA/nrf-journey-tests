import { isAdminSignInOff, isLocalStack } from './base-url.js'

/**
 * Far more housing units than every run and manual test on a shared
 * environment will commit to, so the capacity check on continuing from the
 * review page always has room. Leftover commitment certificates would
 * otherwise use up an EDP's real capacity and fail every request to use.
 */
const RAISED_CAPACITY = 1_000_000

// A scenario tagged with it needs the EDP's real capacity, which only a local
// stack, whose database belongs to the run, keeps
export const REAL_CAPACITY_TAG = '@real-edp-capacity'

// Set once this worker has raised the capacity, so the admin is visited once
// per worker. Each run sets it again, in case something has changed it since.
let capacityIsRaised = false

/**
 * Raises every EDP's capacity before the first scenario on a deployed
 * environment. Only possible where the admin's sign-in is switched off, and
 * never on a local stack, which keeps the real capacity for the scenario
 * that checks running out of it.
 * @param {import('./world.js').PlaywrightWorld} world
 */
export async function raiseEdpCapacity(world) {
  if (capacityIsRaised || isLocalStack || !isAdminSignInOff) return
  await world.pageObjects.adminEdpCapacityPage.setEveryEdpCapacity(
    RAISED_CAPACITY
  )
  capacityIsRaised = true
}
