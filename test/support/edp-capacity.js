import { isAdminSignInOff, isLocalStack } from './base-url.js'

/**
 * Far more housing units than every run and manual test on a shared
 * environment will commit to, so the capacity check on continuing from the
 * review page always has room. Leftover commitment certificates would
 * otherwise use up an EDP's real capacity and fail every request to use.
 */
const RAISED_CAPACITY = 1_000_000

// A scenario tagged with it lowers the EDP capacity, which would fail any
// request to use running alongside it, so it runs with no other scenario
const CHANGES_EDP_CAPACITY_TAG = '@changes-edp-capacity'

// Set once this worker has raised the capacity, so the admin is visited once
// per worker. Each run sets it again, in case something has changed it since.
let capacityIsRaised = false

/**
 * @param {import('@cucumber/cucumber').Pickle} pickle
 * @returns {boolean} whether the scenario changes the EDP capacity
 */
const changesEdpCapacity = (pickle) =>
  pickle.tags.some(({ name }) => name === CHANGES_EDP_CAPACITY_TAG)

/**
 * Whether a worker can start the scenario now: one that changes the EDP
 * capacity waits until no other scenario is running, and holds back the
 * others until it has finished.
 * @param {import('@cucumber/cucumber').Pickle} pickle
 * @param {import('@cucumber/cucumber').Pickle[]} runningPickles
 * @returns {boolean}
 */
export const canStartAlongside = (pickle, runningPickles) =>
  changesEdpCapacity(pickle)
    ? runningPickles.length === 0
    : !runningPickles.some(changesEdpCapacity)

/**
 * Raises every EDP's capacity before the first scenario on a deployed
 * environment. Only possible where the admin's sign-in is switched off, and
 * never on a local stack, whose database belongs to the run.
 * @param {import('./world.js').PlaywrightWorld} world
 */
export async function raiseEdpCapacity(world) {
  if (capacityIsRaised || isLocalStack || !isAdminSignInOff) return
  await world.pageObjects.adminEdpCapacityPage.setEveryEdpCapacity({
    capacity: RAISED_CAPACITY
  })
  capacityIsRaised = true
}

/**
 * Gives every EDP back the capacity a scenario changed, whether or not it
 * passed, so the scenarios after it have room again. Every EDP is tried, and
 * any failed restores are attached rather than thrown, so they can't hide why
 * the scenario failed.
 * @param {import('./world.js').PlaywrightWorld} world
 */
export async function restoreEdpCapacity(world) {
  const capacities = world.edpCapacitiesToRestore
  if (!capacities?.size) return
  try {
    await world.pageObjects.adminEdpCapacityPage.restoreCapacities(capacities)
  } catch (error) {
    world.attach(
      `EDP capacity not restored for:\n${error.message}`,
      'text/plain'
    )
  }
}
