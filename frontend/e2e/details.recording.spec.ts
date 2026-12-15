import { expect, test, type Page } from './fixtures'
import { tokenColor } from './tokens'
import {
  chooseMore,
  fitted,
  openEquipmentPage,
  openRackInPhysical,
} from './helpers'
import {
  addSwitch,
  freeUnit,
  getPlan,
  installedRevision,
  newPlan,
  record,
  unique,
} from './plan-api'

const shot = (page: Page, name: string) =>
  page.screenshot({ path: `test-results/fd-${name}.png` })
/** The equipment page's Edit details link, at the end of its details line. */
const editLink = (page: Page) =>
  page.getByTestId('equipment-details').getByRole('button', {
    name: 'Edit details',
  })
const form = (page: Page) => page.getByTestId('details-form')

/** The equipment's page in Physical, through Explore (the page has Edit details and the ⋯ menu). */
async function inspect(page: Page, id: string, name = id.toUpperCase()) {
  await openEquipmentPage(page, name)
}
test('FD-04 a direct fix on Installed: Edit details saves, the inspector shows it at once, and History lists it with its note', async ({
  page,
  request,
}) => {
  const revision = await installedRevision(request)
  await page.goto('/')
  await fitted(page)
  await inspect(page, 'agg-12')
  await editLink(page).click()
  await expect(form(page).getByLabel('Manufacturer')).toBeVisible()
  await expect(form(page).getByLabel('Name')).toBeFocused()
  await form(page).getByLabel('Manufacturer').fill('Cisco')
  await form(page).getByLabel('Serial number').fill('FD-SN-15')
  await form(page).getByLabel('Status').selectOption('maintenance')
  await form(page)
    .getByLabel('Why (optional, kept in history)')
    .fill('Asset audit')
  await shot(page, 'edit-form')
  await form(page).getByRole('button', { name: 'Save fix' }).click()
  await expect(form(page)).toHaveCount(0)
  // Shown at once, without a reload (the revision did not change): the form opens with the fix.
  await editLink(page).click()
  await expect(form(page).getByLabel('Manufacturer')).toHaveValue('Cisco')
  await expect(form(page).getByLabel('Serial number')).toHaveValue('FD-SN-15')
  await expect(form(page).getByLabel('Status')).toHaveValue('maintenance')
  await page.keyboard.press('Escape')
  await expect(form(page)).toHaveCount(0)
  expect(await installedRevision(request)).toBe(revision)

  await chooseMore(page, 'History')
  await expect(
    page.getByRole('complementary', { name: 'Equipment history' }),
  ).toBeVisible()
  const fixes = page.getByTestId('history-fixes').locator('li')
  await expect(fixes).toHaveCount(3)
  await expect(page.getByTestId('history-fixes')).toContainText('Manufacturer')
  await expect(page.getByTestId('history-fixes')).toContainText('Asset audit')
  await shot(page, 'history')
})

test('FD-04 a refused fix keeps the form open with the reason; Escape closes it and returns focus', async ({
  page,
}) => {
  await page.goto('/')
  await fitted(page)
  await inspect(page, 'agg-12')
  const button = editLink(page)
  await button.click()
  await form(page).getByLabel('Name').fill('AGG-08')
  await form(page).getByRole('button', { name: 'Save fix' }).click()
  await expect(form(page).getByTestId('edit-error')).toContainText(
    'AGG-08 already exists',
  )
  await expect(form(page)).toBeVisible()
  // The name is changed, so Escape asks before it is dropped.
  await page.keyboard.press('Escape')
  await page
    .getByRole('group', { name: 'Discard changes' })
    .getByRole('button', { name: 'Discard' })
    .click()
  await expect(form(page)).toHaveCount(0)
  await expect(button).toBeFocused()
})

test('FD-04 in a plan: a proposed switch is edited with update_details (and its Name with rename_equipment); installed equipment only shows a hint', async ({
  page,
  request,
}) => {
  const id = await newPlan(request, unique('Details'))
  const sw = await addSwitch(
    request,
    id,
    'rack-a03',
    'EDGE-40',
    await freeUnit(request, 'rack-a03'),
    24,
  )
  await page.goto(`/?plan=${id}`)
  await fitted(page)
  await inspect(page, sw, 'EDGE-40')
  await editLink(page).click()
  await expect(form(page).getByLabel('Name')).toHaveValue('EDGE-40')
  await form(page).getByLabel('Model').fill('C9300-48P')
  await form(page).getByRole('button', { name: 'Save in plan' }).click()
  await expect(form(page)).toHaveCount(0)
  await editLink(page).click()
  await expect(form(page).getByLabel('Model')).toHaveValue('C9300-48P')
  await page.keyboard.press('Escape')
  await expect(form(page)).toHaveCount(0)
  const plan = await getPlan(request, id)
  expect(JSON.stringify(plan.details)).toContain('C9300-48P')

  await inspect(page, 'agg-03')
  await editLink(page).click()
  await expect(form(page)).toHaveCount(0)
  await expect(page.getByTestId('equipment-details-box')).toContainText(
    'Details of installed equipment are fixed on Installed',
  )
})

test('P2-3 rename equipment the plan adds: the name saves in the plan, shows on the page, undoes from Changes, and is recorded', async ({
  page,
  request,
}) => {
  const id = await newPlan(request, unique('Rename'))
  const name = unique('Lab')
  const sw = await addSwitch(
    request,
    id,
    'rack-a03',
    'REN-1',
    await freeUnit(request, 'rack-a03'),
  )
  await page.goto(`/?plan=${id}`)
  await fitted(page)
  const title = () =>
    page.locator('[data-testid="equipment-bar"] [aria-current="page"]')
  const changes = page.getByRole('complementary', { name: 'Changes & plans' })
  const edit = async () => {
    await openEquipmentPage(page, 'REN-1')
    await editLink(page).click()
  }

  // Only the name: rename_equipment, no details.
  await edit()
  await form(page).getByLabel('Name').fill(name)
  await form(page).getByRole('button', { name: 'Save in plan' }).click()
  await expect(form(page)).toHaveCount(0)
  let plan = await getPlan(request, id)
  expect(plan.renames).toEqual([{ id: sw, name }])
  expect(plan.details ?? []).toHaveLength(0)
  await expect(title()).toContainText(name)

  // The Changes drawer has the line, and Undo brings the name back.
  await page.getByRole('button', { name: /^Changes/ }).click()
  await expect(changes).toContainText(`${name} · Renamed from REN-1`)
  await expect(changes).toContainText('REN-1 · access switch')
  await changes
    .getByTestId('change-line')
    .filter({ hasText: 'Renamed from REN-1' })
    .getByRole('button', { name: 'Undo this change' })
    .click()
  await expect(changes).not.toContainText('Renamed from REN-1')
  await expect(title()).toContainText('REN-1')
  expect((await getPlan(request, id)).renames ?? []).toHaveLength(0)

  // The name and a detail in one save.
  await edit()
  await form(page).getByLabel('Name').fill(name)
  await form(page).getByLabel('Model').fill('C9300')
  await page.screenshot({ path: 'test-results/p2-3-rename.png' })
  await form(page).getByRole('button', { name: 'Save in plan' }).click()
  await expect(form(page)).toHaveCount(0)
  plan = await getPlan(request, id)
  expect(plan.renames).toEqual([{ id: sw, name }])
  expect(JSON.stringify(plan.details)).toContain('C9300')
  const revision = plan.revision

  // A taken name is refused in the server's words and changes nothing.
  await editLink(page).click()
  await form(page).getByLabel('Name').fill('EDGE-17')
  await form(page).getByRole('button', { name: 'Save in plan' }).click()
  await expect(form(page).getByTestId('edit-error')).toContainText(
    'equipment name already exists in this topology',
  )
  await expect(form(page)).toBeVisible()
  expect((await getPlan(request, id)).revision).toBe(revision)
  await page.keyboard.press('Escape')

  // Recording writes the new name to Installed.
  await record(request, id)
  const installed = await (
    await request.get('/api/topology?context=installed')
  ).json()
  const names = installed.equipment.map((e: { name: string }) => e.name)
  expect(names).toContain(name)
  expect(names).not.toContain('REN-1')
})

test('FD-05 a faulty port: Edit port details in Physical, the jack is hatched, and the detail says faulty', async ({
  page,
}) => {
  await page.goto('/')
  await fitted(page)
  await openRackInPhysical(
    page,
    'Main Campus',
    'Main Distribution',
    'Rack Core 02',
  )
  await page.locator('.rack-block[data-equipment-id="agg-15"]').dblclick()
  const jack = page.locator('[data-endpoint-id="agg-15:p3"]')
  await jack.click()
  const port = page.getByTestId('port-details')
  await port.getByRole('button', { name: 'Edit port details' }).click()
  await form(page).getByLabel('State').selectOption('faulty')
  await form(page).getByLabel('Speed').fill('10G')
  await form(page)
    .getByLabel('Why (optional, kept in history)')
    .fill('Bent pins, module to replace')
  await form(page).getByRole('button', { name: 'Save fix' }).click()
  await expect(form(page)).toHaveCount(0)
  await expect(port).toContainText('faulty')
  await expect(port).toContainText('10G')
  await expect(jack).toHaveAttribute('data-port-state', 'faulty')
  await expect(jack).toHaveClass(/port-state-faulty/)
  await expect(page.getByTestId('legend-state')).toContainText('faulty')
  // The quiet fault (D55): a steel hatch and a small --fault-light dot, no network fill, no link light.
  await expect(jack).not.toHaveAttribute('data-link', /.*/)
  await expect(jack).toHaveCSS('background-image', /repeating-linear-gradient/)
  // The jack is chosen: the one selection fill (D66 R10), the fault's hatch still on it.
  await expect(jack).toHaveCSS(
    'background-color',
    await tokenColor(page, '--select-fill'),
  )
  const dot = await jack.evaluate((el) => {
    const s = getComputedStyle(el, '::after')
    return { color: s.backgroundColor, width: s.width }
  })
  expect(dot).toEqual({
    color: await tokenColor(page, '--fault-light'),
    width: '5px',
  })
  await shot(page, 'faulty-port')
})

test('Model-2 Edit port details takes a typed speed outside the list, and History shows it', async ({
  page,
}) => {
  await page.goto('/')
  await fitted(page)
  await openRackInPhysical(
    page,
    'Main Campus',
    'Main Distribution',
    'Rack Core 02',
  )
  await page.locator('.rack-block[data-equipment-id="agg-15"]').dblclick()
  await page.locator('[data-endpoint-id="agg-15:p4"]').click()
  const port = page.getByTestId('port-details')
  await port.getByRole('button', { name: 'Edit port details' }).click()
  const speed = form(page).getByLabel('Speed')
  await expect(speed).toHaveJSProperty('tagName', 'INPUT')
  await speed.fill('40G QSFP+')
  await form(page).getByRole('button', { name: 'Save fix' }).click()
  await expect(form(page)).toHaveCount(0)
  await expect(port).toContainText('40G QSFP+')
  await chooseMore(page, 'History')
  await expect(page.getByTestId('history-fixes')).toContainText('Speed')
  await expect(page.getByTestId('history-fixes')).toContainText('40G QSFP+')
})
