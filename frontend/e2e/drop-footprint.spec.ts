import { expect, test, type Locator, type Page } from './fixtures'
import { fitted, openNodeRacks, openRackInPhysical } from './helpers'
import { addBox, libraryEntry, openLibrary } from './add-box'
import { createModel, modelInput } from './models-api'
import { addRoom, command, getPlan, newPlan, unique } from './plan-api'

// M5d part 5 (C2, arranging racks; approved 2026-12-16): a drag over a rack in a plan outlines
// every unit it would cover, green when it fits, red with the reason when it does not; a drop
// that does not fit does nothing. The Copy rack layout popover stays at its button.
// Rack A03 (12U) in a new draft: UPS-A03 U1–2, EDGE-17 U8, PANEL-A U11, CM-A03 U12; U3–7, U9, U10 free.

const slot = (page: Page, unit: number) =>
  page.getByTestId(`rack-slot-rack-a03-${unit}`)

/** Starts a native drag of `from` (hover, press, move) and holds it over the middle of `to`. */
async function dragOver(page: Page, from: Locator, to: Locator) {
  await from.hover()
  await page.mouse.down()
  const b = (await to.boundingBox())!
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 10 })
}

test('DF-01 a 2U switch dragged from the library outlines the 2 units it covers green; over a taken unit red with its reason, and the drop does nothing', async ({
  page,
  request,
}) => {
  const model = await createModel(request, {
    ...modelInput(unique('Two U')),
    height: 2,
  })
  const id = await newPlan(request, unique('Footprint'))
  await page.setViewportSize({ width: 1536, height: 864 })
  await page.goto(`/?plan=${id}`)
  await fitted(page)
  await openRackInPhysical(page, 'Main Campus', 'Building A', 'Rack A03')
  await openLibrary(page)

  // Over U10: the box would stack it down from there, U9–10, both free.
  const footprint = page.getByTestId('drop-footprint')
  await dragOver(page, libraryEntry(page, model.name), slot(page, 10))
  await expect(footprint).toHaveAttribute('data-units', '9 10')
  await expect(footprint).toHaveAttribute('data-fits', 'true')
  await expect(footprint).not.toHaveAttribute('data-half')
  await expect(page.getByTestId('drop-footprint-why')).toHaveCount(0)
  // The outline covers the whole unit's width.
  const ok = await footprint.evaluate(
    (el) => getComputedStyle(el).borderTopColor,
  )
  const outline = (await footprint.boundingBox())!
  const u10 = (await slot(page, 10).boundingBox())!
  expect(outline.width).toBeCloseTo(u10.width, 0)

  // Over U9: U8–9, and U8 is EDGE-17's: red, the reason under it, the name a piece of its own.
  const u9 = (await slot(page, 9).boundingBox())!
  await page.mouse.move(u9.x + u9.width / 2, u9.y + u9.height / 2, {
    steps: 5,
  })
  await expect(footprint).toHaveAttribute('data-units', '8 9')
  await expect(footprint).toHaveAttribute('data-fits', 'false')
  const why = page.getByTestId('drop-footprint-why')
  await expect(why).toHaveText('U8 is taken by EDGE-17')
  await expect(why.locator('bdi')).toHaveText('EDGE-17')
  const red = await footprint.evaluate(
    (el) => getComputedStyle(el).borderTopColor,
  )
  expect(red).not.toBe(ok)

  // Let go there: no box opens and nothing is added.
  await page.mouse.up()
  await expect(footprint).toHaveCount(0)
  await expect(addBox(page)).toHaveCount(0)
  expect((await getPlan(request, id)).equipment ?? []).toEqual([])
})

test('DF-02 a moved 2U device goes up from the unit it is dropped on: green on two free units, red where the next one is taken, and that drop does nothing', async ({
  page,
  request,
}) => {
  const id = await newPlan(request, unique('Footprint'))
  // The UPS (2U) over U9 would take U9–10, free; over U10, U10–11, and U11 is PANEL-A's.
  await page.setViewportSize({ width: 1536, height: 864 })
  await page.goto(`/?plan=${id}`)
  await fitted(page)
  await openRackInPhysical(page, 'Main Campus', 'Building A', 'Rack A03')
  const ups = page.locator('.rack-block[data-equipment-id="ups-a03"]')
  const footprint = page.getByTestId('drop-footprint')
  await dragOver(page, ups, slot(page, 9))
  // A move goes up from the unit it is dropped on: U9–10.
  await expect(footprint).toHaveAttribute('data-units', '9 10')
  await expect(footprint).toHaveAttribute('data-fits', 'true')
  const u10 = (await slot(page, 10).boundingBox())!
  await page.mouse.move(u10.x + u10.width / 2, u10.y + u10.height / 2, {
    steps: 5,
  })
  await expect(footprint).toHaveAttribute('data-units', '10 11')
  await expect(page.getByTestId('drop-footprint-why')).toHaveText(
    'U11 is taken by PANEL-A',
  )
  await page.mouse.up()
  await expect(ups).toHaveAttribute('data-unit', '1')
  expect((await getPlan(request, id)).placements ?? []).toEqual([])
})

test('DF-03 the Copy rack layout popover stays next to its button when the page scrolls and the window resizes', async ({
  page,
  request,
}) => {
  const label = unique('Fp')
  const id = await newPlan(request, `Footprint ${label}`)
  const room = await addRoom(request, id, label)
  // Enough racks for two rows, so the node's page scrolls in a short window.
  for (let i = 2; i <= 8; i++)
    await command(request, id, {
      type: 'add_rack',
      rack: { nodeId: room.nodeId, name: `${label} R${i}`, units: 12 },
    })
  await page.setViewportSize({ width: 1280, height: 600 })
  await page.goto(`/?plan=${id}`)
  await fitted(page)
  await page.getByRole('button', { name: 'Physical', exact: true }).click()
  await expect(page.locator('.physical-explorer')).toBeVisible()
  const sites = page
    .getByRole('navigation', { name: 'Breadcrumbs' })
    .getByRole('button', { name: 'Sites', exact: true })
  if (await sites.count()) await sites.click()
  await page
    .getByRole('button', { name: `Open ${label} Site`, exact: true })
    .click()
  await openNodeRacks(page, `${label} Hall`)

  const button = page.getByRole('button', {
    name: `Copy rack layout into ${label} R1…`,
  })
  await button.click()
  const popover = page.getByRole('group', {
    name: 'Copy rack layout',
    exact: true,
  })
  await expect(popover).toBeVisible()
  // Below its button (6 px), or above it when there is more room there.
  const beside = async () => {
    const b = (await button.boundingBox())!
    const p = (await popover.boundingBox())!
    const below = Math.abs(p.y - (b.y + b.height + 6))
    const above = Math.abs(p.y + p.height - (b.y - 6))
    // Horizontally it starts at the button, kept inside the window.
    return (
      Math.min(below, above) <= 1 &&
      p.x <= b.x + b.width &&
      p.x + p.width >= b.x
    )
  }
  expect(await beside()).toBe(true)

  // The page scrolls (the button's scroller): the popover follows.
  const before = (await button.boundingBox())!.y
  const scrolled = await button.evaluate((el) => {
    for (let p = el.parentElement; p; p = p.parentElement)
      if (p.scrollHeight > p.clientHeight + 40) {
        const o = getComputedStyle(p).overflowY
        if (o === 'auto' || o === 'scroll') {
          p.scrollTop += 40
          return true
        }
      }
    return false
  })
  expect(scrolled, 'the node page scrolls').toBe(true)
  await expect
    .poll(async () => (await button.boundingBox())!.y)
    .not.toBe(before)
  await expect.poll(beside).toBe(true)

  // The window resizes: it follows again.
  await page.setViewportSize({ width: 1100, height: 640 })
  await expect.poll(beside).toBe(true)
  await page.keyboard.press('Escape')
  await expect(popover).toHaveCount(0)
})
