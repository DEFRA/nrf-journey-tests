// The shared inbox the journey tests read email from. Notify delivers only to
// addresses allowed for its key, so an address a test sends to must be this
// one, a fixed alias of it that the Notify service allows, or one of the real
// test accounts' addresses.
export const SEED_EMAIL = 'nrfjourneytests@gmail.com'

/**
 * A fixed alias of the shared test mailbox: Gmail delivers everything after
 * the `+` to the same inbox, while Notify treats each alias as an address of
 * its own, so each can be allowed for the key.
 * @param {string} tag - what the address is for, such as the user type of the account that holds it
 * @returns {string} the email address
 */
export const seedMailboxAddress = (tag) => SEED_EMAIL.replace('@', `+${tag}@`)
