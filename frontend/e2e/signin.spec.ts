import {
  APP_HEADERS,
  E2E_PASSWORD,
  guestPage,
  openSignIn,
  restorePassword,
  expect,
  test,
  type Page,
} from './fixtures'
import { fitted } from './helpers'

// M7 Task 5: sign in, the account menu, settings per account (ID-01…ID-06).
// Every other spec runs signed in (fixtures.ts: the worker's admin.e2e
// session); here a page with no cookie is a guest (Guest Viewer: the test
// server lets guests read), who reaches the sign-in page from the account
// circle. admin.e2e is never signed out (one session per worker): signing out
// is done as others.

test.use({ viewport: { width: 1536, height: 864 } })

const signInPage = (page: Page) => page.getByTestId('sign-in')
const accountButton = (page: Page) => page.getByTestId('account-button')

async function signIn(page: Page, username: string, password: string) {
  const form = signInPage(page)
  await form.getByLabel('Username').fill(username)
  await form.getByLabel('Password').fill(password)
  await form.getByRole('button', { name: 'Sign in' }).click()
}

async function openAccountMenu(page: Page) {
  await accountButton(page).click()
  return page.getByRole('menu', { name: 'Account' })
}

test('ID-01 a wrong password shows the server’s sentence, and the page stays', async ({
  browser,
  laneURL,
  viewport,
}) => {
  const page = await guestPage(browser, laneURL, viewport)
  await page.goto('/')
  await openSignIn(page)
  await expect(
    signInPage(page).getByRole('heading', { name: 'Sign in' }),
  ).toBeVisible()
  await expect(signInPage(page).getByLabel('Username')).toBeFocused()
  await expect(signInPage(page)).toContainText(
    'No account, or forgot the password? Ask an Admin. Net-Top sends no email.',
  )
  // The test lane serves no self-signed certificate: no certificate note.
  await expect(page.getByTestId('certificate-note')).toHaveCount(0)
  // An empty form is said, never sent.
  let posts = 0
  page.on('request', (r) => {
    if (r.method() === 'POST' && new URL(r.url()).pathname === '/api/session')
      posts++
  })
  await signInPage(page).getByRole('button', { name: 'Sign in' }).click()
  await expect(signInPage(page).getByRole('alert')).toHaveText(
    'Type your username and password.',
  )
  expect(posts).toBe(0)
  await signIn(page, 'viewer.e2e', 'not the password at all')
  await expect(signInPage(page).getByRole('alert')).toHaveText(
    'The username or the password is wrong.',
  )
  expect(posts).toBe(1)
  await expect(signInPage(page).getByLabel('Password')).toHaveAttribute(
    'aria-invalid',
    'true',
  )
  await expect(page.locator('.studio-header')).toHaveCount(0)
  await page.context().close()
})

test('ID-02 a Planner signs in where the address was: the header names them; the menu has no Users', async ({
  browser,
  laneURL,
  viewport,
}) => {
  const page = await guestPage(browser, laneURL, viewport)
  await page.goto('/?view=inventory')
  await openSignIn(page)
  await signInPage(page).getByLabel('Username').fill('planner.e2e')
  await signInPage(page).getByLabel('Password').fill(E2E_PASSWORD)
  // Enter submits.
  await signInPage(page).getByLabel('Password').press('Enter')
  await expect(accountButton(page)).toContainText('Pat Planner')
  await expect(accountButton(page).locator('small')).toHaveText('Planner')
  // The frame opens at the same address.
  await expect(page).toHaveURL(/view=inventory/)
  await expect(
    page.getByRole('button', { name: 'Inventory', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true')
  const menu = await openAccountMenu(page)
  await expect(menu.getByRole('menuitem')).toHaveText([
    'Settings',
    'Change password…',
    'Sign out',
  ])
  await expect(page.getByTestId('account-menu')).toContainText(
    'planner.e2e · Planner',
  )
  await expect(page.getByTestId('account-menu')).toContainText(
    'Also makes drafts and fixes names and details, and requests approval.',
  )
  // Arrow keys move, Escape closes and gives the focus back.
  await expect(menu.getByRole('menuitem', { name: 'Settings' })).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(
    menu.getByRole('menuitem', { name: 'Change password…' }),
  ).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(menu).toHaveCount(0)
  await expect(accountButton(page)).toBeFocused()
  await page.context().close()
})

test('ID-02b an Admin’s menu has Users, Audit and Device models; Users opens its page over the view, in the address', async ({
  page,
}) => {
  await page.goto('/')
  await fitted(page)
  const menu = await openAccountMenu(page)
  await expect(menu.getByRole('menuitem')).toHaveText([
    'Settings',
    'Users',
    'Audit',
    'Device models',
    'Change password…',
    'Sign out',
  ])
  await menu.getByRole('menuitem', { name: 'Users' }).click()
  await expect(page.getByTestId('users-page')).toBeVisible()
  await expect(page.locator('h1.page-title')).toHaveText('Users')
  await expect(page).toHaveURL(/view=users/)
  await page
    .getByTestId('users-page')
    .getByRole('button', { name: 'Back' })
    .click()
  await expect(page.getByTestId('users-page')).toHaveCount(0)
  await expect(page).not.toHaveURL(/view=users/)
})

test('ID-03 Settings → Dark is saved to the account: another browser signed in as the same user opens in Dark', async ({
  pageAs,
}) => {
  const first = await pageAs('planner')
  try {
    await first.emulateMedia({ colorScheme: 'light' })
    await first.goto('/')
    await fitted(first)
    const menu = await openAccountMenu(first)
    await menu.getByRole('menuitem', { name: 'Settings' }).click()
    await expect(first.locator('.dock')).toContainText(
      'Saved to your account. They follow you to any browser.',
    )
    await first.getByRole('radio', { name: 'Dark', exact: true }).click()
    await expect(first.locator('html')).toHaveAttribute('data-theme', 'dark')
    await expect(first.locator('.status-line')).toContainText(
      'Saved to your account: Theme',
    )
    const second = await pageAs('planner')
    await second.emulateMedia({ colorScheme: 'light' })
    await second.goto('/')
    await fitted(second)
    await expect(second.locator('html')).toHaveAttribute('data-theme', 'dark')
  } finally {
    // Back to what a fresh account had, for the other specs of this lane.
    const reset = await first.request.put('/api/session/settings', {
      headers: APP_HEADERS,
      data: { theme: 'auto' },
    })
    expect(reset.status()).toBe(200)
  }
})

test('ID-04 Sign out → a guest again, with "You signed out." in the status line', async ({
  pageAs,
}) => {
  const page = await pageAs('planner')
  await page.goto('/')
  await fitted(page)
  const menu = await openAccountMenu(page)
  await menu.getByRole('menuitem', { name: 'Sign out' }).click()
  // Guest Viewer: the frame stays, the circle says Guest.
  await expect(accountButton(page)).toHaveAccessibleName('Guest, not signed in')
  await expect(signInPage(page)).toHaveCount(0)
  await expect(page.locator('.status-line')).toContainText('You signed out.')
  // The session is gone: a reload is still a guest.
  await page.reload()
  await fitted(page)
  await expect(accountButton(page)).toHaveAccessibleName('Guest, not signed in')
})

test('ID-05 an Admin resets a Viewer’s password: the open page turns guest within a minute, and the next sign-in asks for a new password', async ({
  pageAs,
  request,
  laneURL,
}) => {
  const page = await pageAs('viewer')
  await page.clock.install()
  await page.goto('/')
  await fitted(page)
  await expect(accountButton(page)).toContainText('Val Viewer')
  const users = (await (await request.get('/api/users')).json()) as {
    id: string
    username: string
  }[]
  const viewer = users.find((u) => u.username === 'viewer.e2e')!
  const temporary = 'a temporary password from the Admin'
  // True from the reset until the lane's password is back.
  let reset = false
  try {
    const resetAnswer = await request.post(`/api/users/${viewer.id}/password`, {
      data: { password: temporary },
    })
    expect(resetAnswer.status(), await resetAnswer.text()).toBe(204)
    reset = true
    // The minute's background check finds the session gone: a guest, told once.
    await page.clock.fastForward('01:01')
    await expect(accountButton(page)).toHaveAccessibleName(
      'Guest, not signed in',
    )
    await expect(page.locator('.status-line')).toContainText(
      'You were signed out. Sign in again.',
    )
    await openSignIn(page)
    await expect(page.getByTestId('sign-in-note')).toHaveText(
      'You were signed out. Sign in again.',
    )
    await signIn(page, 'viewer.e2e', temporary)
    const fresh = page.getByTestId('new-password')
    await expect(
      fresh.getByRole('heading', { name: 'Choose a new password' }),
    ).toBeVisible()
    await expect(fresh).toContainText(
      'An Admin set your password. Choose your own to go on.',
    )
    await expect(fresh.getByRole('button', { name: 'Sign out' })).toBeVisible()
    await expect(page.locator('.studio-header')).toHaveCount(0)
    // Too short first: the page says so before anything is sent.
    await fresh.getByLabel('New password').fill('short one')
    await fresh.getByLabel('Repeat it').fill('short one')
    await fresh.getByRole('button', { name: 'Save and go on' }).click()
    await expect(fresh.getByRole('alert')).toHaveText(
      '9 characters. At least 12.',
    )
    // The lane's password again (it differs from the temporary one), so the
    // other specs still sign in as viewer.e2e.
    await fresh.getByLabel('New password').fill(E2E_PASSWORD)
    await fresh.getByLabel('Repeat it').fill(E2E_PASSWORD)
    await fresh.getByRole('button', { name: 'Save and go on' }).click()
    await expect(accountButton(page)).toContainText('Val Viewer')
    reset = false
  } finally {
    // Only when needed: a wrong sign-in counts toward the lockout.
    if (reset) await restorePassword('viewer', temporary, laneURL)
  }
})

test('ID-06 Change password… with a wrong current password shows "The current password is wrong."', async ({
  pageAs,
}) => {
  const page = await pageAs('planner')
  await page.goto('/')
  await fitted(page)
  const menu = await openAccountMenu(page)
  await menu.getByRole('menuitem', { name: 'Change password…' }).click()
  const dialog = page.getByRole('dialog', { name: 'Change password' })
  await expect(dialog.getByLabel('Current password')).toBeFocused()
  await dialog.getByLabel('Current password').fill('not my password at all')
  await dialog.getByLabel('New password').fill('another long password')
  await dialog.getByLabel('Repeat it').fill('another long password')
  await dialog.getByRole('button', { name: 'Change password' }).click()
  await expect(dialog.getByRole('alert')).toHaveText(
    'The current password is wrong.',
  )
  await expect(dialog.getByLabel('Current password')).toHaveAttribute(
    'aria-invalid',
    'true',
  )
  // Cancel asks before it drops what was typed.
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await page.getByRole('button', { name: 'Discard', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await expect(accountButton(page)).toBeFocused()
})
