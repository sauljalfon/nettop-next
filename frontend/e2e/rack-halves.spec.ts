import { expect, test, type Locator, type Page } from './fixtures'
import {
  addActiveDevices,
  fitted,
  freeUnits9And10,
  openRackInPhysical,
} from './helpers'
import { addBox } from './add-box'
import { command, newPlan, unique } from './plan-api'

// M5d part 4a Task 3, free halves on drag and add (D61, amended 2026-12-16; Phys-15): a wholly free unit is one unit.
// Rack A03 after addActiveDevices and freeUnits9And10: U3–7 taken, U9 and U10 free.

const slot = (page: Page, unit: number) =>
  page.getByTestId(`rack-slot-rack-a03-${unit}`)
const half = (page: Page, unit: number, side: 'left' | 'right') =>
  page.getByTestId(`rack-free-half-rack-a03-${unit}-${side}`)
const block = (page: Page, id: string) =>
  page.locator(`.rack-block[data-equipment-id="${id}"]`)

/** A point at `fraction` of the element's width, in the middle of its height. */
async function at(el: Locator, fraction: number) {
  const b = (await el.boundingBox())!
  return { x: b.width * fraction, y: b.height / 2, box: b }
}

async function openDraftRack(page: Page, planId: string) {
  await page.setViewportSize({ width: 1536, height: 864 })
  await page.goto(`/?plan=${planId}`)
  await fitted(page)
  await openRackInPhysical(page, 'Main Campus', 'Building A', 'Rack A03')
}

test('PS-06 a click anywhere on a wholly free unit opens the box for the whole unit; Half width is a toggle there', async ({
  page,
  request,
}) => {
  const id = await newPlan(request, unique('Halves'))
  await freeUnits9And10(request, id, await addActiveDevices(request, id))
  await openDraftRack(page, id)

  const u9 = slot(page, 9)
  // Hovering the right third lights the whole unit, never a half (D61, amended 2026-12-16).
  const right = await at(u9, 0.85)
  await u9.hover({ position: right })
  await expect(u9).toHaveAttribute('data-hot', 'true')
  await expect(u9).not.toHaveAttribute('data-halves', 'true')
  await expect(half(page, 9, 'right')).toHaveCount(0)

  await u9.click({ position: right })
  const box = addBox(page)
  await expect(box).toBeVisible()
  const halfWidth = box.getByRole('button', { name: 'Half width' })
  await expect(halfWidth).toHaveAttribute('aria-pressed', 'false')
  await expect(halfWidth).toBeEnabled()
  await expect(box.getByTestId('add-box-half-hint')).toHaveText(
    'Full width. Click Half width to share the unit with one other device.',
  )
  // Half width on: Left | Right, Left first; the box's choice lights its half on the rack.
  await halfWidth.click()
  await expect(halfWidth).toHaveAttribute('aria-pressed', 'true')
  await expect(box.getByRole('button', { name: 'Left' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await expect(box.getByTestId('add-box-half-hint')).toHaveText(
    'Half width: 1U, and the other half stays free for one more device.',
  )
  await box.getByRole('button', { name: 'Right' }).click()
  await expect(half(page, 9, 'right')).toHaveAttribute('data-lit', 'true')
  await expect(half(page, 9, 'left')).not.toHaveAttribute('data-lit', 'true')
  await expect(box).toContainText('U9 right')
  await page.keyboard.press('Escape')
  await expect(box).toHaveCount(0)
  // Focus goes back to the unit the box was opened from.
  await expect(u9).toBeFocused()

  // The left third is the whole unit too.
  await u9.click({ position: await at(u9, 0.1) })
  await expect(box).toBeVisible()
  await expect(box.getByRole('button', { name: 'Half width' })).toHaveAttribute(
    'aria-pressed',
    'false',
  )
})

test('PS-06 a free half beside a half device opens the box on it with Half width fixed, and says why', async ({
  page,
  request,
}) => {
  const id = await newPlan(request, unique('Halves'))
  const added = await addActiveDevices(request, id)
  await freeUnits9And10(request, id, added)
  // SRV-02 onto U9's left half: U9's right half is the only free part of it.
  await command(request, id, {
    type: 'move_equipment',
    placement: {
      equipmentId: added.srv02,
      rackId: 'rack-a03',
      unit: 9,
      half: 'left',
    },
  })
  await openDraftRack(page, id)

  await page.getByTestId('rack-half-rack-a03-9-right').click()
  const box = addBox(page)
  await expect(box).toBeVisible()
  const halfWidth = box.getByRole('button', { name: 'Half width' })
  await expect(halfWidth).toHaveAttribute('aria-pressed', 'true')
  await expect(halfWidth).toBeDisabled()
  await expect(box.getByTestId('add-box-half-hint')).toHaveText(
    'The other half holds SRV-02.',
  )
  await expect(box).toContainText('U9 right')
})

test('PS-07 Enter on a free unit opens the box for the whole unit', async ({
  page,
  request,
}) => {
  const id = await newPlan(request, unique('Halves'))
  await freeUnits9And10(request, id, await addActiveDevices(request, id))
  await openDraftRack(page, id)

  await slot(page, 10).focus()
  await page.keyboard.press('Enter')
  const box = addBox(page)
  await expect(box).toBeVisible()
  await expect(box.getByRole('button', { name: 'Half width' })).toHaveAttribute(
    'aria-pressed',
    'false',
  )
  // Closing it returns focus to the unit.
  await page.keyboard.press('Escape')
  await expect(box).toHaveCount(0)
  await expect(slot(page, 10)).toBeFocused()
  await page.keyboard.press(' ')
  await expect(box).toBeVisible()
  await page.keyboard.press('Escape')

  // The hint, under the rack's list (R6): a rack with equipment keeps the double-click line.
  await expect(page.getByTestId('rack-hint')).toHaveText(
    'Click a unit to see it here. Double-click a unit to open its page.',
  )
})

/** Starts a native drag of `from` (as `dragTo` does: hover, press, move) and holds it over `to` at `fraction` of its width. */
async function dragOver(
  page: Page,
  from: Locator,
  to: Locator,
  fraction: number,
) {
  await from.hover()
  await page.mouse.down()
  const p = await at(to, fraction)
  await page.mouse.move(p.box.x + p.x, p.box.y + p.y, { steps: 10 })
}

test('PS-08 a full-width 1U device dragged over a free unit outlines the whole unit and lands full width', async ({
  page,
  request,
}) => {
  const id = await newPlan(request, unique('Halves'))
  const added = await addActiveDevices(request, id)
  await freeUnits9And10(request, id, added)
  await openDraftRack(page, id)

  // SRV-02 (1U, full width at U6) over U10's right third: the whole unit outlined (M5d part 5), and the drop lands full width.
  const u10 = slot(page, 10)
  await dragOver(page, block(page, added.srv02), u10, 0.85)
  const footprint = page.getByTestId('drop-footprint')
  await expect(footprint).toHaveAttribute('data-units', '10')
  await expect(footprint).toHaveAttribute('data-fits', 'true')
  await expect(footprint).not.toHaveAttribute('data-half')
  await expect(u10).not.toHaveAttribute('data-halves', 'true')
  await page.mouse.up()
  await expect(block(page, added.srv02)).toHaveAttribute('data-unit', '10')
  await expect(block(page, added.srv02)).not.toHaveAttribute('data-half')
})

test('PS-08 a half device dragged over a free unit lights a half and lands on the side it is dropped on', async ({
  page,
  request,
}) => {
  const id = await newPlan(request, unique('Halves'))
  const added = await addActiveDevices(request, id)
  await freeUnits9And10(request, id, added)
  await openDraftRack(page, id)

  // SRV-01 (U5 left) just right of U10's middle: the right half lit, and the
  // drop lands there, not on its own (left) side.
  const u10 = slot(page, 10)
  await dragOver(page, block(page, added.srv01), u10, 0.6)
  await expect(u10).toHaveAttribute('data-halves', 'true')
  await expect(u10).toHaveAttribute('data-zone', 'right')
  await expect(half(page, 10, 'right')).toHaveAttribute('data-lit', 'true')
  await expect(half(page, 10, 'left')).not.toHaveAttribute('data-lit', 'true')
  // Its footprint is that half (M5d part 5).
  const footprint = page.getByTestId('drop-footprint')
  await expect(footprint).toHaveAttribute('data-half', 'right')
  await expect(footprint).toHaveAttribute('data-fits', 'true')
  await page.mouse.up()
  await expect(block(page, added.srv01)).toHaveAttribute('data-unit', '10')
  await expect(block(page, added.srv01)).toHaveAttribute('data-half', 'right')
})

test('PS-08 dragging a 2U device over a free unit shows no halves', async ({
  page,
  request,
}) => {
  const id = await newPlan(request, unique('Halves'))
  await freeUnits9And10(request, id, await addActiveDevices(request, id))
  await openDraftRack(page, id)

  const ups = block(page, 'ups-a03')
  const u9 = slot(page, 9)
  await dragOver(page, ups, u9, 0.85)
  // The unit is under the drag (a drop target), but a 2U item never shows halves.
  await expect(u9).not.toHaveAttribute('data-halves', 'true')
  await expect(page.getByTestId('rack-free-half-rack-a03-9-right')).toHaveCount(
    0,
  )
  // Its footprint is both units it would take, U9–10, full width (M5d part 5).
  await expect(page.getByTestId('drop-footprint')).toHaveAttribute(
    'data-units',
    '9 10',
  )
  // Let go off every drop target (the page heading): the UPS stays where it is.
  const heading = (await page.locator('h1.page-title').boundingBox())!
  await page.mouse.move(heading.x + 4, heading.y + 4, { steps: 10 })
  await page.mouse.up()
  await expect(ups).toHaveAttribute('data-unit', '1')
})

test('PS-08 in Installed a free unit never shows halves', async ({ page }) => {
  await page.setViewportSize({ width: 1536, height: 864 })
  await page.goto('/')
  await fitted(page)
  await openRackInPhysical(page, 'Main Campus', 'Building A', 'Rack A03')
  // Installed folds runs of 3+; U9–10 is a run of two, drawn unit by unit.
  const u9 = slot(page, 9)
  await u9.hover()
  await expect(u9).not.toHaveAttribute('data-halves', 'true')
  await expect(page.getByTestId('rack-free-half-rack-a03-9-left')).toHaveCount(
    0,
  )
})

test('PS-07 an empty rack in a plan says how to add', async ({
  page,
  request,
}) => {
  const id = await newPlan(request, unique('Halves'))
  const name = unique('Empty R')
  await command(request, id, {
    type: 'add_rack',
    rack: { nodeId: 'node-main-distribution', name, units: 12 },
  })
  await page.setViewportSize({ width: 1536, height: 864 })
  await page.goto(`/?plan=${id}`)
  await fitted(page)
  await openRackInPhysical(page, 'Main Campus', 'Main Distribution', name)
  await expect(page.getByTestId('rack-hint')).toHaveText(
    'Click a free unit, or drag from the library.',
  )
})
