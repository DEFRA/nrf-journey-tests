// The action sets ENVIRONMENT to an empty string for every run that starts the
// local stack, so an empty value counts as local too.
export const isLocalStack = !process.env.ENVIRONMENT

// The frontend under test: a deployed environment when ENVIRONMENT is set,
// else BASE_URL or the local stack. Kept in a leaf module so non-cucumber
// code (e.g. seed-quote.js) can use it — world.js's module scope calls
// cucumber APIs and can only be imported inside a run.
export const baseUrl = isLocalStack
  ? process.env.BASE_URL || 'http://localhost:3000'
  : `https://nrf-frontend.${process.env.ENVIRONMENT}.cdp-int.defra.cloud`

export const adminBaseUrl = isLocalStack
  ? process.env.ADMIN_BASE_URL || 'http://localhost:3002'
  : `https://nrf-admin-frontend.${process.env.ENVIRONMENT}.cdp-int.defra.cloud`

// The admin frontend needs an Entra ID sign-in the tests can't do, except
// locally and in test, where sign-in is switched off.
export const isAdminSignInOff =
  isLocalStack || process.env.ENVIRONMENT === 'test'
