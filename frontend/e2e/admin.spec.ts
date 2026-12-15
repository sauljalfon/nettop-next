import { readFileSync } from 'node:fs'
import {
  APP_HEADERS,
  openSignIn,
  expect,
  test,
  type APIRequestContext,
  type Page,
} from './fixtures'

// M7 Task 8: Users, Audit and History (ID-40…ID-44), as admin.e2e (the
// worker's session; never signed out here). The tests run in order on one
// lane: ID-40 adds the user the next ones change. Her username is new on every
// run, so a rerun on the same lane adds another. ID-45 (the Audit page right to
// left, the CSV header in Hebrew) is M5d part 8's (D67).

test.use({ viewport: { width: 1536, height: 864 } })
test.describe.configure({ mode: 'serial' })

const NOA = 'Noa Levi'
const username = `noa.l${Date.now().toString(36)}`
const password = 'noa first password'

const usersPage = (page: Page) => page.getByTestId('users-page')
const userRow = (page: Page, name: string) =>
  usersPage(page).locator(`[data-testid="user-row"][data-username="${name}"]`)
const statusLine = (page: Page) => page.locator('.status-line')

async function openUsers(page: Page) {
  await page.goto('/?view=users')
  await expect(usersPage(page).getByTestId('users-table')).toBeVisible()
}

test('ID-40 Add user: an 11-character password is refused; with 12 she is added, and Audit says so first', async ({
  page,
}) => {
  await openUsers(page)
  await usersPage(page).getByRole('button', { name: 'Add user' }).click()
  const dialog = page.getByRole('dialog', { name: 'Add user' })
  await expect(dialog.getByLabel('Display name')).toBeFocused()
  await dialog.getByLabel('Display name').fill(NOA)
  await dialog.getByLabel('Username').fill(username)
  await expect(dialog.getByRole('radio', { name: /^Viewer/ })).toBeChecked()
  await dialog.getByLabel('First password').fill('abcdefghijk')
  await dialog.getByRole('button', { name: 'Add user' }).click()
  await expect(dialog.getByRole('alert')).toHaveText(
    '11 characters. At least 12.',
  )
  await dialog.getByLabel('First password').fill(password)
  await dialog.getByRole('button', { name: 'Add user' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(statusLine(page)).toContainText(`Added ${NOA} as Viewer`)
  const row = userRow(page, username)
  await expect(row).toContainText(NOA)
  await expect(row).toContainText('Never')
  await expect(row).toContainText('Active')

  await page.goto('/?view=audit')
  await expect(page.getByTestId('audit-row').first()).toContainText(
    `Added ${NOA} as a Viewer`,
  )
  await expect(page.getByTestId('audit-row').first()).toContainText('Ada Admin')
})

test('ID-41 the role select makes her a Planner', async ({ page }) => {
  await openUsers(page)
  const role = userRow(page, username).getByRole('combobox', {
    name: `Role of ${NOA}`,
  })
  await role.selectOption('planner')
  await expect(statusLine(page)).toContainText(
    `${NOA} is now a Planner. They see it at their next click.`,
  )
  await page.reload()
  await expect(
    userRow(page, username).getByRole('combobox', { name: `Role of ${NOA}` }),
  ).toHaveValue('planner')
})

test('ID-42 Deactivate…: her open page turns guest; the right password says she is deactivated', async ({
  page,
  browser,
  laneURL,
  viewport,
}) => {
  // Her own browser, signed in (her first sign-in asks for a new password).
  const hers = await browser.newContext({
    baseURL: laneURL,
    viewport,
    storageState: { cookies: [], origins: [] },
  })
  try {
    const signIn = await hers.request.post('/api/session', {
      headers: APP_HEADERS,
      data: { username, password },
    })
    expect(signIn.status(), await signIn.text()).toBe(200)
    const noa = await hers.newPage()
    await noa.goto('/')
    await expect(noa.getByTestId('new-password')).toBeVisible()

    await openUsers(page)
    await userRow(page, username)
      .getByRole('button', { name: 'Deactivate…' })
      .click()
    const confirm = page.getByRole('dialog', { name: `Deactivate ${NOA}?` })
    await expect(confirm).toContainText(
      'They are signed out now and cannot sign in.',
    )
    await confirm.getByRole('button', { name: 'Deactivate' }).click()
    await expect(confirm).toHaveCount(0)
    await expect(statusLine(page)).toContainText(`Deactivated: ${NOA}`)
    await expect(userRow(page, username)).toContainText('Deactivated')
    await expect(
      userRow(page, username).getByRole('button', { name: 'Reactivate' }),
    ).toBeVisible()

    // Her next request finds no session: a guest (Guest Viewer), who signs in from the circle.
    await noa.reload()
    const form = await openSignIn(noa)
    await form.getByLabel('Username').fill(username)
    await form.getByLabel('Password').fill(password)
    await form.getByRole('button', { name: 'Sign in' }).click()
    await expect(form.getByRole('alert')).toHaveText(
      'This account is deactivated. Ask an Admin.',
    )
  } finally {
    await hers.close()
  }
})

test('ID-43 the only Admin cannot become an Editor: the row says why and the select shows Admin again', async ({
  page,
}) => {
  await openUsers(page)
  const me = userRow(page, 'admin.e2e')
  await expect(me).toContainText('(you)')
  await expect(me.getByRole('button', { name: 'Deactivate…' })).toBeDisabled()
  const role = me.getByRole('combobox', { name: 'Role of Ada Admin' })
  await role.selectOption('editor')
  await expect(usersPage(page).getByRole('alert')).toHaveText(
    'There must always be at least one active Admin.',
  )
  await expect(role).toHaveValue('admin')
  await expect(role).toHaveAttribute('aria-invalid', 'true')
})

/** EDGE-17's serial number in Installed (empty when it has none). */
async function edgeSerial(request: APIRequestContext): Promise<string> {
  const response = await request.get('/api/topology?context=installed')
  const snapshot = (await response.json()) as {
    equipment: { id: string; serialNumber?: string }[]
  }
  return snapshot.equipment.find((e) => e.id === 'edge-17')?.serialNumber ?? ''
}

async function fixSerial(request: APIRequestContext, serial: string) {
  const response = await request.patch('/api/installed/equipment/edge-17', {
    data: { details: { serialNumber: serial } },
  })
  expect(response.status(), await response.text()).toBe(200)
}

test('ID-44 Audit: a direct fix of EDGE-17 under Direct fix names Ada Admin; EDGE-17 opens its History; Export CSV has the line', async ({
  page,
  request,
}) => {
  const before = await edgeSerial(request)
  const serial = `FOC-E2E-${Date.now().toString(36).toUpperCase()}`
  await fixSerial(request, serial)
  try {
    const line = `Fixed the details of EDGE-17: Serial number ${serial}`
    const filtered = async () => {
      await page.goto('/?view=audit')
      await page
        .getByTestId('audit-page')
        .getByRole('combobox', { name: 'What' })
        .selectOption('fix')
      const first = page.getByTestId('audit-row').first()
      await expect(first).toContainText(line)
      return first
    }
    const first = await filtered()
    await expect(first).toContainText('Ada Admin')
    await expect(first).toContainText('Direct fix')

    // EDGE-17 opens the equipment with its History in the dock.
    await first.getByRole('button', { name: 'EDGE-17' }).click()
    const history = page.getByRole('complementary', {
      name: 'Equipment history',
    })
    await expect(history).toBeVisible()
    const fix = history.getByTestId('history-fixes').locator('li').first()
    await expect(fix).toContainText(serial)
    await expect(fix.getByTestId('history-who')).toContainText('Ada Admin · ')
    await expect(history).toContainText(
      'Who and when for every entry. Entries from before accounts keep what was typed then.',
    )

    // Export CSV: the header, then that line.
    await filtered()
    const downloading = page.waitForEvent('download')
    await page
      .getByTestId('audit-page')
      .getByRole('button', { name: 'Export CSV' })
      .click()
    const file = await (await downloading).path()
    const rows = readFileSync(file, 'utf8')
      .replace(/^\uFEFF/, '')
      .split('\r\n')
    expect(rows[0]).toBe('When,Who,Kind,What')
    expect(rows[1]).toContain(',Ada Admin,Direct fix,')
    expect(rows[1]).toContain(line)
  } finally {
    await fixSerial(request, before)
  }
})
