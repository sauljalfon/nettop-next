import { expect, test, type Page } from './fixtures'
import { fitted, openNodeRacks, openRackInPhysical } from './helpers'
import { command, newPlan, unique } from './plan-api'

// Building A has one installed rack, Rack A03 (12U): UPS-A03 U1–2, EDGE-17 U8,
// PANEL-A U11 and CM-A03 U12; U3–7 (5U) and U9–10 are free. The specs add
// racks to the node in a draft of their own.

const strip = (page: Page) =>
  page.getByRole('navigation', { name: 'Racks in Building A' })

/** A draft with Rack A10 and Rack A04 (empty, 12U) beside Rack A03 in Building A. */
async function planWithRacks(request: Parameters<typeof newPlan>[0]) {
  const id = await newPlan(request, unique('Room'))
  for (const name of ['Rack A10', 'Rack A04'])
    await command(request, id, {
      type: 'add_rack',
      rack: { nodeId: 'node-building-a', name, units: 12 },
    })
  return id
}

test('PS-09 Rack A03’s level shows its row of Building A: with no saved places in name order, A03 current', async ({
  page,
  request,
}) => {
  const id = await planWithRacks(request)
  await page.goto(`/?plan=${id}`)
  await fitted(page)
  await openRackInPhysical(page, 'Main Campus', 'Building A', 'Rack A03')
  await expect(strip(page)).toBeVisible()
  const racks = strip(page).getByRole('button')
  await expect(racks).toHaveCount(3)
  // No saved places (C2): the racks fill row 1 by name, and the strip is that
  // row of the room, its two free places "Empty".
  await expect(strip(page)).toContainText('Row 1 of Building A')
  await expect(strip(page).locator('.room-gap')).toHaveCount(2)
  // Name order, numbers as numbers: A03, A04, A10.
  await expect(racks.nth(0)).toHaveAccessibleName('Open Rack A03')
  await expect(racks.nth(1)).toHaveAccessibleName('Open Rack A04')
  await expect(racks.nth(2)).toHaveAccessibleName('Open Rack A10')
  await expect(racks.nth(0)).toHaveAttribute('aria-current', 'page')
  await expect(racks.nth(1)).not.toHaveAttribute('aria-current', /.+/)
  // The draft's racks are dashed and say so; Rack A03 is installed.
  await expect(racks.nth(0)).toHaveAttribute('data-proposed', 'false')
  await expect(racks.nth(1)).toHaveAttribute('data-proposed', 'true')
  await expect(racks.nth(1)).toHaveCSS('border-top-style', 'dashed')
  await expect(racks.nth(1)).toContainText('Proposed')
  // The strip sits above the rack and the page does not scroll sideways.
  const row = (await strip(page).boundingBox())!
  const cabinet = (await page.locator('.rack-cabinet').boundingBox())!
  expect(row.y + row.height).toBeLessThanOrEqual(cabinet.y)
  expect(
    await page
      .locator('.rack-screen')
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  ).toBe(true)
})

test('PS-09 a node of one rack has no row: in Installed, Building A has only Rack A03', async ({
  page,
}) => {
  await page.goto('/')
  await fitted(page)
  await openRackInPhysical(page, 'Main Campus', 'Building A', 'Rack A03')
  await expect(page.getByTestId('rack-fill')).toBeVisible()
  await expect(page.getByTestId('room-strip')).toHaveCount(0)
})

test('PS-10 the row is one Tab stop: ← → Home End move, Enter opens', async ({
  page,
  request,
}) => {
  const id = await planWithRacks(request)
  await page.goto(`/?plan=${id}`)
  await fitted(page)
  await openRackInPhysical(page, 'Main Campus', 'Building A', 'Rack A03')
  const button = (name: string) =>
    strip(page).getByRole('button', { name: `Open ${name}`, exact: true })
  // Only the current rack is in the Tab order.
  await expect(button('Rack A03')).toHaveAttribute('tabindex', '0')
  await expect(button('Rack A04')).toHaveAttribute('tabindex', '-1')
  await expect(button('Rack A10')).toHaveAttribute('tabindex', '-1')
  await button('Rack A03').focus()
  await page.keyboard.press('ArrowRight')
  await expect(button('Rack A04')).toBeFocused()
  await page.keyboard.press('End')
  await expect(button('Rack A10')).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(button('Rack A03')).toBeFocused()
  await page.keyboard.press('ArrowLeft')
  await expect(button('Rack A10')).toBeFocused()
  await page.keyboard.press('Home')
  await expect(button('Rack A03')).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Enter')
  // R6: the head's facts strip, each value over its label.
  await expect(page.getByTestId('rack-fill').locator('dd')).toHaveText([
    '12U',
    '0U',
    '12U',
    '12U',
  ])
  await expect(page.getByTestId('rack-fill').locator('dt').last()).toHaveText(
    'largest gap (U1–12)',
  )
  await expect(button('Rack A04')).toHaveAttribute('aria-current', 'page')
})

test('PS-10 a click on the next rack in the row opens it (Phys-14)', async ({
  page,
  request,
}) => {
  const id = await planWithRacks(request)
  await page.goto(`/?plan=${id}`)
  await fitted(page)
  await openRackInPhysical(page, 'Main Campus', 'Building A', 'Rack A03')
  await strip(page)
    .getByRole('button', { name: 'Open Rack A04', exact: true })
    .click()
  const explorer = page.locator('.physical-explorer')
  await expect(explorer).toHaveAttribute('data-physical-level', 'rack')
  // R6: the head's facts strip, each value over its label.
  await expect(page.getByTestId('rack-fill').locator('dd')).toHaveText([
    '12U',
    '0U',
    '12U',
    '12U',
  ])
  await expect(page.getByTestId('rack-fill').locator('dt').last()).toHaveText(
    'largest gap (U1–12)',
  )
  await expect(
    strip(page).getByRole('button', { name: 'Open Rack A04', exact: true }),
  ).toHaveAttribute('aria-current', 'page')
  // Back returns to Rack A03.
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(
    strip(page).getByRole('button', { name: 'Open Rack A03', exact: true }),
  ).toHaveAttribute('aria-current', 'page')
})

test('PS-10 while a unit is chosen the racks are names on the page heading’s line, adding no height; with the rack alone the mini racks come back (the owner, 2026-12-14)', async ({
  page,
  request,
}) => {
  const id = await planWithRacks(request)
  await page.goto(`/?plan=${id}`)
  await fitted(page)
  await openRackInPhysical(page, 'Main Campus', 'Building A', 'Rack A03')
  const racks = strip(page).getByRole('button')
  const headRow = page.locator('.page-head .page-row')
  // The rack alone: mini racks above the rack, not in the heading.
  await expect(strip(page)).toHaveAttribute('data-mode', 'racks')
  await expect(strip(page).locator('.mini-rack')).toHaveCount(3)
  await expect(headRow.getByRole('navigation')).toHaveCount(0)
  const headAlone = (await headRow.boundingBox())!

  // A unit chosen: names only, on the heading's line, the same marks and buttons.
  await page.locator('.rack-block[data-equipment-id="edge-17"]').click()
  await expect(page.getByTestId('rack-chosen')).toHaveCount(1)
  await expect(strip(page)).toHaveAttribute('data-mode', 'names')
  await expect(headRow.getByRole('navigation')).toHaveCount(1)
  await expect(strip(page).locator('.mini-rack')).toHaveCount(0)
  await expect(racks).toHaveCount(3)
  await expect(racks.nth(0)).toHaveAccessibleName('Open Rack A03')
  await expect(racks.nth(0)).toHaveText('Rack A03')
  await expect(racks.nth(0)).toHaveAttribute('aria-current', 'page')
  await expect(racks.nth(1)).toHaveAttribute('data-proposed', 'true')
  await expect(racks.nth(1)).toHaveCSS('border-top-style', 'dashed')
  await expect(racks.nth(1)).toContainText('Proposed')
  // On the title's line: every name beside the title, none on a line of its own.
  const title = (await page.locator('.page-head .page-title').boundingBox())!
  const boxes = await racks.evaluateAll((els) =>
    els.map((el) => el.getBoundingClientRect().toJSON() as DOMRect),
  )
  for (const b of boxes) {
    expect(b.left).toBeGreaterThan(title.x + title.width)
    expect(b.top).toBeGreaterThanOrEqual(title.y - 1)
    expect(b.bottom).toBeLessThanOrEqual(title.y + title.height + 1)
  }
  // No height added: the heading's line is as tall as with the rack alone, and
  // nothing sits between the heading and the rack.
  const headChosen = (await headRow.boundingBox())!
  expect(Math.abs(headChosen.height - headAlone.height)).toBeLessThanOrEqual(1)
  await expect(
    page.locator('.rack-screen').getByRole('navigation', {
      name: 'Racks in Building A',
    }),
  ).toHaveCount(0)
  // Still one Tab stop with the arrow keys.
  await racks.nth(0).focus()
  await page.keyboard.press('ArrowRight')
  await expect(racks.nth(1)).toBeFocused()
  await expect(racks.nth(0)).toHaveAttribute('tabindex', '-1')
  // A click opens that rack.
  await racks.nth(1).click()
  // R6: the head's facts strip, each value over its label.
  await expect(page.getByTestId('rack-fill').locator('dd')).toHaveText([
    '12U',
    '0U',
    '12U',
    '12U',
  ])
  await expect(page.getByTestId('rack-fill').locator('dt').last()).toHaveText(
    'largest gap (U1–12)',
  )
  await page.getByRole('button', { name: 'Back', exact: true }).click()

  // The rack alone again (Esc): the mini racks come back above the rack.
  await page.locator('.rack-block[data-equipment-id="edge-17"]').click()
  await expect(strip(page)).toHaveAttribute('data-mode', 'names')
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('rack-chosen')).toHaveCount(0)
  await expect(strip(page)).toHaveAttribute('data-mode', 'racks')
  await expect(strip(page).locator('.mini-rack')).toHaveCount(3)
  await expect(headRow.getByRole('navigation')).toHaveCount(0)

  // Esc with the focus on a name: the strip moves back above the rack and the
  // focus goes with it, onto the current rack.
  await page.locator('.rack-block[data-equipment-id="edge-17"]').click()
  await expect(strip(page)).toHaveAttribute('data-mode', 'names')
  await racks.nth(0).focus()
  await page.keyboard.press('Escape')
  await expect(strip(page)).toHaveAttribute('data-mode', 'racks')
  await expect(
    strip(page).getByRole('button', { name: 'Open Rack A03', exact: true }),
  ).toBeFocused()
})

test('PS-11 a mini rack names no 1U block and shows a long free run faintly', async ({
  page,
}) => {
  await page.goto('/')
  await fitted(page)
  await openRackInPhysical(page, 'Main Campus', 'Building A', 'Rack A03')
  // Back to the node's cards: the preview of Rack A03 (12U in 180 px: about 14 px a unit).
  await page
    .getByRole('navigation', { name: 'Breadcrumbs' })
    .getByRole('button', { name: 'Building A', exact: true })
    .click()
  const preview = page.locator(
    '[data-testid="rack-preview"][data-rack-id="rack-a03"]',
  )
  // EDGE-17 (1U): no name drawn, still a named button; UPS-A03 (2U): its name.
  const edge = preview.locator('[data-equipment-id="edge-17"]')
  await expect(edge).toHaveText('')
  await expect(edge).toHaveAccessibleName('EDGE-17')
  await expect(preview.locator('[data-equipment-id="ups-a03"]')).toHaveText(
    'UPS-A03',
  )
  // U3–7 is a faint run that says its size; U9–10 is too short to draw.
  const runs = preview.locator('.mini-free')
  await expect(runs).toHaveCount(1)
  await expect(runs).toHaveText('5U')
  await expect(runs).toHaveAttribute('data-free-units', '5')
  // A mini rack's block is never drawn transparent (Phys-9).
  expect(
    await edge.evaluate((el) => Number(getComputedStyle(el).opacity)),
  ).toBe(1)
})

test('PS-11 a node with no racks says so, with Add rack in a plan (Phys-18)', async ({
  page,
  request,
}) => {
  const id = await newPlan(request, unique('Empty node'))
  const name = unique('Hall')
  await command(request, id, {
    type: 'add_node',
    node: { siteId: 'site-main-campus', name },
  })
  await page.goto(`/?plan=${id}`)
  await fitted(page)
  await page.getByRole('button', { name: 'Physical', exact: true }).click()
  // Physical loads on first use: count the crumbs only once it is drawn.
  await expect(page.locator('.physical-explorer')).toBeVisible()
  const sites = page
    .getByRole('navigation', { name: 'Breadcrumbs' })
    .getByRole('button', { name: 'Sites', exact: true })
  if (await sites.count()) await sites.click()
  await page
    .getByRole('button', { name: 'Open Main Campus', exact: true })
    .click()
  await openNodeRacks(page, name)
  await expect(page.getByTestId('no-racks')).toHaveText(
    'No racks in this node yet.',
  )
  await expect(
    page.getByRole('button', { name: 'Add rack', exact: true }),
  ).toBeVisible()
  await expect(page.getByLabel('Search racks')).toHaveCount(0)
})
