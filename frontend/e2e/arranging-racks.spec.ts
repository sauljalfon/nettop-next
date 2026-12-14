import { expect, test, type APIRequestContext, type Page } from './fixtures'
import { fitted, openNodeRacks, openRackInPhysical } from './helpers'
import { command, getPlan, newPlan, unique } from './plan-api'

// C2, arranging racks (the approved demo): Main Distribution's three 12U
// racks, Rack Core 01–03, start with no saved places, so they fill row 1 in
// name order. The places are shared presentation data (outside any plan), so
// every test starts and ends with the node's arrangement cleared: the specs
// that read this node's cards later on the same lane see name order again.

const NODE = 'node-main-distribution'
const PLACES = `/api/nodes/${NODE}/rack-layout`

async function clearPlaces(request: APIRequestContext) {
  const r = await request.put(PLACES, { data: { nodeId: NODE, places: [] } })
  expect(r.status()).toBe(204)
}
const savedPlaces = async (request: APIRequestContext) =>
  (await (await request.get(PLACES)).json()).places as {
    rackId: string
    row: number
    col: number
  }[]

test.beforeEach(async ({ request }) => clearPlaces(request))
test.afterEach(async ({ request }) => clearPlaces(request))

const explorer = (page: Page) => page.locator('.physical-explorer')
const card = (page: Page, id: string) =>
  page.locator(`[data-testid="rack-preview"][data-rack-id="${id}"]`)
const bar = (page: Page, id: string) => page.locator(`[data-bar="${id}"]`)
/** The "row,col" of the place that holds a rack. */
const placeOf = (page: Page, id: string) =>
  page.locator(`.rack-place:has(> [data-rack-id="${id}"])`)
const arrangeBar = (page: Page) => page.getByTestId('arrange-bar')
const live = (page: Page) => page.getByTestId('arrange-live')
const entry = (page: Page) =>
  page.getByRole('button', { name: 'Arrange racks', exact: true })

async function openNode(page: Page, planId?: string) {
  await page.goto(planId ? `/?plan=${planId}` : '/')
  await fitted(page)
  await page.getByRole('button', { name: 'Physical', exact: true }).click()
  const sites = page
    .getByRole('navigation', { name: 'Breadcrumbs' })
    .getByRole('button', { name: 'Sites', exact: true })
  if (await sites.count()) await sites.click()
  await page
    .getByRole('button', { name: 'Open Main Campus', exact: true })
    .click()
  await openNodeRacks(page, 'Main Distribution')
  await expect(page.getByTestId('rack-room')).toBeVisible()
}

/** A drag by the name bar, with the pointer, onto the place "row,col". */
async function dragTo(page: Page, id: string, spot: string) {
  const from = (await bar(page, id).boundingBox())!
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
  await page.mouse.down()
  await page.mouse.move(from.x + from.width / 2 + 12, from.y + 20, {
    steps: 3,
  })
  const to = (await page.locator(`[data-place="${spot}"]`).boundingBox())!
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, {
    steps: 8,
  })
  await page.mouse.up()
}

test('C2-01 Arrange racks enters the mode; a drag to an empty place and Done save once, kept after reload', async ({
  page,
  request,
}) => {
  await openNode(page)
  // Normal view: name order, no grips, no empty boxes, no bar.
  await expect(explorer(page)).toHaveAttribute(
    'data-shown-racks',
    'rack-core-01 rack-core-02 rack-core-03',
  )
  await expect(placeOf(page, 'rack-core-01')).toHaveAttribute(
    'data-place',
    '1,1',
  )
  await expect(bar(page, 'rack-core-01').locator('.grip')).toBeHidden()
  await expect(page.getByTestId('empty-place')).toHaveCount(0)
  await expect(arrangeBar(page)).toHaveCount(0)

  const puts: string[] = []
  page.on('request', (r) => {
    if (r.method() === 'PUT' && r.url().includes('/rack-layout'))
      puts.push(r.url())
  })

  await entry(page).click()
  await expect(arrangeBar(page)).toContainText(
    'Arranging racks · drag a rack, or use the arrow keys',
  )
  await expect(arrangeBar(page)).toContainText('No moves yet')
  await expect(entry(page)).toHaveCount(0)
  await expect(bar(page, 'rack-core-01')).toBeFocused()
  await expect(bar(page, 'rack-core-01')).toHaveAccessibleName(
    'Rack Core 01, row 1, place 1',
  )
  await expect(bar(page, 'rack-core-01').locator('.grip')).toBeVisible()
  // Row 1's two gaps and the New row's five places, dotted.
  await expect(page.getByTestId('empty-place')).toHaveCount(7)
  await expect(page.locator('.rack-row-label.new-row')).toHaveText('New row')
  // The rest of the frame is inert.
  await expect(page.locator('.studio-header')).toHaveAttribute('inert', '')
  await expect(page.locator('.tool-rail')).toHaveAttribute('inert', '')
  await expect(live(page)).toHaveText(
    'Arranging racks. Arrow keys move the focused rack; Done saves, Escape cancels.',
  )

  await dragTo(page, 'rack-core-01', '1,5')
  await expect(placeOf(page, 'rack-core-01')).toHaveAttribute(
    'data-place',
    '1,5',
  )
  await expect(arrangeBar(page)).toContainText('1 rack moved')
  await expect(live(page)).toHaveText('Rack Core 01 moved to row 1, place 5.')
  expect(puts).toEqual([])

  const saving = page.waitForResponse(
    (r) => r.request().method() === 'PUT' && r.url().includes('/rack-layout'),
  )
  await arrangeBar(page).getByRole('button', { name: 'Done' }).click()
  expect((await saving).status()).toBe(204)
  await expect(arrangeBar(page)).toHaveCount(0)
  await expect(page.getByRole('status')).toContainText('Saved · racks arranged')
  await expect(entry(page)).toBeFocused()
  await expect(page.locator('.studio-header')).not.toHaveAttribute('inert')
  expect(puts).toHaveLength(1)
  expect(await savedPlaces(request)).toContainEqual({
    rackId: 'rack-core-01',
    row: 1,
    col: 5,
  })

  // For everyone, and after a reload.
  await openNode(page)
  await expect(placeOf(page, 'rack-core-01')).toHaveAttribute(
    'data-place',
    '1,5',
  )
  await expect(explorer(page)).toHaveAttribute(
    'data-shown-racks',
    'rack-core-02 rack-core-03 rack-core-01',
  )
})

test('C2-02 a drag onto another rack swaps the two; Cancel puts them back and saves nothing', async ({
  page,
  request,
}) => {
  await openNode(page)
  await entry(page).click()
  await dragTo(page, 'rack-core-01', '1,3')
  await expect(placeOf(page, 'rack-core-01')).toHaveAttribute(
    'data-place',
    '1,3',
  )
  await expect(placeOf(page, 'rack-core-03')).toHaveAttribute(
    'data-place',
    '1,1',
  )
  await expect(arrangeBar(page)).toContainText('2 racks moved')
  await expect(live(page)).toHaveText('Rack Core 01 swapped with Rack Core 03.')
  await arrangeBar(page).getByRole('button', { name: 'Cancel' }).click()
  await expect(arrangeBar(page)).toHaveCount(0)
  await expect(placeOf(page, 'rack-core-01')).toHaveAttribute(
    'data-place',
    '1,1',
  )
  await expect(placeOf(page, 'rack-core-03')).toHaveAttribute(
    'data-place',
    '1,3',
  )
  await expect(live(page)).toHaveText(
    'Arranging cancelled; the racks are back where they were.',
  )
  await expect(entry(page)).toBeFocused()
  expect(await savedPlaces(request)).toEqual([])
})

test('C2-03 the arrow keys move the focused rack one place, say so, and Esc cancels', async ({
  page,
  request,
}) => {
  await openNode(page)
  await entry(page).click()
  const core01 = bar(page, 'rack-core-01')
  await expect(core01).toBeFocused()
  await page.keyboard.press('ArrowLeft')
  await expect(live(page)).toHaveText(
    'Rack Core 01 is already at the start of row 1.',
  )
  await page.keyboard.press('ArrowRight')
  await expect(placeOf(page, 'rack-core-01')).toHaveAttribute(
    'data-place',
    '1,2',
  )
  await expect(placeOf(page, 'rack-core-02')).toHaveAttribute(
    'data-place',
    '1,1',
  )
  await expect(live(page)).toHaveText('Rack Core 01 swapped with Rack Core 02.')
  await expect(core01).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(placeOf(page, 'rack-core-01')).toHaveAttribute(
    'data-place',
    '2,2',
  )
  await expect(live(page)).toHaveText(
    'Rack Core 01 moved to row 2, place 2, a new row.',
  )
  await expect(core01).toHaveAccessibleName('Rack Core 01, row 2, place 2')
  await page.keyboard.press('ArrowDown')
  await expect(live(page)).toHaveText(
    'Rack Core 01 is already in the last row.',
  )
  // Esc is Cancel: everything back, nothing saved.
  await page.keyboard.press('Escape')
  await expect(arrangeBar(page)).toHaveCount(0)
  await expect(placeOf(page, 'rack-core-01')).toHaveAttribute(
    'data-place',
    '1,1',
  )
  await expect(placeOf(page, 'rack-core-02')).toHaveAttribute(
    'data-place',
    '1,2',
  )
  expect(await savedPlaces(request)).toEqual([])
})

test('C2-04 Back with unsaved moves asks "Discard the new arrangement?"; with none it just leaves', async ({
  page,
  request,
}) => {
  await openNode(page)
  const back = page.getByRole('button', { name: 'Back', exact: true })
  // No moves: Back leaves at once.
  await entry(page).click()
  await back.click()
  await expect(explorer(page)).toHaveAttribute('data-physical-level', 'site')
  await expect(page.locator('.studio-header')).not.toHaveAttribute('inert')

  await openNodeRacks(page, 'Main Distribution')
  await entry(page).click()
  await page.keyboard.press('ArrowRight')
  await expect(arrangeBar(page)).toContainText('2 racks moved')
  await back.click()
  // A modal dialog (the demo): the page under it is inert.
  const ask = page.getByRole('dialog', {
    name: 'Discard the new arrangement?',
  })
  await expect(ask).toBeVisible()
  await expect(ask).toContainText(
    'The racks go back to where they were. Nothing is saved.',
  )
  const buttons = ask.getByRole('button')
  await expect(buttons.nth(0)).toHaveText('Keep arranging')
  await expect(buttons.nth(1)).toHaveText('Discard')
  await expect(buttons.nth(0)).toBeFocused()
  await ask.getByRole('button', { name: 'Keep arranging' }).click()
  await expect(ask).toHaveCount(0)
  await expect(back).toBeFocused()
  await expect(explorer(page)).toHaveAttribute('data-physical-level', 'node')
  await expect(arrangeBar(page)).toContainText('2 racks moved')

  // Esc in the dialog is Keep arranging, not Cancel.
  await back.click()
  await expect(ask).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(ask).toHaveCount(0)
  await expect(arrangeBar(page)).toContainText('2 racks moved')

  await back.click()
  await ask.getByRole('button', { name: 'Discard', exact: true }).click()
  await expect(explorer(page)).toHaveAttribute('data-physical-level', 'site')
  await expect(page.locator('.studio-header')).not.toHaveAttribute('inert')
  expect(await savedPlaces(request)).toEqual([])
})

test('C2-05 a rack only in a draft is dashed, takes the first free place, and cannot be dragged, keyed or swapped onto', async ({
  page,
  request,
}) => {
  const plan = unique('Arrange')
  const id = await newPlan(request, plan)
  await command(request, id, {
    type: 'add_rack',
    rack: { nodeId: NODE, name: 'Rack Core 00', units: 12 },
  })
  const draftId = (await getPlan(request, id)).racks[0].id as string
  await openNode(page, id)
  // By name it would come first; as a draft-only rack it comes after the installed ones.
  await expect(placeOf(page, draftId)).toHaveAttribute('data-place', '1,4')
  await expect(card(page, draftId)).toHaveAttribute(
    'data-proposed-rack',
    'true',
  )
  await expect(card(page, draftId)).toHaveCSS('border-top-style', 'dashed')

  await entry(page).click()
  const draft = bar(page, draftId)
  await expect(draft.locator('.grip')).toBeHidden()
  await expect(draft).toHaveAttribute(
    'title',
    `Rack Core 00 is only in the plan ${plan}. It can be arranged once the plan is recorded.`,
  )
  await expect(draft).toHaveAccessibleName(
    'Rack Core 00, row 1, place 4, proposed, not movable',
  )
  await dragTo(page, draftId, '1,5')
  await expect(placeOf(page, draftId)).toHaveAttribute('data-place', '1,4')
  await expect(live(page)).toHaveText(
    `Rack Core 00 is only in the plan ${plan}; it gets a place once the plan is recorded.`,
  )
  await draft.focus()
  await page.keyboard.press('ArrowRight')
  await expect(placeOf(page, draftId)).toHaveAttribute('data-place', '1,4')
  // A drop on it is refused: nothing moves.
  await dragTo(page, 'rack-core-03', '1,4')
  await expect(placeOf(page, 'rack-core-03')).toHaveAttribute(
    'data-place',
    '1,3',
  )
  await expect(live(page)).toHaveText(
    'Rack Core 00 is only in a draft; Rack Core 03 stays in row 1, place 3.',
  )
  await expect(arrangeBar(page)).toContainText('No moves yet')
  await arrangeBar(page).getByRole('button', { name: 'Done' }).click()
  await expect(arrangeBar(page)).toHaveCount(0)
  await expect(live(page)).toHaveText('No changes to save.')
  expect(await savedPlaces(request)).toEqual([])
})

test('C2-06 the rack level’s strip shows the rack’s own row of the room, gaps included', async ({
  page,
  request,
}) => {
  const r = await request.put(PLACES, {
    data: {
      nodeId: NODE,
      places: [
        { rackId: 'rack-core-03', row: 1, col: 1 },
        { rackId: 'rack-core-02', row: 1, col: 3 },
        { rackId: 'rack-core-01', row: 2, col: 2 },
      ],
    },
  })
  expect(r.status()).toBe(204)
  await page.goto('/')
  await fitted(page)
  await openRackInPhysical(
    page,
    'Main Campus',
    'Main Distribution',
    'Rack Core 03',
  )
  const strip = page.getByRole('navigation', {
    name: 'Racks in Main Distribution',
  })
  await expect(strip).toContainText('Row 1 of Main Distribution')
  const racks = strip.getByRole('button')
  await expect(racks).toHaveCount(2)
  await expect(racks.nth(0)).toHaveAccessibleName('Open Rack Core 03')
  await expect(racks.nth(1)).toHaveAccessibleName('Open Rack Core 02')
  await expect(racks.nth(0)).toHaveAttribute('aria-current', 'page')
  // Place 2, 4 and 5 are empty.
  await expect(strip.locator('.room-gap')).toHaveCount(3)

  // Rack Core 01 stands alone in row 2.
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await page
    .getByRole('button', { name: 'Open Rack Core 01', exact: true })
    .click({ position: { x: 2, y: 2 } })
  await expect(strip).toContainText('Row 2 of Main Distribution')
  await expect(racks).toHaveCount(1)
  await expect(racks.nth(0)).toHaveAccessibleName('Open Rack Core 01')
  await expect(strip.locator('.room-gap')).toHaveCount(4)
})

test('C2-07 Esc during a drag ends the drag only: the rack goes back and arranging goes on', async ({
  page,
}) => {
  await openNode(page)
  await entry(page).click()
  const from = (await bar(page, 'rack-core-01').boundingBox())!
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
  await page.mouse.down()
  await page.mouse.move(from.x + from.width / 2 + 12, from.y + 20, {
    steps: 3,
  })
  const to = (await page.locator('[data-place="1,5"]').boundingBox())!
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, {
    steps: 8,
  })
  await expect(card(page, 'rack-core-01')).toHaveClass(/lifted/)
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await expect(card(page, 'rack-core-01')).not.toHaveClass(/lifted/)
  await expect(placeOf(page, 'rack-core-01')).toHaveAttribute(
    'data-place',
    '1,1',
  )
  await expect(arrangeBar(page)).toContainText('No moves yet')
  await expect(arrangeBar(page)).toBeVisible()
})

test('C2-08 while arranging Find and the shortcuts list do not open; Esc still cancels', async ({
  page,
  request,
}) => {
  await openNode(page)
  await entry(page).click()
  await page.keyboard.press('ArrowRight')
  await expect(arrangeBar(page)).toContainText('2 racks moved')
  await page.keyboard.press('/')
  await page.keyboard.press('ControlOrMeta+k')
  await page.keyboard.press('?')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(arrangeBar(page)).toContainText('2 racks moved')
  await page.keyboard.press('Escape')
  await expect(arrangeBar(page)).toHaveCount(0)
  expect(await savedPlaces(request)).toEqual([])
})

test('C2-09 when the saved places cannot be read, Arrange racks is off and says why', async ({
  page,
}) => {
  await page.route(`**${PLACES}`, (route) =>
    route.request().method() === 'GET'
      ? route.fulfill({ status: 500, body: '{"error":"down"}' })
      : route.continue(),
  )
  await openNode(page)
  await expect(entry(page)).toHaveAttribute('aria-disabled', 'true')
  await expect(entry(page)).toHaveAttribute(
    'title',
    'The saved places could not be read; try again later',
  )
  // Playwright refuses to click an aria-disabled control: force it, as a person's click would land.
  await entry(page).click({ force: true })
  await expect(arrangeBar(page)).toHaveCount(0)
})
