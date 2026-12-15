import { expect, test, type Page } from './fixtures'
import {
  addBox,
  BUILDING_A_RACK,
  boxAdd,
  dragAndOpenBox,
  pickAndOpenBox,
} from './add-box'
import { createModel, modelInput } from './models-api'
import {
  fitted,
  openEquipmentPage,
  openRackInPhysical,
  selectEquipment,
  expectNotRefit,
  settledViewport,
  viewport,
} from './helpers'
import { getPlan, newPlan, unique } from './plan-api'

// The test database is shared by every spec in a run, so this spec uses unique
// names, removes what it adds and puts Network A back.
const DEFAULTS = [
  '#2f6fdb',
  '#00a3a3',
  '#c33e94',
  '#7f5bdd',
  '#017ab0',
  '#a252b9',
  '#163f7d',
  '#cddc39',
  '#ee91ca',
  '#c39def',
  '#373ba7',
  '#7f1c51',
]
const rgb = (hex: string) =>
  `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`
const firstUnused = (used: string[]) =>
  DEFAULTS.find((c) => !used.includes(c)) ?? DEFAULTS[used.length % 12]

const select = (page: Page) =>
  page.getByRole('combobox', { name: 'Show network' })
const drawer = (page: Page) =>
  page.getByLabel('Manage networks', { exact: true })
const rows = (page: Page) => drawer(page).getByTestId('network-row')
const rename = (page: Page, name: string) =>
  rows(page)
    .filter({ hasText: name })
    .getByRole('button', { name: `Rename ${name}` })
const field = (page: Page) => drawer(page).getByLabel('Network name')
const errorLine = (page: Page) => drawer(page).getByRole('alert')

async function openDrawer(page: Page) {
  await select(page).selectOption({ label: 'Manage networks…' })
  await expect(drawer(page)).toBeVisible()
}

test.afterEach(async ({ request }) => {
  await request.patch('/api/networks/net-a', {
    data: { name: 'Network A', color: '#2f6fdb' },
  })
})

test('NET-04 adding a network shows it in the selector, the drawer and the add box, in the next default colour', async ({
  page,
  request,
}) => {
  const name = `Network C ${Date.now()}`
  await page.goto('/')
  await fitted(page)
  const before = await viewport(page)

  // Choosing the entry opens the drawer and leaves the filter choice alone.
  await select(page).selectOption('net-a')
  await openDrawer(page)
  await expect(select(page)).toHaveValue('net-a')
  await expect(drawer(page)).toContainText('Networks are shared by every view.')
  await expect(drawer(page)).toContainText(
    'click a swatch to change its colour',
  )
  await expect(drawer(page)).toContainText(
    'A network can be removed only when nothing uses it, counting devices added in any open draft.',
  )
  const before0 = (await (await request.get('/api/topology')).json()).networks
  const colours: string[] = before0.map((n: { color: string }) => n.color)
  const nextHex = firstUnused(colours)
  const existing = await rows(page).count()
  expect(existing).toBeGreaterThanOrEqual(2)
  await expect(rows(page).nth(0)).toHaveText(/Network A.*5 devices/)
  await expect(rows(page).nth(1)).toHaveText(/Network B.*2 devices/)
  const names = (
    await rows(page).locator('.network-name').allTextContents()
  ).map((n) => n.trim())
  const dot = (i: number) => rows(page).nth(i).getByTestId('network-swatch')
  for (let i = 0; i < existing; i++)
    await expect(dot(i)).toHaveCSS('background-color', rgb(colours[i]))

  // A duplicate (ignoring case) is rejected on one line under the field; nothing is added.
  const addRow = drawer(page).getByTestId('network-add-row')
  await addRow.getByRole('button', { name: 'Add network' }).click()
  const newField = drawer(page).getByLabel('Network name')
  // The form shows the colour the new network will get.
  await expect(addRow.getByTestId('network-swatch')).toHaveCSS(
    'background-color',
    rgb(nextHex),
  )
  await expect(drawer(page)).toContainText('It starts with the next colour,')
  await newField.fill('network a')
  await newField.press('Enter')
  await expect(errorLine(page)).toContainText('already used by another network')
  await expect(rows(page)).toHaveCount(existing)

  await newField.fill(name)
  await newField.press('Enter')
  await expect(rows(page)).toHaveCount(existing + 1)
  await expect(rows(page).nth(existing)).toContainText(name)
  await expect(rows(page).nth(existing)).toContainText('0 devices')
  await expect(dot(existing)).toHaveCSS('background-color', rgb(nextHex))
  // On the lane's two networks the next colour is Teal.
  if (existing === 2) expect(nextHex).toBe('#00a3a3')
  await expect(drawer(page).getByLabel('Network name')).toHaveCount(0)
  const created = (await (await request.get('/api/topology')).json()).networks
  expect(created.map((n: { name: string }) => n.name)).toEqual([...names, name])

  // The selector lists it last (before the entry that opens this drawer), the
  // filter is still Network A, and the map did not move or refit.
  await expect(select(page).locator('option')).toHaveText([
    'All networks',
    ...names,
    name,
    'Manage networks…',
  ])
  await expect(select(page)).toHaveValue('net-a')
  // The dock opened beside it: the tree pans sideways only (D66 R11).
  expectNotRefit(before, await settledViewport(page))

  // The add box's Network select offers it.
  const model = await createModel(request, modelInput(unique('NET04')))
  await page.getByRole('button', { name: 'Close Manage networks' }).click()
  await page.getByRole('button', { name: 'Plan: Expansion' }).click()
  await page.getByRole('button', { name: 'Close Changes & plans' }).click()
  await pickAndOpenBox(page, model.name, BUILDING_A_RACK, 10)
  await expect(
    addBox(page).getByLabel('Network').locator('option'),
  ).toContainText(['Choose…', ...names, name])
})

test('NET-05 renaming Network A updates the selector, badges and inspector; its color and the filter stay', async ({
  page,
}) => {
  const renamed = `Campus A ${Date.now()}`
  await page.goto('/')
  await fitted(page)
  await select(page).selectOption('net-a')
  // The tree's panel names the network; EDGE-17 is selected on it.
  await selectEquipment(page, 'EDGE-17')
  await page.getByRole('button', { name: 'Close Equipment inspector' }).click()
  await fitted(page)
  const panel = page.locator('.hierarchy-panel')
  await expect(panel).toContainText('Network A')
  const card = page.locator('[data-card-key="agg-03+agg-08|node-building-a"]')
  const before = await settledViewport(page)
  const surfaceLeft = async () =>
    (await page.locator('.flow-surface').boundingBox())!.x
  const rel = async () => {
    const b = (await card.boundingBox())!
    return { ...b, x: b.x - (await surfaceLeft()) }
  }
  const box = await rel()

  await openDrawer(page)
  await rename(page, 'Network A').click()
  const input = field(page)
  await expect(input).toHaveValue('Network A')

  // Esc cancels; a duplicate and a blank name are rejected on a line under the row.
  await input.fill('Something else')
  await input.press('Escape')
  await expect(rows(page).first()).toContainText('Network A')
  await expect(field(page)).toHaveCount(0)
  await rename(page, 'Network A').click()
  await input.fill('network b')
  await input.press('Enter')
  await expect(errorLine(page)).toContainText('already used by another network')
  await input.fill('   ')
  await input.press('Enter')
  await expect(errorLine(page)).toContainText('Enter a name.')

  await input.fill(renamed)
  await input.press('Enter')
  await expect(rows(page).first()).toContainText(renamed)
  await expect(field(page)).toHaveCount(0)
  await expect(errorLine(page)).toHaveCount(0)

  // Selector: the same network (ID) is still chosen, under its new name.
  await expect(select(page)).toHaveValue('net-a')
  await expect(select(page).locator('option:checked')).toHaveText(renamed)
  // The panel: the new name.
  await expect(panel).toContainText(renamed)
  await expect(rows(page).first().getByTestId('network-swatch')).toHaveCSS(
    'background-color',
    rgb('#2f6fdb'),
  )
  // The map did not refit: the dock opened beside it, so it panned sideways
  // only (D66 R11); the card keeps its height and size.
  expectNotRefit(before, await settledViewport(page))
  const now = await rel()
  expect({ ...now, x: 0 }).toEqual({ ...box, x: 0 })

  // Inspector.
  await page.getByRole('button', { name: 'Close Manage networks' }).click()
  await selectEquipment(page, 'EDGE-17')
  await expect(page.getByTestId('inspector-card')).toContainText(renamed)
})

test('NET-06 renaming and adding work with the mouse alone (✓ and ✕)', async ({
  page,
}) => {
  const stamp = Date.now()
  const renamed = `Mouse A ${stamp}`
  const added = `Mouse C ${stamp}`
  await page.goto('/')
  await fitted(page)
  await openDrawer(page)
  const before = await rows(page).count()

  // ✕ cancels a rename; ✓ saves it.
  await rename(page, 'Network A').click()
  await field(page).fill('Never saved')
  await drawer(page).getByRole('button', { name: 'Cancel rename' }).click()
  await expect(field(page)).toHaveCount(0)
  await expect(rows(page).first()).toContainText('Network A')
  await rename(page, 'Network A').click()
  await field(page).fill(renamed)
  await drawer(page).getByRole('button', { name: 'Save name' }).click()
  await expect(rows(page).first()).toContainText(renamed)
  await expect(select(page).locator('option').nth(1)).toHaveText(renamed)

  // ✕ cancels adding; ✓ adds.
  const addRow = drawer(page).getByTestId('network-add-row')
  await addRow.getByRole('button', { name: 'Add network' }).click()
  await drawer(page).getByLabel('Network name').fill('Never added')
  await drawer(page).getByRole('button', { name: 'Cancel' }).click()
  await expect(rows(page)).toHaveCount(before)
  await expect(
    addRow.getByRole('button', { name: 'Add network' }),
  ).toBeVisible()
  await addRow.getByRole('button', { name: 'Add network' }).click()
  await drawer(page).getByLabel('Network name').fill(added)
  await addRow.getByRole('button', { name: 'Add network' }).click()
  await expect(rows(page)).toHaveCount(before + 1)
  await expect(rows(page).last()).toContainText(added)
})

const picker = (page: Page) => drawer(page).getByTestId('network-picker')
const swatchButton = (page: Page, name: string) =>
  drawer(page).getByRole('button', { name: `Change the colour of ${name}` })
const removeButton = (page: Page, name: string) =>
  rows(page).filter({ hasText: name }).getByRole('button', { name: 'Remove…' })

test('NET-07 a swatch opens the picker: presets, hex, warnings that never refuse, Use saves', async ({
  page,
}) => {
  await page.goto('/')
  await fitted(page)
  await openDrawer(page)
  const swatch = rows(page).first().getByTestId('network-swatch')
  await expect(swatchButton(page, 'Network A')).toHaveAttribute(
    'aria-expanded',
    'false',
  )
  await swatchButton(page, 'Network A').click()
  await expect(swatchButton(page, 'Network A')).toHaveAttribute(
    'aria-expanded',
    'true',
  )
  await expect(picker(page)).toContainText('Colour of Network A')
  await expect(picker(page).getByLabel('Hex colour')).toHaveValue('#2f6fdb')
  await expect(picker(page).getByLabel('Pick any colour')).toBeVisible()
  await expect(picker(page)).toContainText(
    'Easy to tell apart from the other networks and the state colours, in light and in dark.',
  )
  await expect(picker(page)).toContainText('Numbers in white')
  await expect(picker(page).getByRole('button', { name: /#/ })).toHaveCount(12)

  // A preset fills the field.
  await picker(page).getByRole('button', { name: 'Teal #00a3a3' }).click()
  await expect(picker(page).getByLabel('Hex colour')).toHaveValue('#00a3a3')

  // An invalid colour says how to type one and cannot be used.
  await picker(page).getByLabel('Hex colour').fill('#zzz')
  await expect(picker(page)).toContainText(
    'Type a colour as # and six hex digits, like #2f6fdb.',
  )
  await expect(
    picker(page).getByRole('button', { name: 'Use this colour' }),
  ).toBeDisabled()

  // A route-like colour warns, and Use still works.
  await picker(page).getByLabel('Hex colour').fill('#16834b')
  await expect(picker(page).getByRole('status')).toContainText(
    'Looks like the route colour',
  )
  await expect(picker(page).getByRole('status')).toContainText(
    'You can still use it.',
  )
  await page.screenshot({ path: 'test-results/networks-picker.png' })
  await picker(page).getByRole('button', { name: 'Use this colour' }).click()
  await expect(picker(page)).toHaveCount(0)
  await expect(swatch).toHaveCSS('background-color', rgb('#16834b'))

  // Escape closes the picker without saving and focus returns to the swatch.
  await swatchButton(page, 'Network A').click()
  await picker(page).getByLabel('Hex colour').fill('#c33e94')
  await page.keyboard.press('Escape')
  await expect(picker(page)).toHaveCount(0)
  await expect(swatchButton(page, 'Network A')).toBeFocused()
  await expect(swatch).toHaveCSS('background-color', rgb('#16834b'))
})

test('NET-08 Remove… refuses a network that is used and removes one nothing uses', async ({
  page,
  request,
}) => {
  const name = `Unused ${Date.now()}`
  const made = await request.post('/api/networks', { data: { name } })
  expect(made.status()).toBe(201)
  const id = (await made.json()).id as string
  await page.goto('/')
  await fitted(page)
  await openDrawer(page)

  // Used: the refusal names the count and says what to do; OK closes it.
  const usage = await (await request.get('/api/networks/net-a/usage')).json()
  expect(usage.installed).toBeGreaterThan(0)
  await removeButton(page, 'Network A').click()
  const refusal = drawer(page).getByRole('alert')
  await expect(refusal).toContainText(
    `Network A can't be removed. Used by ${usage.installed} device`,
  )
  await expect(refusal).toContainText(
    'Remove those devices in a plan, or remove them from the drafts, first.',
  )
  await page.screenshot({ path: 'test-results/networks-refusal.png' })
  await refusal.getByRole('button', { name: 'OK' }).click()
  await expect(refusal).toHaveCount(0)
  await expect(removeButton(page, 'Network A')).toBeFocused()

  // Unused: confirm, then it is gone from the drawer, the selector and the server.
  await removeButton(page, name).click()
  await expect(drawer(page)).toContainText(
    `Remove ${name}? Nothing uses it, in Installed or in any draft.`,
  )
  await page.screenshot({ path: 'test-results/networks-remove.png' })
  // One open form at a time: opening a picker closes the confirm.
  await swatchButton(page, name).click()
  await expect(drawer(page)).not.toContainText('Nothing uses it')
  await removeButton(page, name).click()
  await drawer(page)
    .getByRole('button', { name: 'Remove', exact: true })
    .click()
  await expect(rows(page).filter({ hasText: name })).toHaveCount(0)
  await expect(select(page).locator('option')).not.toContainText([name])
  const left = (await (await request.get('/api/topology')).json()).networks
  expect(left.map((n: { id: string }) => n.id)).not.toContain(id)
})

test('NET-09 a light colour gives the jacks ink numbers, on the face and the path card', async ({
  page,
  request,
}) => {
  const ink = 'rgb(28, 43, 58)'
  await request.patch('/api/networks/net-a', { data: { color: '#67b4f4' } })
  await page.goto('/')
  await fitted(page)
  await openEquipmentPage(page, 'EDGE-17')
  const cabled = page
    .locator('[data-testid="face-endpoint"][data-state="cabled"]')
    .first()
  await expect(cabled).toHaveCSS('background-color', rgb('#67b4f4'))
  await expect(cabled).toHaveCSS('color', ink)
  // A dark colour keeps white numbers.
  await request.patch('/api/networks/net-a', { data: { color: '#2f6fdb' } })
  await page.reload()
  await openEquipmentPage(page, 'EDGE-17')
  await expect(cabled).toHaveCSS('background-color', rgb('#2f6fdb'))
  await expect(cabled).toHaveCSS('color', 'rgb(255, 255, 255)')
})

test('NET-10 a switch added in a draft keeps its network from being removed, until the draft is deleted', async ({
  page,
  request,
}) => {
  const name = `Drafted ${Date.now()}`
  const made = await request.post('/api/networks', { data: { name } })
  expect(made.status()).toBe(201)
  const net = await made.json()
  // A fresh draft, so the lane's Expansion draft stays as other specs expect.
  const draftName = unique('NET10 draft')
  const plan = await newPlan(request, draftName)
  const model = await createModel(request, modelInput(unique('NET10')))
  try {
    await page.goto(`/?plan=${plan}`)
    await openRackInPhysical(page, 'Main Campus', 'Building A', 'Rack A03')
    await dragAndOpenBox(page, model.name, 'rack-a03', 6)
    await addBox(page).getByLabel('Network').selectOption(net.id)
    await boxAdd(page).click()
    await expect(addBox(page)).toHaveCount(0)
    expect((await getPlan(request, plan)).equipment[0].networkId).toBe(net.id)

    await openDrawer(page)
    await removeButton(page, name).click()
    const refusal = drawer(page).getByRole('alert')
    await expect(refusal).toContainText(
      `${name} can't be removed. Used by 1 device in the draft ${draftName}.`,
    )
    await expect(refusal).toContainText(
      'Remove those devices in a plan, or remove them from the drafts, first.',
    )
    await refusal.getByRole('button', { name: 'OK' }).click()
    expect((await request.delete(`/api/networks/${net.id}`)).status()).toBe(409)
  } finally {
    await request.delete(`/api/plans/${plan}`)
  }
  expect((await request.delete(`/api/networks/${net.id}`)).status()).toBe(204)
})

test('NET-11 removing the network the header shows falls back to the first network', async ({
  page,
  request,
}) => {
  const name = `Header ${Date.now()}`
  const made = await request.post('/api/networks', { data: { name } })
  const id = (await made.json()).id as string
  await page.goto('/')
  await fitted(page)
  await select(page).selectOption(id)
  await expect(select(page)).toHaveValue(id)
  await openDrawer(page)
  // Opening the drawer left the choice alone.
  await expect(select(page)).toHaveValue(id)
  await removeButton(page, name).click()
  await drawer(page)
    .getByRole('button', { name: 'Remove', exact: true })
    .click()
  await expect(rows(page).filter({ hasText: name })).toHaveCount(0)
  await expect(select(page)).toHaveValue('net-a')
  await expect(page.locator('.hierarchy-panel')).toBeVisible()
})

test('NET-12 removing the network the Inventory shows opens it on the first network, not an empty table', async ({
  page,
  request,
}) => {
  const name = `Inventory ${Date.now()}`
  const id = (
    await (await request.post('/api/networks', { data: { name } })).json()
  ).id as string
  await page.goto('/')
  await page.getByRole('button', { name: 'Inventory', exact: true }).click()
  await select(page).selectOption(id)
  await expect(page.locator('.inventory-page')).toHaveAttribute(
    'data-inventory-total',
    '0',
  )
  await openDrawer(page)
  await removeButton(page, name).click()
  await drawer(page)
    .getByRole('button', { name: 'Remove', exact: true })
    .click()
  await expect(rows(page).filter({ hasText: name })).toHaveCount(0)
  await expect(select(page)).toHaveValue('net-a')
  await expect(page.locator('.inventory-page')).toHaveAttribute(
    'data-inventory-filters',
    /net-a/,
  )
  await expect(page.locator('.inventory-page')).not.toHaveAttribute(
    'data-inventory-total',
    '0',
  )
})
