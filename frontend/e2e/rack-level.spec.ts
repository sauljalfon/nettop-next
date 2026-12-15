import { expect, type Page, test } from './fixtures'
import { fitted, openRackInPhysical } from './helpers'
import { command, getPlan, newPlan } from './plan-api'

const level = (page: Page) => page.locator('.physical-explorer')
const slot = (page: Page, rack: string, unit: number) =>
  page.getByTestId(`rack-slot-${rack}-${unit}`)
const block = (page: Page, id: string) =>
  page.locator(`.rack-block[data-equipment-id="${id}"]`)
const cabinet = (page: Page) => page.locator('.rack-cabinet')

async function openCore01(page: Page) {
  await page.setViewportSize({ width: 1920, height: 1080 })
  await page.goto('/')
  await fitted(page)
  await openRackInPhysical(
    page,
    'Main Campus',
    'Main Distribution',
    'Rack Core 01',
  )
  await expect(level(page)).toHaveAttribute('data-physical-level', 'rack')
}

test('D50-07 every unit fits, a free run is one row, and a click shows the unit beside the 300px rack (D61)', async ({
  page,
}) => {
  await openCore01(page)
  // Every unit fits: nothing scrolls, the cabinet ends above the page's bottom.
  const scrolls = await page
    .locator('.rack-screen')
    .evaluate((el) => el.scrollHeight > el.clientHeight)
  expect(scrolls).toBe(false)
  // A free run of three or more is one dashed row; the hint is the list's line (R6).
  const run = page.getByTestId('rack-run-rack-core-01-11-9')
  await expect(run).toContainText('U9–11 · 3U free')
  await expect(slot(page, 'rack-core-01', 10)).toHaveCount(0)
  await expect(cabinet(page)).not.toContainText('Available')
  await expect(page.locator('.unit-label').first()).toHaveText('12')
  await expect(page.getByTestId('rack-hint')).toHaveText(
    'Click a unit to see it here. Double-click a unit to open its page.',
  )
  // D52: nothing is chosen until a unit is clicked (rack only).
  const chosen = page.getByTestId('rack-chosen')
  await expect(chosen).toHaveCount(0)
  // R6: the rack alone is 400px on the left; choosing a unit never moves its left edge.
  const alone = (await cabinet(page).boundingBox())!
  expect(Math.round(alone.width)).toBe(400)
  // A click on AGG-03 shows its face beside the rack (300px, D61 Q1); the level stays the rack.
  await block(page, 'agg-03').click()
  await expect(chosen).toHaveAttribute('data-equipment-id', 'agg-03')
  const box = (await cabinet(page).boundingBox())!
  expect(Math.round(box.width)).toBe(300)
  expect(Math.abs(box.x - alone.x)).toBeLessThanOrEqual(1)
  await expect(chosen.getByRole('heading', { name: 'AGG-03' })).toBeVisible()
  const face = (await chosen.locator('.face-card').boundingBox())!
  const rack = (await cabinet(page).boundingBox())!
  expect(face.x).toBeGreaterThanOrEqual(rack.x + rack.width - 1)
  await expect(level(page)).toHaveAttribute('data-physical-level', 'rack')
  await expect(
    page
      .getByRole('navigation', { name: 'Breadcrumbs' })
      .getByText('Rack Core 01'),
  ).toBeVisible()
  // Open page, and a double-click, each open the equipment page.
  await chosen.getByRole('button', { name: 'Open page' }).click()
  await expect(level(page)).toHaveAttribute('data-physical-level', 'equipment')
  await expect(level(page)).toHaveAttribute('data-selected-equipment', 'agg-03')
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(level(page)).toHaveAttribute('data-physical-level', 'rack')
  await expect(chosen).toHaveAttribute('data-equipment-id', 'agg-03')
  await block(page, 'hdf-02').dblclick()
  await expect(level(page)).toHaveAttribute('data-physical-level', 'equipment')
  await expect(level(page)).toHaveAttribute('data-selected-equipment', 'hdf-02')
})

test('D50-08 a jack chosen beside the rack draws the path card under the rack and the device', async ({
  page,
}) => {
  await openCore01(page)
  await block(page, 'agg-03').click()
  const chosen = page.getByTestId('rack-chosen')
  const pathCard = page.getByTestId('path-bar')
  await expect(pathCard).toContainText('Select a cabled jack')
  await chosen.locator('[data-endpoint-id="agg-03:p1"]').click()
  await expect(pathCard.getByTestId('path-plate').first()).toBeVisible()
  const rack = (await cabinet(page).boundingBox())!
  const work = (await chosen.boundingBox())!
  const card = (await pathCard.boundingBox())!
  expect(card.y).toBeGreaterThanOrEqual(rack.y + rack.height - 1)
  expect(card.y).toBeGreaterThanOrEqual(work.y + work.height - 1)
  expect(Math.abs(card.x - rack.x)).toBeLessThanOrEqual(2)
  expect(card.x + card.width).toBeGreaterThanOrEqual(work.x + work.width - 2)
  await expect(level(page)).toHaveAttribute('data-physical-level', 'rack')
  // The rack still fits without scrolling with the card drawn.
  expect(
    await page
      .locator('.rack-screen')
      .evaluate((el) => el.scrollHeight > el.clientHeight),
  ).toBe(false)
  // The jack stays chosen after a round trip to the page.
  await chosen.getByRole('button', { name: 'Open page' }).click()
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(pathCard.getByTestId('path-plate').first()).toBeVisible()
})

test('R6 the rack alone lists its items beside it; a row chooses its unit, a block shows its port dots', async ({
  page,
}) => {
  await openCore01(page)
  const list = page.getByTestId('rack-list')
  await expect(list).toBeVisible()
  await expect(
    list.getByRole('heading', { name: 'In this rack' }),
  ).toBeVisible()
  const rows = list.getByTestId('rack-list-row')
  // Top unit first: KVM-CORE-01 U12, AGG-03 U8, HDF-02 U4–6.
  await expect(rows).toHaveCount(3)
  const ids = await rows.evaluateAll((els) =>
    els.map((el) => el.getAttribute('data-unit-id')),
  )
  expect(ids).toEqual(['kvm-core-01', 'agg-03', 'hdf-02'])
  const agg = rows.nth(1)
  await expect(agg.locator('td')).toHaveText([
    'U8',
    'AGG-03',
    'Switch',
    /\d+ of 24$/,
    'Network A',
  ])
  // A rack item has no ports and no network.
  await expect(rows.first().locator('td').nth(3)).toHaveText('—')
  await expect(rows.last().locator('td').nth(2)).toHaveText('HDF')
  await expect(page.getByTestId('rack-list-head')).toHaveText(
    '3 items, top unit first · a row chooses its unit',
  )
  // The list sits right of the rack, at the rack's top.
  const rack = (await cabinet(page).boundingBox())!
  const panel = (await list.boundingBox())!
  expect(panel.x).toBeGreaterThanOrEqual(rack.x + rack.width - 1)
  // A block with ports draws its dots, named by its count.
  const dots = block(page, 'agg-03').getByTestId('port-dots')
  await expect(dots).toBeVisible()
  await expect(dots).toHaveAttribute('title', /^\d+ of 24 ports used$/)
  // A block without ports has none; a half never has them.
  await expect(block(page, 'kvm-core-01').getByTestId('port-dots')).toHaveCount(
    0,
  )
  // A row click chooses its unit as a block click does; the list gives way.
  await agg.click()
  const chosen = page.getByTestId('rack-chosen')
  await expect(chosen).toHaveAttribute('data-equipment-id', 'agg-03')
  await expect(list).toHaveCount(0)
  await expect(chosen.getByTestId('rack-pick-line')).toHaveText(
    'Switch · 24 ports · 1U · U8',
  )
  // ✕ shows the rack alone again.
  await chosen
    .getByRole('button', { name: 'Show the rack alone (Esc)' })
    .click()
  await expect(chosen).toHaveCount(0)
  await expect(list).toBeVisible()
  // The focus goes to the unit's block, not the page.
  await expect(block(page, 'agg-03')).toBeFocused()
  // From the keyboard: Enter on a row chooses its unit and the focus goes to its block; Enter there opens the page.
  await agg.getByRole('button').focus()
  await page.keyboard.press('Enter')
  await expect(chosen).toHaveAttribute('data-equipment-id', 'agg-03')
  await expect(block(page, 'agg-03')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(level(page)).toHaveAttribute('data-physical-level', 'equipment')
})

test('D50-09 in a plan the free units are separate drop targets', async ({
  page,
  request,
}) => {
  const id = await newPlan(request, 'Rack level drops')
  await page.setViewportSize({ width: 1920, height: 1080 })
  await page.goto(`/?plan=${id}`)
  await fitted(page)
  await openRackInPhysical(
    page,
    'Main Campus',
    'Main Distribution',
    'Rack Core 01',
  )
  await expect(level(page)).toHaveAttribute('data-physical-level', 'rack')
  for (const unit of [11, 10, 9, 3, 2, 1])
    await expect(slot(page, 'rack-core-01', unit)).toHaveAttribute(
      'data-drop-target',
      'true',
    )
  await expect(page.locator('[data-testid^="rack-run-"]')).toHaveCount(0)
})

test('D50-10 a tall rack never pushes the path card out of the window: the cabinet scrolls inside itself', async ({
  page,
  request,
}) => {
  const id = await newPlan(request, 'Tall rack')
  const rack = (
    await command(request, id, {
      type: 'add_rack',
      rack: { nodeId: 'node-main-distribution', name: 'Tall R52', units: 52 },
    })
  ).racks.at(-1)
  // Thirteen 4U HDFs of 12 rows fill the 52U rack (under the page heading 44U no longer needs a scroll): HDF-T01 at U1 ... HDF-T13 at U49 (the top one).
  await command(request, id, {
    type: 'batch',
    batch: {
      commands: Array.from({ length: 13 }, (_, i) => ({
        type: 'add_hdf',
        hdf: {
          name: `HDF-T${String(i + 1).padStart(2, '0')}`,
          rackId: rack.id,
          unit: 1 + i * 4,
          height: 4,
          rows: 12,
        },
      })),
    },
  })
  const plan = await getPlan(request, id)
  const idOf = (name: string) =>
    plan.equipment.find((e: { name: string }) => e.name === name).id as string
  const jackOf = (name: string, side: 'front' | 'rear') =>
    plan.endpoints.find(
      (e: { equipmentId: string; side: string; position: number }) =>
        e.equipmentId === idOf(name) && e.side === side && e.position === 1,
    ).id as string
  // Cable the top HDF's first jack both ways, so the path card is the tall one (plates, not one line).
  await command(request, id, {
    type: 'add_cable',
    cable: { a: 'edge-17:p5', b: jackOf('HDF-T13', 'front') },
  })
  await command(request, id, {
    type: 'add_cable',
    cable: { a: jackOf('HDF-T13', 'rear'), b: 'agg-03:p2' },
  })
  const top = idOf('HDF-T13')
  const bottom = idOf('HDF-T01')

  await page.setViewportSize({ width: 1536, height: 864 })
  await page.goto(`/?plan=${id}`)
  await fitted(page)
  await openRackInPhysical(page, 'Main Campus', 'Main Distribution', 'Tall R52')
  await expect(level(page)).toHaveAttribute('data-physical-level', 'rack')
  const chosen = page.getByTestId('rack-chosen')
  await block(page, top).click()
  await expect(chosen).toHaveAttribute('data-equipment-id', top)
  await chosen
    .locator(`[data-endpoint-id="${jackOf('HDF-T13', 'front')}"]`)
    .click()
  const pathCard = page.getByTestId('path-bar')
  await expect(pathCard.getByTestId('path-plate').first()).toBeVisible()

  const inside = async (id: string) => {
    const c = (await cabinet(page).boundingBox())!
    const b = (await block(page, id).boundingBox())!
    expect(b.y).toBeGreaterThanOrEqual(c.y - 1)
    expect(b.y + b.height).toBeLessThanOrEqual(c.y + c.height + 1)
  }
  const check = async () => {
    expect(
      await page.locator('.rack-screen').evaluate((el) => el.scrollTop),
    ).toBe(0)
    const card = (await pathCard.boundingBox())!
    expect(card.y + card.height).toBeLessThanOrEqual(864)
    const face = (await chosen.locator('.face-card').boundingBox())!
    expect(face.y).toBeGreaterThanOrEqual(0)
    expect(face.y).toBeLessThan(864)
    const cab = (await cabinet(page).boundingBox())!
    expect(cab.y + cab.height).toBeLessThanOrEqual(card.y)
    expect(
      await cabinet(page).evaluate((el) => el.scrollHeight > el.clientHeight),
    ).toBe(true)
  }
  await check()
  await inside(top)
  // The bottom unit: scroll the cabinet to it, click it, and it stays in view.
  await block(page, bottom).scrollIntoViewIfNeeded()
  await block(page, bottom).click()
  await expect(chosen).toHaveAttribute('data-equipment-id', bottom)
  await expect(async () => inside(bottom)).toPass()
  await check()
})
