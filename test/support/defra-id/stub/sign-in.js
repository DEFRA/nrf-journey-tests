/**
 * Signs in on the stub's authorize page by choosing the user's link. The user
 * must have been registered before this page was rendered.
 *
 * The link has the email address in its query string unencoded, so the stub
 * reads the "+" in an address like name+tag@example.com as a space and rejects
 * the user. The link is followed with the address encoded instead.
 * @param {object} options
 * @param {import('playwright').Page} options.page
 * @param {string} options.email
 */
export async function signInWithStub({ page, email }) {
  const href = await page
    .locator(`a[href*="user=${email}"]`)
    .getAttribute('href')
  const encodedHref = href.replace(
    /user=[^&]*/,
    `user=${encodeURIComponent(email)}`
  )
  await page.goto(new URL(encodedHref, page.url()).href)
}
