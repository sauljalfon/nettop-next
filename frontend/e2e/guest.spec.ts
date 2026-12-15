import {
  E2E_PASSWORD,
  expect,
  guestPage,
  openSignIn,
  test,
  type Page,
} from './fixtures'
import { fitted, railButton } from './helpers'

// Guest Viewer (GV-01…GV-03): the test server lets guests read
// (cmd/testserver: guests on). A page with no session opens the frame as a
// Viewer; the account circle signs in, Sign out returns to the guest.

test.use({ viewport: { width: 1536, height: 864 } })

const GUEST = 'Sign in to change this.'
const accountButton = (page: Page) => page.getByTestId('account-button')

/** The circle says Guest, and the map is on screen. */
async function isGuest(page: Page) {
  await fitted(page)
  await expect(accountButton(page)).toHaveAccessibleName('Guest, not signed in')
  await expect(accountButton(page)).toContainText('Guest')
}

test('GV-01 no session: the map, the circle says Guest, Add is off with "Sign in to change this."', async ({
  browser,
  laneURL,
  viewport,
}) => {
  const page = await guestPage(browser, laneURL, viewport)
  await page.goto('/')
  await expect(page.getByTestId('sign-in')).toHaveCount(0)
  await isGuest(page)
  const add = railButton(page, 'Add')
  await expect(add).toHaveAttribute('aria-disabled', 'true')
  await expect(add).toHaveAttribute('title', GUEST)
  await expect(add.locator('.rail-lock')).toHaveCount(1)
  // The circle's menu: Sign in… and the settings, nothing that needs an account.
  await accountButton(page).click()
  await expect(
    page.getByRole('menu', { name: 'Account' }).getByRole('menuitem'),
  ).toHaveText(['Sign in…', 'Settings'])
  await page.keyboard.press('Escape')
  await page.context().close()
})

test('GV-02 circle → Sign in… as a Planner: initials and Add without the lock; Sign out → Guest again, the map still shown', async ({
  browser,
  laneURL,
  viewport,
}) => {
  const page = await guestPage(browser, laneURL, viewport)
  await page.goto('/')
  await isGuest(page)
  const form = await openSignIn(page)
  await form.getByLabel('Username').fill('planner.e2e')
  await form.getByLabel('Password').fill(E2E_PASSWORD)
  await form.getByRole('button', { name: 'Sign in', exact: true }).click()
  await fitted(page)
  await expect(accountButton(page)).toContainText('PP')
  await expect(accountButton(page)).toContainText('Pat Planner')
  // Add: no role lock (on Installed it only asks for a plan).
  const add = railButton(page, 'Add')
  await expect(add.locator('.rail-lock')).toHaveCount(0)
  await expect(add).not.toHaveAttribute('title', GUEST)
  await accountButton(page).click()
  await page
    .getByRole('menu', { name: 'Account' })
    .getByRole('menuitem', { name: 'Sign out' })
    .click()
  await expect(page.getByTestId('sign-in')).toHaveCount(0)
  await isGuest(page)
  await expect(page.locator('.status-line')).toContainText('You signed out.')
  await expect(railButton(page, 'Add')).toHaveAttribute('title', GUEST)
  await page.context().close()
})

test('GV-03 Back on the sign-in page returns to the map', async ({
  browser,
  laneURL,
  viewport,
}) => {
  const page = await guestPage(browser, laneURL, viewport)
  await page.goto('/')
  await isGuest(page)
  const form = await openSignIn(page)
  await form.getByRole('button', { name: 'Back' }).click()
  await expect(page.getByTestId('sign-in')).toHaveCount(0)
  await isGuest(page)
  // The focus returns to the circle that opened the page.
  await expect(accountButton(page)).toBeFocused()
  await page.context().close()
})
