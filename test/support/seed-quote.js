import assert from 'node:assert/strict'
import { baseUrl } from './base-url.js'
import { findNotifyEmail } from './find-notify-email.js'
import { invitedEmail } from './invited-email.js'
import { ACCESS_PAGE_PATH } from '../page-objects/private-beta-signup.page.js'

export const SEED_EMAIL = invitedEmail

const LPA_BROADLAND = 'Broadland District'
const LPA_NORTH_NORFOLK = 'North Norfolk District'

/**
 * A boundary to seed a quote with, and the local planning authorities (LPAs)
 * it overlaps, distinct and sorted, as the impact assessor's /boundary-lpas
 * finds them against its lpa_boundaries fixture, which holds the real
 * boundaries.
 * @typedef {object} SeedBoundary
 * @property {object} polygon - WGS84 GeoJSON polygon for the drawn boundary
 * @property {string[]} lpaNames
 */

// A small WGS84 (lon/lat) triangle near Aylsham, Norfolk — the area the draw
// journeys search for — that intersects a locally seeded EDP, so the boundary
// check passes and the seeded quote looks like any EDP-intersecting one. The
// check API rejects projected coordinates with coordinates_out_of_range, so
// this must stay in WGS84 (verified against backend/src/routes/boundary.test.js).
const SEED_POLYGON = {
  type: 'Polygon',
  coordinates: [
    [
      [1.248, 52.793],
      [1.254, 52.793],
      [1.251, 52.798],
      [1.248, 52.793]
    ]
  ]
}

/** @type {SeedBoundary} */
const SEED_BOUNDARY = { polygon: SEED_POLYGON, lpaNames: [LPA_BROADLAND] }

// A WGS84 triangle about 2 km north of SEED_POLYGON that crosses the border of
// Broadland and North Norfolk, inside the same EDP and clear of its excluded
// areas, so its quote overlaps two LPAs.
/** @type {SeedBoundary} */
export const TWO_LPAS_BOUNDARY = {
  lpaNames: [LPA_BROADLAND, LPA_NORTH_NORFOLK],
  polygon: {
    type: 'Polygon',
    coordinates: [
      [
        [1.254, 52.809],
        [1.266, 52.809],
        [1.26, 52.816],
        [1.254, 52.809]
      ]
    ]
  }
}

// A larger WGS84 triangle around the same area that fully contains SEED_POLYGON, so
// it still intersects the seeded EDP but is not substantially the same land.
// Used to seed a second quote whose boundary does not match the first.
/** @type {SeedBoundary} */
export const LARGER_BOUNDARY = {
  lpaNames: [LPA_BROADLAND],
  polygon: {
    type: 'Polygon',
    coordinates: [
      [
        [1.24, 52.788],
        [1.262, 52.788],
        [1.251, 52.808],
        [1.24, 52.788]
      ]
    ]
  }
}

// Drives the frontend's own routes over HTTP as far as /quote/check-your-answers
// — the same requests the browser makes when a user walks the quote journey
// with a drawn boundary, just without rendering pages. Returns the session
// cookies so a caller can carry on over HTTP or hand them to a browser, plus
// the helpers needed to keep posting.
/**
 * @typedef {object} QuoteOptions
 * @property {SeedBoundary} [boundary] - the drawn boundary, if not the default
 * @property {string} [email] - the email address the quote is created with
 * @property {number} [housingUnits] - the number of housing units, 10 when not given
 */

/**
 * @param {QuoteOptions} [options]
 */
async function driveQuoteToCheckYourAnswers({
  boundary = SEED_BOUNDARY,
  email = SEED_EMAIL,
  housingUnits = 10
} = {}) {
  const cookies = new Map()

  const storeCookies = (response) => {
    for (const cookie of response.headers.getSetCookie()) {
      cookies.set(cookie.split('=')[0], cookie.split(';')[0])
    }
  }

  const cookieHeader = () => [...cookies.values()].join('; ')

  const request = async (path, options = {}) => {
    const response = await fetch(`${baseUrl}${path}`, {
      redirect: 'manual',
      ...options,
      headers: { cookie: cookieHeader(), ...options.headers }
    })
    storeCookies(response)
    return response
  }

  // @hapi/crumb mints the CSRF token into a cookie and the hidden form field
  // on the first GET; both must be replayed on every subsequent POST.
  // The private beta gate comes before every page, so the first GET is the
  // access page, where an invited email address is entered for this session.
  const accessPage = await request(ACCESS_PAGE_PATH)
  assert.equal(accessPage.status, 200, 'Expected the private beta access page')
  const csrfToken = (await accessPage.text()).match(
    /name="csrfToken" value="([^"]+)"/
  )?.[1]
  assert.ok(csrfToken, 'No csrfToken found on the private beta access page')

  const postForm = async (path, fields, description) => {
    const body = new URLSearchParams({ csrfToken, ...fields })
    const response = await request(path, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body
    })
    assert.equal(
      response.status,
      303,
      `Expected submitting ${description} to redirect, got ${response.status} ${response.headers.location ?? ''}`
    )
    return response
  }

  const postJson = async (path, json, description) => {
    const response = await request(path, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-csrf-token': csrfToken
      },
      body: JSON.stringify(json)
    })
    assert.equal(
      response.status,
      200,
      `Expected ${description} to succeed, got ${response.status}`
    )
    return response
  }

  const access = await postForm(
    ACCESS_PAGE_PATH,
    { email: invitedEmail },
    'the private beta access page'
  )
  assert.equal(
    access.headers.get('location'),
    '/manage/start-page',
    `Expected ${invitedEmail} to be invited to the private beta. Add it to the invite list before seeding a quote.`
  )

  const journeyStart = await request('/manage/what-would-you-like-to-do')
  assert.equal(
    journeyStart.status,
    200,
    'Expected the start of the quote journey'
  )

  await postForm(
    '/manage/what-would-you-like-to-do',
    {
      whatWouldYouLikeToDo: 'quote'
    },
    'what would you like to do'
  )
  await postForm(
    '/quote/planning-type',
    { planningType: 'full-planning-permission' },
    'planning type'
  )
  await postForm('/quote/confirm-housing', { isHousing: 'yes' }, 'housing')
  await postForm(
    '/quote/unit-number',
    { housingUnits: String(housingUnits) },
    'housing units'
  )
  await postForm(
    '/quote/boundary-type',
    { boundaryEntryType: 'draw' },
    'boundary type'
  )

  // The map's check API keeps its result in session; the save API then saves
  // that result, the same hand-off the draw map performs in the browser.
  const check = await postJson(
    '/quote/draw-boundary/check',
    { geometry: boundary.polygon },
    'the boundary check'
  )
  const boundaryGeojson = await check.json()
  assert.ok(
    boundaryGeojson.boundaryGeometryWgs84,
    'The boundary check response has no boundaryGeometryWgs84 — the polygon may fall outside every EDP'
  )
  // Save is a restful JSON endpoint but replies like a page POST: a 303 to
  // /quote/email on success (drawn boundaries skip the file preview — that
  // page belongs to the upload chain), or to an outcome dropout otherwise.
  const save = await request('/quote/draw-boundary/save', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-csrf-token': csrfToken
    },
    body: JSON.stringify({})
  })
  assert.equal(
    save.status,
    303,
    `Expected the boundary save to redirect, got ${save.status}`
  )
  assert.equal(
    save.headers.get('location'),
    '/quote/email',
    `Expected the boundary save to lead to the email page, got ${save.headers.get('location') ?? ''}`
  )

  await postForm('/quote/email', { email }, 'the email address')

  const checkYourAnswers = await request('/quote/check-your-answers')
  assert.equal(
    checkYourAnswers.status,
    200,
    `Expected the Check Your Answers page, got ${checkYourAnswers.status}`
  )

  return { request, postForm, cookies }
}

// Creates a complete quote by submitting the answers from
// driveQuoteToCheckYourAnswers. The frontend adds the backend credentials
// server-side, and the resulting quote is indistinguishable from a UI-created
// one at the request-to-use stage. Leaves the world state the request-to-use
// steps expect: submittedEmail, nrfReference, quoteSubmittedAt,
// confirmationEmailBody (fetched from Notify, so NOTIFY_API_KEY is required)
// and quoteLpaNames, the LPAs the boundary overlaps.
// Pass a boundary to give the quote one other than the default, an email
// address to create it with one other than the default, or a number of housing
// units.
/**
 * @param {import('./world.js').PlaywrightWorld} world
 * @param {QuoteOptions} [options]
 */
async function seedQuoteViaFrontend(world, options = {}) {
  const { request, postForm } = await driveQuoteToCheckYourAnswers(options)

  world.submittedEmail = options.email ?? SEED_EMAIL
  world.quoteLpaNames = (options.boundary ?? SEED_BOUNDARY).lpaNames
  world.quoteSubmittedAt = new Date().toISOString()
  const submit = await postForm(
    '/quote/check-your-answers',
    {},
    'the quote answers'
  )

  const confirmation = await request(submit.headers.get('location'))
  assert.equal(confirmation.status, 200, 'Expected the quote confirmation')
  const referenceMatch = (await confirmation.text()).match(/NRL-\d{6}/)
  assert.ok(
    referenceMatch,
    'No NRL reference found on the quote confirmation page'
  )
  world.nrfReference = referenceMatch[0]

  const expectedText = `NRL reference: ${world.nrfReference}`
  world.confirmationEmailBody = await findNotifyEmail(
    world,
    world.submittedEmail,
    expectedText,
    world.quoteSubmittedAt
  )
  assert.ok(
    world.confirmationEmailBody,
    `No confirmation email to ${world.submittedEmail} containing "${expectedText}" after all retries — see attached attempt log`
  )
}

// Leaves the browser holding a quote session that is waiting on the Check
// Your Answers page, without walking the earlier pages in the UI.
/**
 * @param {import('./world.js').PlaywrightWorld} world
 */
async function seedCheckYourAnswersSession(world) {
  const { cookies } = await driveQuoteToCheckYourAnswers()
  await world.context.addCookies(
    [...cookies.entries()].map(([name, pair]) => ({
      name,
      value: pair.slice(name.length + 1),
      url: baseUrl
    }))
  )
}

export { seedQuoteViaFrontend, seedCheckYourAnswersSession }
