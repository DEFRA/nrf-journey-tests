// The frontend under test: a deployed environment when ENVIRONMENT is set,
// else BASE_URL or the local stack. Kept in a leaf module so non-cucumber
// code (e.g. seed-quote.js) can use it — world.js's module scope calls
// cucumber APIs and can only be imported inside a run.
export const baseUrl = process.env.ENVIRONMENT
  ? `https://nrf-frontend.${process.env.ENVIRONMENT}.cdp-int.defra.cloud`
  : process.env.BASE_URL || 'http://localhost:3000'

export const adminBaseUrl = process.env.ENVIRONMENT
  ? `https://nrf-admin-frontend.${process.env.ENVIRONMENT}.cdp-int.defra.cloud`
  : process.env.ADMIN_BASE_URL || 'http://localhost:3002'

// The admin frontend needs an Entra ID sign-in the tests can't do, except
// locally and in test, where sign-in is switched off.
export const isAdminSignInOff = [undefined, 'test'].includes(
  process.env.ENVIRONMENT
)

// Whether the Tilt stack is under test. Opt-in, because CI's compose stack also
// runs on localhost, without the fake SSCL.
export const isLocalStack =
  process.env.LOCAL_STACK === 'true' && !process.env.ENVIRONMENT

// Only in the Tilt stack, so scenarios that use it are tagged @local-stack.
export const fakeSsclUrl = process.env.FAKE_SSCL_URL || 'http://localhost:3020'
