import {
  APP_HEADERS,
  E2E_PASSWORD,
  apiAs,
  expect,
  request as apiRequest,
  test,
  type APIRequestContext,
  type Browser,
  type Page,
} from './fixtures'
import {
  choosePlan,
  findAggBb,
  fitted,
  openEquipmentPage,
  openPlanMenu,
  railButton,
} from './helpers'
import { openModelsFromPlan } from './models-api'
import { newPlan, unique } from './plan-api'

// M7 Task 6: every screen by role (ID-20…ID-23). The server is the guard; the
// screens only say what this account may not do, and why, in its words.

test.use({ viewport: { width: 1536, height: 864 } })

const VIEWER = 'Viewers can look and trace; ask an Admin for Planner access.'
const NETWORKS = 'Only Admins create, rename, recolour and remove networks.'
const MODELS =
  'Only Admins add and edit device models. Everyone can add from them in a draft.'
const AUDIT =
  "Only Admins read the audit trail. Your own changes are in each equipment's History."
const REQUESTS = 'Only Editors and Admins review requested drafts.'
const USERS =
  'Only Admins see and manage users. Ask an Admin to change your role.'

const statusLast = (page: Page) =>
  page.locator('footer.status-line .status-last')
const editDetails = (page: Page) =>
  page
    .getByTestId('equipment-bar')
    .getByRole('button', { name: 'Edit details' })
const form = (page: Page) => page.getByTestId('details-form')

test('ID-20 a Viewer (the demo’s step 3): Add, Edit details and New draft… are off with the reason; tracing and reading a draft work', async ({
  pageAs,
}) => {
  const page = await pageAs('viewer')
  await page.goto('/')
  await fitted(page)

  // Add: off, the lock and the reason; a click only says why.
  const add = railButton(page, 'Add')
  await expect(add).toHaveAttribute('aria-disabled', 'true')
  await expect(add).toHaveAttribute('title', VIEWER)
  await expect(add.locator('.rail-lock')).toHaveCount(1)
  // Playwright refuses to click an aria-disabled control: force it, as a person's click would land.
  await add.click({ force: true })
  await expect(statusLast(page)).toHaveText(VIEWER)
  await expect(add).toHaveAttribute('aria-expanded', 'false')

  // Edit details on the equipment page: in its place, off, with the reason.
  await openEquipmentPage(page, 'EDGE-17')
  await expect(editDetails(page)).toHaveAttribute('aria-disabled', 'true')
  await expect(editDetails(page)).toHaveAttribute('title', VIEWER)
  await editDetails(page).click({ force: true })
  await expect(form(page)).toHaveCount(0)
  // Each click writes its own line (no fold): the two newest both say why.
  await statusLast(page).click()
  const recent = page
    .getByRole('region', { name: 'Recent messages' })
    .locator('li')
  await expect(recent.nth(0)).toContainText(VIEWER)
  await expect(recent.nth(1)).toContainText(VIEWER)
  await statusLast(page).click()

  // Answer 5a: the site screen's Reset layout is off with the reason.
  await page.goto('/?view=physical')
  await page.getByRole('button', { name: 'Open Main Campus' }).click()
  const reset = page.getByRole('button', { name: 'Reset layout' })
  await expect(reset).toHaveAttribute('aria-disabled', 'true')
  await expect(reset).toHaveAttribute('title', VIEWER)

  // The Plan menu cannot start a draft.
  await openPlanMenu(page)
  const menu = page.getByTestId('plan-menu')
  await expect(
    menu.getByRole('menuitem', { name: 'New draft…' }),
  ).toHaveAttribute('aria-disabled', 'true')
  await expect(menu).toContainText(VIEWER)
  await page.keyboard.press('Escape')

  // Tracing still works.
  await page.getByRole('button', { name: 'Conceptual', exact: true }).click()
  await findAggBb(page, 'EDGE-17')
  await expect(page.getByTestId('trace-page')).toBeVisible()

  // The Expansion draft opens, read-only: Add stays off, no Undo, the foot says why.
  await page.goto('/')
  await fitted(page)
  await choosePlan(page, 'Expansion')
  await expect(railButton(page, 'Add')).toHaveAttribute('aria-disabled', 'true')
  // Entering a plan opens Changes itself (FR-07c); a click on the rail's
  // Changes would close it again.
  const changes = page.getByRole('complementary', { name: 'Changes & plans' })
  await expect(changes).toBeVisible()
  await expect(
    changes.getByRole('button', { name: 'Undo this change' }),
  ).toHaveCount(0)
  await expect(page.getByTestId('changes-foot')).toContainText(VIEWER)
  // New draft in Changes (review I1): in its place, off, with the reason.
  await expect(
    changes.getByRole('button', { name: 'New draft', exact: true }),
  ).toHaveAttribute('aria-disabled', 'true')
})

test('ID-21 a Planner reads networks and device models: no Rename…, Colour…, Remove… or New model, and the line says why', async ({
  pageAs,
  laneURL,
}) => {
  const page = await pageAs('planner')
  await page.goto('/')
  await fitted(page)
  await page
    .getByRole('combobox', { name: 'Show network' })
    .selectOption({ label: 'Manage networks…' })
  const drawer = page.getByLabel('Manage networks', { exact: true })
  await expect(drawer).toBeVisible()
  await expect(drawer.getByTestId('network-row').first()).toBeVisible()
  await expect(drawer.getByRole('button', { name: /^Rename / })).toHaveCount(0)
  await expect(
    drawer.getByRole('button', { name: /^Change the colour of / }),
  ).toHaveCount(0)
  await expect(drawer.getByRole('button', { name: 'Remove…' })).toHaveCount(0)
  await expect(drawer).toContainText(NETWORKS)

  // Device models: read, never made or changed here.
  const planner = await apiAs('planner', laneURL)
  let plan: string | undefined
  try {
    plan = await newPlan(planner, unique('ID-21 models'))
    await openModelsFromPlan(page, plan)
    const models = page.getByTestId('models-page')
    await expect(
      models.getByRole('button', { name: '+ New model' }),
    ).toHaveCount(0)
    await expect(
      models.getByRole('button', { name: 'Save model' }),
    ).toHaveCount(0)
    await expect(models).toContainText(MODELS)
  } finally {
    if (plan)
      await planner.delete(`/api/plans/${plan}`, { headers: APP_HEADERS })
    await planner.dispose()
  }
})

test('ID-22 a Viewer at /?view=users, audit and requests reads each no-access line', async ({
  pageAs,
}) => {
  const page = await pageAs('viewer')
  await page.goto('/?view=users')
  await expect(page.getByText(USERS)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Add user' })).toHaveCount(0)
  // Audit and Requested drafts by address too.
  await page.goto('/?view=audit')
  await expect(page.getByText(AUDIT)).toBeVisible()
  await page.goto('/?view=requests')
  await expect(page.getByText(REQUESTS)).toBeVisible()
  // The account menu leaves Users, Audit and Device models out.
  await page.getByTestId('account-button').click()
  const menu = page.getByRole('menu', { name: 'Account' })
  await expect(menu.getByRole('menuitem', { name: 'Users' })).toHaveCount(0)
  await expect(menu.getByRole('menuitem', { name: 'Audit' })).toHaveCount(0)
})

/** A Planner of this test only (never planner.e2e: other specs use it), signed in on a page. */
async function onePlanner(
  request: APIRequestContext,
  browser: Browser,
  laneURL: string,
) {
  const username = `rosa.${Math.random().toString(36).slice(2, 8)}`
  const first = 'a first password for rosa'
  const made = await request.post('/api/users', {
    data: {
      username,
      displayName: 'Rosa Planner',
      role: 'planner',
      password: first,
    },
  })
  expect(made.status(), await made.text()).toBe(201)
  const { id } = (await made.json()) as { id: string }
  const api = await apiRequest.newContext({
    baseURL: laneURL,
    extraHTTPHeaders: APP_HEADERS,
    storageState: { cookies: [], origins: [] },
  })
  expect(
    (
      await api.post('/api/session', { data: { username, password: first } })
    ).status(),
  ).toBe(200)
  const changed = await api.put('/api/session/password', {
    data: { password: E2E_PASSWORD },
  })
  expect(changed.status(), await changed.text()).toBe(204)
  const context = await browser.newContext({
    baseURL: laneURL,
    viewport: { width: 1536, height: 864 },
    storageState: await api.storageState(),
  })
  const page = await context.newPage()
  const done = async () => {
    await context.close()
    await api.dispose()
    const off = await request.patch(`/api/users/${id}`, {
      data: { active: false },
    })
    expect(off.status(), await off.text()).toBe(200)
  }
  return { id, page, done }
}

test('ID-23 a Planner lowered to Viewer: the next save says the role’s sentence once, and the screen turns read-only without a reload', async ({
  request,
  browser,
  laneURL,
}) => {
  const rosa = await onePlanner(request, browser, laneURL)
  try {
    const page = rosa.page
    await page.goto('/')
    await fitted(page)
    await openEquipmentPage(page, 'EDGE-17')
    // A mark that a reload would wipe.
    await page.evaluate(() => {
      ;(window as unknown as { kept: boolean }).kept = true
    })
    await expect(editDetails(page)).not.toHaveAttribute('aria-disabled', 'true')
    await editDetails(page).click()
    await expect(form(page)).toBeVisible()

    // An Admin lowers her role meanwhile (it applies at her next click).
    const lowered = await request.patch(`/api/users/${rosa.id}`, {
      data: { role: 'viewer' },
    })
    expect(lowered.status(), await lowered.text()).toBe(200)

    await form(page).getByLabel('Serial number').fill('ID-23 not saved')
    await form(page).getByRole('button', { name: 'Save fix' }).click()

    // The server's sentence, in the status line once (T5 M10).
    await expect(statusLast(page)).toHaveText(VIEWER)
    await statusLast(page).click()
    await expect(
      page
        .getByRole('region', { name: 'Recent messages' })
        .getByText(VIEWER, { exact: true }),
    ).toHaveCount(1)

    // Read-only now, with no reload: the form is gone, Edit details is off.
    await expect(form(page)).toHaveCount(0)
    await expect(editDetails(page)).toHaveAttribute('aria-disabled', 'true')
    await expect(railButton(page, 'Add')).toHaveAttribute('title', VIEWER)
    expect(
      await page.evaluate(() => (window as unknown as { kept?: boolean }).kept),
    ).toBe(true)
  } finally {
    await rosa.done()
  }
})
