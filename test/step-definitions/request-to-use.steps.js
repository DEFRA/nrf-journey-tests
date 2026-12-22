import assert from 'node:assert/strict'
import { Given, When, Then } from '@cucumber/cucumber'
import { waitForVisible } from '../support/wait-for-visible.js'
import { clickContinue } from '../support/click-continue.js'
import {
  findNotifyEmail,
  findNotifyEmailTimeoutMs
} from '../support/find-notify-email.js'
import { assertSummaryRow } from '../support/assert-summary-row.js'
import { whenAdminSignInIsOff } from '../support/when-admin-sign-in-is-off.js'
import {
  seedQuoteViaFrontend,
  SEED_EMAIL,
  LARGER_BOUNDARY,
  TWO_LPAS_BOUNDARY
} from '../support/seed-quote.js'
import {
  prepareDefraIdUser,
  signInToDefraId,
  signInWithNamedAccount,
  waitForSignOutToFinish
} from '../support/defra-id/index.js'

/** @typedef {import('../support/world.js').PlaywrightWorld} PlaywrightWorld */

Given(
  'I have created a quote for Nature Restoration Levy',
  { timeout: 120_000 },
  /** @this {PlaywrightWorld} */
  async function () {
    await seedQuoteViaFrontend(this)
  }
)

Given(
  'I have created a quote for Nature Restoration Levy with the email address of my matching Defra ID account',
  { timeout: 120_000 },
  /** @this {PlaywrightWorld} */
  async function () {
    await seedQuoteViaFrontend(this, {
      email: this.defraIdAccounts.matching.email
    })
  }
)

Given(
  'I have created a quote for Nature Restoration Levy with a boundary crossing two local planning authorities',
  { timeout: 120_000 },
  /** @this {PlaywrightWorld} */
  async function () {
    await seedQuoteViaFrontend(this, { boundary: TWO_LPAS_BOUNDARY })
  }
)

Given(
  'I have created another quote for Nature Restoration Levy with {int} housing units',
  { timeout: 120_000 },
  /** @this {PlaywrightWorld} */
  async function (housingUnits) {
    await seedQuoteViaFrontend(this, { housingUnits })
  }
)

// The same seed as the step above, for the first quote of a scenario: its
// commitment certificate can then be for fewer housing units than the amendment's
Given(
  'I have created a quote for Nature Restoration Levy with {int} housing units',
  { timeout: 120_000 },
  /** @this {PlaywrightWorld} */
  async function (housingUnits) {
    await seedQuoteViaFrontend(this, { housingUnits })
  }
)

Given(
  'I have created another quote for Nature Restoration Levy with a different boundary',
  { timeout: 120_000 },
  /** @this {PlaywrightWorld} */
  async function () {
    await seedQuoteViaFrontend(this, { boundary: LARGER_BOUNDARY })
  }
)

// On test every run raises the EDP capacity far above what a quote can have,
// so this sets it back to the real capacity, and the After hook gives back
// what it was. Where the admin's sign-in is on, the capacity was never raised.
Given(
  'the EDP can commit to {int} housing units',
  { timeout: 60_000 },
  /** @this {PlaywrightWorld} */
  async function (capacity) {
    await whenAdminSignInIsOff({
      world: this,
      run: async () => {
        this.edpCapacitiesToRestore = new Map()
        await this.pageObjects.adminEdpCapacityPage.setEveryEdpCapacity({
          capacity,
          previousCapacities: this.edpCapacitiesToRestore
        })
      }
    })
  }
)

// Submitting from Check your answers is what gives the quote its commitment
// certificate, which the original NRL reference lookup requires. Signing out
// afterwards clears every journey's answers, so a scenario that goes on to
// amend the planning permission creates another quote.
Given(
  'I have submitted my request to use the levy',
  { timeout: 120_000 },
  /** @this {PlaywrightWorld} */
  async function () {
    // Continuing from the review page calculates the levy and saves it to the
    // session, which Check your answers sends to the backend
    await clickContinue(this.page)
    await this.page.waitForURL(/\/request-to-use\/accept-levy/)
    // Check your answers fails with the incomplete answers page until every
    // answer has been given, so an employee signs in and completes the journey
    // before submitting. The step signs out again afterwards so the journey
    // continues in its previous signed-out state, which the later pages (eg
    // who the levy is for) depend on
    await prepareDefraIdUser({ world: this, userType: 'employee' })
    await this.pageObjects.enterAddressPage.open()
    await signInToDefraId(this)
    const {
      acceptLevyPage,
      variationPage,
      enterAddressPage,
      reviewDetailsPage,
      requestToUseCheckYourAnswersPage
    } = this.pageObjects
    await acceptLevyPage.open()
    await waitForVisible(
      this.page,
      acceptLevyPage.provisionalAmountHeading,
      'the provisional levy amount'
    )
    this.acceptedProvisionalAmount = poundsIn(
      await acceptLevyPage.provisionalAmountHeading.textContent()
    )
    await acceptLevyPage.acceptAmount()
    await clickContinue(this.page)
    await this.page.waitForURL(/\/request-to-use\/variation/)
    await variationPage.chooseNo()
    await clickContinue(this.page)
    await this.page.waitForURL(/\/request-to-use\/enter-address/)
    await enterAddressPage.fillAddressDetails()
    await enterAddressPage.confirm()
    await waitForReviewDetailsPage(this)
    await reviewDetailsPage.confirm()
    await this.page.waitForURL(/\/request-to-use\/read-this/)
    await clickContinue(this.page)
    await waitForCheckYourAnswersPage(this)
    await requestToUseCheckYourAnswersPage.confirm()
    await this.page.waitForURL(/\/request-to-use\/confirmation/)
    this.submittedNrfReference = this.nrfReference
    this.requestToUseEmail = this.defraIdUser.email
    await this.pageObjects.requestToUseConfirmationPage.signOutButton.click()
    await waitForSignOutToFinish(this.page)
  }
)

Then(
  'I should see the email confirmation page',
  /** @this {PlaywrightWorld} */
  async function () {
    const panelTitle = this.pageObjects.emailConfirmationPage.panelTitle
    await waitForVisible(this.page, panelTitle, 'the email confirmation panel')
    assert.equal(
      (await panelTitle.textContent()).trim(),
      'We have sent you an email'
    )
  }
)

Then(
  'I should see that the NRL reference of my submitted request has already been used for a previous commitment',
  /** @this {PlaywrightWorld} */
  async function () {
    await this.page.waitForURL(/\/request-to-use\/already-committed/)
    const heading = this.page.getByRole('heading', {
      level: 1,
      name: `${this.submittedNrfReference} has already been used for a previous commitment`
    })
    await waitForVisible(this.page, heading, 'the already committed heading')
  }
)

When(
  'I answer {string} to having an NRL reference',
  /** @this {PlaywrightWorld} */
  async function (answer) {
    await this.pageObjects.haveNrlReferencePage.selectAnswer(answer)
    await clickContinue(this.page)
  }
)

When(
  'I enter {string} as my NRL reference',
  /** @this {PlaywrightWorld} */
  async function (reference) {
    await this.pageObjects.enterNrlReferencePage.fillNrlReference(reference)
    await clickContinue(this.page)
  }
)

/**
 * Says the user has an NRL reference, then enters it.
 * @param {object} params
 * @param {PlaywrightWorld} params.world
 * @param {string} params.reference
 */
async function enterNrlReference({ world, reference }) {
  await world.pageObjects.haveNrlReferencePage.selectAnswer('Yes')
  await clickContinue(world.page)
  await world.pageObjects.enterNrlReferencePage.fillNrlReference(reference)
  await clickContinue(world.page)
}

When(
  'I enter my NRL reference',
  /** @this {PlaywrightWorld} */
  async function () {
    await enterNrlReference({ world: this, reference: this.nrfReference })
  }
)

When(
  'I enter the NRL reference of my submitted request',
  /** @this {PlaywrightWorld} */
  async function () {
    assert.ok(
      this.submittedNrfReference,
      'No request to use was submitted earlier in this scenario'
    )
    await enterNrlReference({
      world: this,
      reference: this.submittedNrfReference
    })
  }
)

When(
  'I enter {string} as the original NRL reference',
  /** @this {PlaywrightWorld} */
  async function (reference) {
    await this.pageObjects.originalReferencePage.fillOriginalReference(
      reference
    )
    await clickContinue(this.page)
  }
)

When(
  'I enter the NRL reference of my submitted request as the original NRL reference',
  /** @this {PlaywrightWorld} */
  async function () {
    assert.ok(
      this.submittedNrfReference,
      'No request to use was submitted earlier in this scenario'
    )
    await this.pageObjects.originalReferencePage.fillOriginalReference(
      this.submittedNrfReference
    )
    await clickContinue(this.page)
  }
)

When(
  'I accept the levy amount',
  /** @this {PlaywrightWorld} */
  async function () {
    await this.pageObjects.acceptLevyPage.acceptAmount()
    await clickContinue(this.page)
  }
)

When(
  'I say the development is not an amendment',
  /** @this {PlaywrightWorld} */
  async function () {
    const heading = this.pageObjects.variationPage.pageHeading
    await waitForVisible(this.page, heading, 'the variation heading')
    assert.equal(
      (await heading.textContent()).trim(),
      'Is the development an amendment to an existing planning permission?'
    )
    await this.pageObjects.variationPage.chooseNo()
    await clickContinue(this.page)
  }
)

When(
  'I enter the address details',
  /** @this {PlaywrightWorld} */
  async function () {
    const { enterAddressPage } = this.pageObjects
    await enterAddressPage.fillAddressDetails()
    await enterAddressPage.confirm()
  }
)

When(
  'I enter the developer details',
  /** @this {PlaywrightWorld} */
  async function () {
    const { enterAddressPage } = this.pageObjects
    await enterAddressPage.fillDeveloperDetails()
    await enterAddressPage.confirm()
  }
)

/**
 * Waits until the review details page is showing, so steps that assert on or
 * act from it start from a page that has rendered.
 * @param {PlaywrightWorld} world
 */
async function waitForReviewDetailsPage(world) {
  await world.page.waitForURL(
    (url) => url.pathname === '/request-to-use/review-details'
  )
  const headingText =
    world.defraIdUser.relationshipRole === 'Agent'
      ? 'Review and confirm the developer details'
      : 'Review and confirm your details'
  const heading = world.page.locator('h1', { hasText: headingText })
  await waitForVisible(world.page, heading, 'the review details heading')
}

Then(
  'I should be taken to the review details page',
  /** @this {PlaywrightWorld} */
  async function () {
    await waitForReviewDetailsPage(this)
  }
)

Then(
  'I should see {string} for {string} on the review details page',
  /** @this {PlaywrightWorld} */
  async function (value, key) {
    await assertSummaryRow(this.pageObjects.reviewDetailsPage, key, value)
  }
)

Then(
  'I should be taken to the review details page showing',
  /** @this {PlaywrightWorld} */
  async function (expectedRows) {
    await waitForReviewDetailsPage(this)

    // The table is the complete set of rows in order: a row left out of it,
    // like the individual's business name, is asserted to be absent.
    const expected = expectedRows.rows()
    const reviewDetailsPage = this.pageObjects.reviewDetailsPage
    const actualKeys = (
      await this.page.locator('.govuk-summary-list__key').allTextContents()
    ).map((key) => key.trim())
    assert.deepEqual(
      actualKeys,
      expected.map(([key]) => key)
    )

    for (const [key, value, changeLink] of expected) {
      await assertSummaryRow(reviewDetailsPage, key, value)
      assert.equal(
        await reviewDetailsPage.changeLink(key).count(),
        changeLink === 'yes' ? 1 : 0,
        `Expected the "${key}" row to ${changeLink === 'yes' ? 'have' : 'have no'} Change link`
      )
    }
  }
)

When(
  'I click Change for {string} on the review details page',
  /** @this {PlaywrightWorld} */
  async function (key) {
    await this.pageObjects.reviewDetailsPage.changeLink(key).click()
  }
)

When(
  'I change the address details',
  /** @this {PlaywrightWorld} */
  async function () {
    const { enterAddressPage } = this.pageObjects
    await enterAddressPage.fillChangedAddressDetails()
    await enterAddressPage.confirm()
  }
)

When(
  'I change the developer details',
  /** @this {PlaywrightWorld} */
  async function () {
    const { enterAddressPage } = this.pageObjects
    await enterAddressPage.fullNameInput.fill('Amber Barker')
    await enterAddressPage.fillChangedAddressDetails()
    await enterAddressPage.confirm()
  }
)

When(
  'I confirm the details',
  /** @this {PlaywrightWorld} */
  async function () {
    await this.pageObjects.reviewDetailsPage.confirm()
  }
)

// Written in a feature file where a summary row shows the email address of the
// Defra ID account: the stub issues a random one for each scenario and the
// real accounts have their own, so the value cannot be spelled out
const DEFRA_ID_EMAIL = 'my Defra ID email address'

/**
 * The value a summary row is expected to show, with the Defra ID email
 * marker replaced by the address the scenario signed in with.
 * @param {PlaywrightWorld} world
 * @param {string} value - the expected value as written in the feature file
 * @returns {string} the value to compare the row with
 */
function expectedRowValue(world, value) {
  if (value !== DEFRA_ID_EMAIL) {
    return value
  }

  assert.ok(
    world.defraIdUser,
    `No Defra ID user: "${DEFRA_ID_EMAIL}" needs a Defra ID account, so start the scenario with one`
  )
  return world.defraIdUser.email
}

/**
 * Waits until the check your answers page is showing, so steps that assert
 * on or act from it start from a page that has rendered.
 * @param {PlaywrightWorld} world
 */
async function waitForCheckYourAnswersPage(world) {
  await world.page.waitForURL(
    (url) => url.pathname === '/request-to-use/check-your-answers'
  )
  const heading = world.page.locator('h1', { hasText: 'Check your answers' })
  await waitForVisible(world.page, heading, 'the check your answers heading')
}

Then(
  'I should be taken to the check your answers page',
  /** @this {PlaywrightWorld} */
  async function () {
    await waitForCheckYourAnswersPage(this)
  }
)

Then(
  'I should be taken to the check your answers page showing',
  /** @this {PlaywrightWorld} */
  async function (expectedRows) {
    await waitForCheckYourAnswersPage(this)

    // The table is the complete set of rows across both summary lists, in
    // order: a row left out of it, like the individual's developer business
    // name, is asserted to be absent.
    const expected = expectedRows.rows()
    const checkYourAnswersPage =
      this.pageObjects.requestToUseCheckYourAnswersPage
    const actualKeys = (
      await this.page.locator('.govuk-summary-list__key').allTextContents()
    ).map((key) => key.trim())
    assert.deepEqual(
      actualKeys,
      expected.map(([key]) => key)
    )

    for (const [key, value, changeLink] of expected) {
      await assertSummaryRow(
        checkYourAnswersPage,
        key,
        expectedRowValue(this, value)
      )
      assert.equal(
        await checkYourAnswersPage.changeLink(key).count(),
        changeLink === 'yes' ? 1 : 0,
        `Expected the "${key}" row to ${changeLink === 'yes' ? 'have' : 'have no'} Change link`
      )
    }
  }
)

When(
  'I click Change for {string} on the check your answers page',
  /** @this {PlaywrightWorld} */
  async function (key) {
    await this.pageObjects.requestToUseCheckYourAnswersPage
      .changeLink(key)
      .click()
  }
)

Then(
  'the back link should point to {string}',
  /** @this {PlaywrightWorld} */
  async function (path) {
    // exact: the footer's "give your feedback" link substring-matches "Back"
    const backLink = this.page.getByRole('link', { name: 'Back', exact: true })
    await waitForVisible(this.page, backLink, 'the back link')
    assert.equal(await backLink.getAttribute('href'), path)
  }
)

Then(
  'I should see {string} for {string} on the check your answers page',
  /** @this {PlaywrightWorld} */
  async function (value, key) {
    await assertSummaryRow(
      this.pageObjects.requestToUseCheckYourAnswersPage,
      key,
      expectedRowValue(this, value)
    )
  }
)

When(
  'I confirm the declaration',
  /** @this {PlaywrightWorld} */
  async function () {
    await this.pageObjects.requestToUseCheckYourAnswersPage.confirm()
    // Whichever account signs in later, the confirmation email goes to the
    // account that submitted
    this.requestToUseEmail = this.defraIdUser?.email
  }
)

When(
  'I say the development is an amendment',
  /** @this {PlaywrightWorld} */
  async function () {
    const heading = this.pageObjects.variationPage.pageHeading
    await waitForVisible(this.page, heading, 'the variation heading')
    await this.pageObjects.variationPage.chooseYes()
    await clickContinue(this.page)
  }
)

When(
  'I say the original planning permission was not committed',
  /** @this {PlaywrightWorld} */
  async function () {
    const heading = this.pageObjects.originalCommittedPage.pageHeading
    await waitForVisible(
      this.page,
      heading,
      'the original planning permission committed heading'
    )
    assert.equal(
      (await heading.textContent()).trim(),
      'Was the original planning permission committed to using the nature restoration levy?'
    )
    await this.pageObjects.originalCommittedPage.chooseNo()
    await clickContinue(this.page)
  }
)

When(
  'I say the original planning permission was committed',
  /** @this {PlaywrightWorld} */
  async function () {
    const heading = this.pageObjects.originalCommittedPage.pageHeading
    await waitForVisible(
      this.page,
      heading,
      'the original planning permission committed heading'
    )
    assert.equal(
      (await heading.textContent()).trim(),
      'Was the original planning permission committed to using the nature restoration levy?'
    )
    await this.pageObjects.originalCommittedPage.chooseYes()
    await clickContinue(this.page)
  }
)

When(
  'I decline the levy amount',
  /** @this {PlaywrightWorld} */
  async function () {
    await this.pageObjects.acceptLevyPage.declineAmount()
    await clickContinue(this.page)
  }
)

Then(
  'I should see the are you sure you want to delete this quote page',
  /** @this {PlaywrightWorld} */
  async function () {
    const heading = this.pageObjects.requestToUseDeleteQuotePage.pageHeading
    await waitForVisible(this.page, heading, 'the delete quote heading')
    assert.equal(
      (await heading.textContent()).trim(),
      'Are you sure you want to delete this quote?'
    )
    const warning = this.page.getByText(
      'This will permanently delete your quote. You can create a new quote.'
    )
    await waitForVisible(this.page, warning, 'the permanent deletion warning')
  }
)

When(
  'I delete my quote',
  /** @this {PlaywrightWorld} */
  async function () {
    await this.pageObjects.requestToUseDeleteQuotePage.deleteButton.click()
  }
)

Then(
  'I should see the your details have been deleted page',
  /** @this {PlaywrightWorld} */
  async function () {
    const panelTitle =
      this.pageObjects.requestToUseDeleteQuoteConfirmationPage.panelTitle
    await waitForVisible(
      this.page,
      panelTitle,
      'the deletion confirmation panel'
    )
    assert.equal(
      (await panelTitle.textContent()).trim(),
      'Your details have been deleted'
    )
  }
)

Then(
  'I should see the your details have been submitted page',
  /** @this {PlaywrightWorld} */
  async function () {
    await this.page.waitForURL(
      (url) => url.pathname === '/request-to-use/confirmation'
    )
    const { panelTitle, panelBody, whatHappensNextHeading } =
      this.pageObjects.requestToUseConfirmationPage
    await waitForVisible(this.page, panelTitle, 'the confirmation panel')
    assert.equal(
      (await panelTitle.textContent()).trim(),
      'Your details have been submitted'
    )
    assert.ok(
      (await panelBody.textContent()).includes(
        `NRL reference: ${this.nrfReference}`
      ),
      `Expected the confirmation panel to show NRL reference ${this.nrfReference}`
    )
    await waitForVisible(
      this.page,
      whatHappensNextHeading,
      'the what happens next heading'
    )
  }
)

Then(
  'the admin quote page should show',
  /** @this {PlaywrightWorld} */
  async function (expectedRows) {
    await whenAdminSignInIsOff({
      world: this,
      run: async () => {
        const { adminQuotePage } = this.pageObjects
        await adminQuotePage.openAndWait(this.nrfReference)

        for (const [tab, key, value] of expectedRows.rows()) {
          await adminQuotePage.tab(tab).click()
          await assertSummaryRow(
            adminQuotePage,
            key,
            expectedRowValue(this, value)
          )
        }
      }
    })
  }
)

Then(
  'the admin quote page should list only the local planning authorities of my quote',
  /** @this {PlaywrightWorld} */
  async function () {
    assert.ok(
      this.quoteLpaNames,
      'No quote was seeded earlier in this scenario, so its LPAs are not known'
    )
    await whenAdminSignInIsOff({
      world: this,
      run: async () => {
        const { adminQuotePage } = this.pageObjects
        await adminQuotePage.openAndWait(this.nrfReference)
        await adminQuotePage.tab('Details & dates').click()
        const lpas = adminQuotePage
          .summaryRowValue('Local planning authorities')
          .getByRole('listitem')
        await waitForVisible(this.page, lpas.first(), 'the LPAs of the quote')
        assert.deepEqual(
          (await lpas.allTextContents()).map((name) => name.trim()),
          this.quoteLpaNames
        )
      }
    })
  }
)

// Only for a scenario tagged @admin-sign-in-off, which runs only where the
// admin can be reached
Then(
  'the admin quote page should show the levy history',
  /** @this {PlaywrightWorld} */
  async function (expectedRows) {
    const { adminQuotePage } = this.pageObjects
    await adminQuotePage.openAndWait(this.nrfReference)
    await adminQuotePage.tab('Levy').click()

    const levyHistory = await adminQuotePage.levyHistory()
    assert.deepEqual(
      levyHistory.map(({ Journey, Units }) => ({
        journey: Journey,
        units: Units
      })),
      expectedRows.hashes()
    )
  }
)

// Only for a scenario tagged @admin-sign-in-off, which runs only where the
// admin can be reached
Then(
  'the latest levy in the admin levy history should be the amount I accepted',
  /** @this {PlaywrightWorld} */
  async function () {
    assert.ok(
      this.acceptedProvisionalAmount,
      'No levy amount was accepted earlier in this scenario'
    )
    const { adminQuotePage } = this.pageObjects
    await adminQuotePage.openAndWait(this.nrfReference)
    await adminQuotePage.tab('Levy').click()

    const [latest] = await adminQuotePage.levyHistory()
    // The accept levy page rounds to whole pounds, the admin shows any pence
    assert.equal(
      Math.round(poundsIn(latest?.['Provisional amount'] ?? '')),
      this.acceptedProvisionalAmount,
      `Expected the latest levy history row to have the provisional amount accepted, but it was ${latest?.['Provisional amount']}`
    )
  }
)

When(
  'I request to use the levy for {string}',
  /** @this {PlaywrightWorld} */
  async function (answer) {
    const heading = this.page.locator('h1', {
      hasText: 'Who are you requesting to use the nature restoration levy for?'
    })
    await waitForVisible(
      this.page,
      heading,
      'the who are you requesting heading'
    )
    await this.pageObjects.defraAccountUserTypePage.selectAnswer(answer)
    await clickContinue(this.page)
  }
)

When(
  'I follow the request to use link in the quote email',
  /** @this {PlaywrightWorld} */
  async function () {
    await followRequestToUseLink.call(this)
  }
)

Then(
  'the NRL reference from my quote is pre-filled',
  /** @this {PlaywrightWorld} */
  async function () {
    await continueWithPrefilledReference.call(this)
  }
)

Then(
  'I should be taken to {string}',
  /** @this {PlaywrightWorld} */
  async function (path) {
    await this.page.waitForURL((url) => url.pathname === path)
  }
)

/**
 * @this {PlaywrightWorld}
 * @param {string} [excludeBody] - an earlier email body to skip, so a new email is not confused with it
 */
async function captureRetrieveQuoteEmail(excludeBody) {
  assert.ok(
    this.nrfReference,
    'No NRL reference was captured earlier in this scenario'
  )
  // The quote confirmation email does not contain a magic link, so the link
  // path identifies the retrieve your quote email.
  const expectedText = `/request-to-use/retrieve/${this.nrfReference}/`
  const body = await findNotifyEmail(
    this,
    this.submittedEmail,
    expectedText,
    this.quoteSubmittedAt ?? this.scenarioStartedAt,
    excludeBody
  )

  assert.ok(
    body,
    `No retrieve quote email to ${this.submittedEmail} contained "${expectedText}" after all retries — see attached attempt log`
  )
  assert.ok(
    body.includes(`NRL reference: ${this.nrfReference}`),
    `Expected email body to include "NRL reference: ${this.nrfReference}" but got:\n${body}`
  )
  this.retrieveQuoteEmailBody = body
}

Then(
  'I have been sent the retrieve quote email',
  { timeout: findNotifyEmailTimeoutMs },
  /** @this {PlaywrightWorld} */
  async function () {
    await captureRetrieveQuoteEmail.call(this)
  }
)

Then(
  'I have been sent a new retrieve quote email',
  { timeout: findNotifyEmailTimeoutMs },
  /** @this {PlaywrightWorld} */
  async function () {
    await captureRetrieveQuoteEmail.call(this, this.retrieveQuoteEmailBody)
  }
)

Then(
  'I have been sent the request to use confirmation email',
  { timeout: findNotifyEmailTimeoutMs },
  /** @this {PlaywrightWorld} */
  async function () {
    assert.ok(
      this.nrfReference,
      'No NRL reference was captured earlier in this scenario'
    )
    assert.ok(
      this.requestToUseEmail,
      'No request to use email: the confirmation email goes to the account that submitted the request to use, so submit it earlier in this scenario'
    )
    // The email goes to the email address of the Defra ID account that
    // submitted the request to use, not to the quote's, so it is looked up
    // there and not at whichever account is signed in now. The operations
    // email can go to the same address with the same link, but not as the
    // target of a Markdown link, hence the closing bracket
    const expectedText = `/request-to-use/commitment-certificate/${this.nrfReference})`
    const recipient = this.requestToUseEmail
    const body = await findNotifyEmail(
      this,
      recipient,
      expectedText,
      this.quoteSubmittedAt ?? this.scenarioStartedAt
    )

    assert.ok(
      body,
      `No request to use confirmation email to ${recipient} contained "${expectedText}" after all retries — see attached attempt log`
    )
    assert.ok(
      body.includes(`NRL reference: ${this.nrfReference}`),
      `Expected email body to include "NRL reference: ${this.nrfReference}" but got:\n${body}`
    )
    assert.ok(
      body.includes('Download your commitment certificate'),
      'Expected the email to link to the commitment certificate'
    )
    this.certificateEmailBody = body
  }
)

// Where the backend sends the Natural England operations email outside
// production, unless the environment under test configures another address
const NE_OPERATIONS_EMAIL_ADDRESS =
  process.env.NE_OPERATIONS_EMAIL_ADDRESS ?? SEED_EMAIL

Then(
  'the Natural England operations team has been sent the new certificate email',
  { timeout: findNotifyEmailTimeoutMs },
  /** @this {PlaywrightWorld} */
  async function () {
    assert.ok(
      this.nrfReference,
      'No NRL reference was captured earlier in this scenario'
    )
    assert.ok(
      this.defraIdUser,
      'No Defra ID user signed in earlier in this scenario'
    )
    assert.ok(
      this.quoteLpaNames,
      'No quote was seeded earlier in this scenario, so its LPAs are not known'
    )
    // The address is shared by every run, so the reference line identifies
    // this scenario's email. The developer's quote and certificate emails
    // to the same address also carry that line, so match the line after it,
    // which only the operations email has
    const expectedText = `NRL reference: ${this.nrfReference}\nDeveloper email address:`
    const body = await findNotifyEmail(
      this,
      NE_OPERATIONS_EMAIL_ADDRESS,
      expectedText,
      this.quoteSubmittedAt ?? this.scenarioStartedAt
    )

    assert.ok(
      body,
      `No Natural England operations email to ${NE_OPERATIONS_EMAIL_ADDRESS} contained "${expectedText}" after all retries — see attached attempt log`
    )
    for (const expected of [
      `Developer email address: ${this.defraIdUser.email}`,
      // The whole line, so an extra LPA would fail the check
      `\nLocal planning authorities: ${this.quoteLpaNames.join(', ')}\n`,
      `/request-to-use/commitment-certificate/${this.nrfReference}`
    ]) {
      assert.ok(
        body.includes(expected),
        `Expected the operations email to include "${expected}" but got:\n${body}`
      )
    }
  }
)

When(
  'I open the commitment certificate link in the email',
  /** @this {PlaywrightWorld} */
  async function () {
    assert.ok(
      this.certificateEmailBody,
      'No commitment certificate email body was captured earlier in this scenario'
    )
    // Only the path is used, so the link works whatever host the email names
    const linkMatch = this.certificateEmailBody.match(
      /https?:\/\/[^\s)\]>]*?(\/request-to-use\/commitment-certificate\/[^\s)\]>]+)/
    )
    assert.ok(
      linkMatch,
      `Expected the email to contain a commitment certificate link but found none:\n${this.certificateEmailBody}`
    )
    await this.pageObjects.commitmentCertificatePage.open(
      linkMatch[1].replace('/request-to-use/commitment-certificate/', '')
    )
  }
)

// For a scenario that has not read the confirmation email, for example one
// whose account holds an address Notify cannot deliver to
When(
  'I open my commitment certificate',
  /** @this {PlaywrightWorld} */
  async function () {
    assert.ok(
      this.nrfReference,
      'No NRL reference was captured earlier in this scenario'
    )
    await this.pageObjects.commitmentCertificatePage.open(this.nrfReference)
  }
)

When(
  'I sign in to Defra ID with my other account and am refused the commitment certificate',
  { timeout: 120_000 },
  /** @this {PlaywrightWorld} */
  async function () {
    const forbidden = this.page.waitForResponse(
      (response) =>
        response.url().includes('/request-to-use/commitment-certificate/') &&
        response.status() === 403,
      { timeout: 60_000 }
    )
    await signInWithNamedAccount(this, { name: 'other' })
    await forbidden
  }
)

Then(
  'I should see my commitment certificate',
  /** @this {PlaywrightWorld} */
  async function () {
    const heading = this.pageObjects.commitmentCertificatePage.pageHeading
    await waitForVisible(
      this.page,
      heading,
      'the commitment certificate heading'
    )
    assert.equal(
      (await heading.textContent()).trim(),
      'Nature restoration levy – commitment certificate'
    )
    assert.ok(
      (await this.page.content()).includes(this.nrfReference),
      `Expected the commitment certificate to show ${this.nrfReference}`
    )
  }
)

Then(
  'I should not see a commitment certificate',
  /** @this {PlaywrightWorld} */
  async function () {
    const heading = this.pageObjects.commitmentCertificatePage.pageHeading
    await waitForVisible(this.page, heading, 'the error page heading')
    assert.notEqual(
      (await heading.textContent()).trim(),
      'Nature restoration levy – commitment certificate'
    )
    assert.ok(
      !(await this.page.content()).includes(this.nrfReference),
      'Expected the page to show nothing of the certificate'
    )
  }
)

When(
  'I get a new link',
  /** @this {PlaywrightWorld} */
  async function () {
    await this.pageObjects.linkExpiredPage.getNewLink()
  }
)

When(
  'I follow the magic link in the email',
  /** @this {PlaywrightWorld} */
  async function () {
    await followMagicLink.call(this)
  }
)

Then(
  'I should see the review and amend quote details page',
  /** @this {PlaywrightWorld} */
  async function () {
    const heading = this.pageObjects.reviewQuoteDetailsPage.pageHeading
    await waitForVisible(
      this.page,
      heading,
      'the review and amend quote details heading'
    )
    assert.equal(
      (await heading.textContent()).trim(),
      `Review and amend the quote details for ${this.nrfReference}`
    )
  }
)

/** @this {PlaywrightWorld} */
async function followRequestToUseLink() {
  assert.ok(
    this.confirmationEmailBody,
    'No confirmation email body was captured earlier in this scenario'
  )

  // Only the path and query are used, so the link works whatever host the email names.
  const linkMatch = this.confirmationEmailBody.match(
    /https?:\/\/[^\s)\]>]*?(\/request-to-use\/enter-nrl-reference\?[^\s)\]>]+)/
  )
  assert.ok(
    linkMatch,
    `Expected the quote email to contain a request to use link but found none:\n${this.confirmationEmailBody}`
  )

  await this.pageObjects.enterNrlReferencePage.open(linkMatch[1])
}

/** @this {PlaywrightWorld} */
async function continueWithPrefilledReference() {
  await this.pageObjects.enterNrlReferencePage.nrlReferenceInput.waitFor({
    state: 'visible'
  })
  assert.equal(
    await this.pageObjects.enterNrlReferencePage.prefilledReference,
    this.nrfReference
  )
  await clickContinue(this.page)
}

/** @this {PlaywrightWorld} */
async function followMagicLink() {
  assert.ok(
    this.retrieveQuoteEmailBody,
    'No retrieve quote email body was captured earlier in this scenario'
  )

  // Only the path is used, so the link works whatever host the email names.
  const linkMatch = this.retrieveQuoteEmailBody.match(
    new RegExp(
      `https?://[^\\s)\\]>]*?(/request-to-use/retrieve/${this.nrfReference}/[\\w-]+)`
    )
  )
  assert.ok(
    linkMatch,
    `Expected the email body to contain a magic link for ${this.nrfReference} but found none:\n${this.retrieveQuoteEmailBody}`
  )

  await this.pageObjects.reviewQuoteDetailsPage.open(linkMatch[1])
}

Given(
  'I am on the review and amend quote details page for my quote',
  { timeout: 120_000 },
  /** @this {PlaywrightWorld} */
  async function () {
    await followRequestToUseLink.call(this)
    await continueWithPrefilledReference.call(this)
    this.submittedEmail ??= SEED_EMAIL
    await this.pageObjects.emailPage.fillEmail(this.submittedEmail)
    await clickContinue(this.page)
    await captureRetrieveQuoteEmail.call(this)
    await followMagicLink.call(this)
    const heading = this.pageObjects.reviewQuoteDetailsPage.pageHeading
    await waitForVisible(
      this.page,
      heading,
      'the review and amend quote details heading'
    )
  }
)

Then(
  'I should see {string} for {string} on the review and amend quote details page',
  /** @this {PlaywrightWorld} */
  async function (value, key) {
    await assertSummaryRow(
      this.pageObjects.reviewQuoteDetailsPage,
      key,
      expectedRowValue(this, value)
    )
  }
)

When(
  'I follow the {string} link',
  /** @this {PlaywrightWorld} */
  async function (name) {
    await this.page.getByRole('link', { name }).click()
  }
)

When(
  'I click Change for {string} on the review and amend quote details page',
  /** @this {PlaywrightWorld} */
  async function (key) {
    await this.pageObjects.reviewQuoteDetailsPage.changeLink(key).click()
  }
)

When(
  'I note the number of housing units',
  /** @this {PlaywrightWorld} */
  async function () {
    const value = this.pageObjects.reviewQuoteDetailsPage.summaryRowValue(
      'Number of housing units'
    )
    await waitForVisible(this.page, value, 'the number of housing units')
    const units = Number((await value.textContent()).trim())
    assert.ok(
      Number.isInteger(units) && units > 0,
      `Expected a positive whole number of housing units but got "${await value.textContent()}"`
    )
    this.housingUnits = units
  }
)

// Until inflation is applied, the inflation-adjusted amount equals the
// provisional amount: both are the base charge per unit times the units.
const expectedLevyAmount = (baseChargePerUnit, units) =>
  new Intl.NumberFormat('en-GB', {
    style: 'currency',
    currency: 'GBP',
    maximumFractionDigits: 0
  }).format(baseChargePerUnit * units)

/**
 * The first pound amount in some text, e.g. 12345.67 for "Amount: £12,345.67 (plus VAT)".
 * @param {string} text
 * @returns {number} NaN when the text has no pound amount
 */
function poundsIn(text) {
  const match = /£([\d,]+(?:\.\d+)?)/.exec(text)
  return match ? Number(match[1].replaceAll(',', '')) : Number.NaN
}

/**
 * Asserts both levy amount headings on the page object match the amount
 * recalculated from the noted number of housing units.
 * @this {PlaywrightWorld}
 * @param {{ provisionalAmountHeading: import('playwright').Locator, inflationAdjustedAmountHeading: import('playwright').Locator }} pageObject
 */
async function assertLevyAmounts(pageObject) {
  const expectedAmount = expectedLevyAmount(
    this.baseChargePerUnit,
    this.housingUnits
  )

  await waitForVisible(
    this.page,
    pageObject.provisionalAmountHeading,
    'the provisional levy amount'
  )
  assert.equal(
    (await pageObject.provisionalAmountHeading.textContent()).trim(),
    `Provisional nature restoration levy amount: ${expectedAmount} (plus VAT)`
  )
  assert.equal(
    (await pageObject.inflationAdjustedAmountHeading.textContent()).trim(),
    `Inflation-adjusted nature restoration levy amount: ${expectedAmount} (plus VAT)`
  )
}

Then(
  'I should see the levy amounts for my number of housing units',
  /** @this {PlaywrightWorld} */
  async function () {
    assert.ok(
      this.housingUnits,
      'No number of housing units was noted earlier in this scenario'
    )

    await waitForVisible(
      this.page,
      this.page.locator('h1', {
        hasText: 'Do you accept this nature restoration levy amount?'
      }),
      'the accept levy heading'
    )

    // The read this page has no attribute, so keep the value for its step
    this.baseChargePerUnit =
      await this.pageObjects.acceptLevyPage.getBaseChargePerUnit()
    assert.ok(
      this.baseChargePerUnit > 0,
      'Expected the accept levy page to expose a positive base charge per unit'
    )

    await assertLevyAmounts.call(this, this.pageObjects.acceptLevyPage)
  }
)

Then(
  'I should see the read this page content',
  /** @this {PlaywrightWorld} */
  async function () {
    assert.ok(
      this.housingUnits,
      'No number of housing units was noted earlier in this scenario'
    )
    assert.ok(
      this.nrfReference,
      'No NRL reference was noted earlier in this scenario'
    )
    assert.ok(
      this.baseChargePerUnit,
      'No base charge per unit was read from the accept levy page earlier in this scenario'
    )

    await waitForVisible(
      this.page,
      this.page.locator('h1', {
        hasText:
          'Details to read before you request to use the nature restoration levy'
      }),
      'the read this heading'
    )

    await assertLevyAmounts.call(this, this.pageObjects.readThisPage)

    const { emailLink, habitatsLink, callChargesLink, instalmentPlansLink } =
      this.pageObjects.readThisPage

    await waitForVisible(this.page, emailLink, 'the Natural England email link')
    assert.equal(
      await emailLink.getAttribute('href'),
      `mailto:enquiries@naturalengland.org.uk?subject=${this.nrfReference}`
    )

    assert.equal(await habitatsLink.getAttribute('target'), '_blank')
    assert.equal(
      await callChargesLink.getAttribute('href'),
      'https://www.gov.uk/call-charges'
    )
    // Guidance pages that are not published yet link to a placeholder
    assert.equal(await instalmentPlansLink.getAttribute('href'), '#')
  }
)

Then(
  'I continue from the {string} page',
  { timeout: 60_000 },
  /** @this {PlaywrightWorld} */
  async function (heading) {
    const h1 = this.page.locator('h1', { hasText: heading })
    await waitForVisible(this.page, h1, `heading "${heading}"`, {
      timeoutMs: 30_000
    })
    await clickContinue(this.page)
  }
)
