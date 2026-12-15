import { expect, test, type Locator, type Page } from './fixtures'
import {
  addActiveDevices,
  fitted,
  freeUnits9And10,
  openRackInPhysical,
} from './helpers'
import { addBox } from './add-box'
import { command, newPlan, unique } from './plan-api'

// M5d part 4a Task 3, free halves on hover, drag and add (D61 Q3; Phys-15).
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

test('PS-06 a click on a free unit’s right third opens the box on that half; its middle opens it full width', async ({
  page,
  request,
}) => {
  const id = await newPlan(request, unique('Halves'))
  await freeUnits9And10(request, id, await addActiveDevices(request, id))
  await openDraftRack(page, id)

  const u9 = slot(page, 9)
  await expect(u9).not.toHaveAttribute('data-halves', 'true')
  const right = await at(u9, 0.85)
  await u9.hover({ position: right })
  await expect(u9).toHaveAttribute('data-halves', 'true')
  await expect(u9).toHaveAttribute('data-zone', 'right')
  await expect(half(page, 9, 'right')).toHaveAttribute('data-lit', 'true')
  await expect(half(page, 9, 'left')).not.toHaveAttribute('data-lit', 'true')

  await u9.click({ position: right })
  const box = addBox(page)
  await expect(box).toBeVisible()
  const halfWidth = box.getByRole('button', { name: 'Half width' })
  await expect(halfWidth).toHaveAttribute('aria-pressed', 'true')
  await expect(halfWidth).toBeDisabled()
  await expect(box.getByRole('button', { name: 'Right' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await expect(box.getByTestId('add-box-half-hint')).toHaveText(
    'Half width: 1U, and the other half stays free for one more device.',
  )
  // The box's choice stays lit on the rack, and its header names the half.
  await expect(half(page, 9, 'right')).toHaveAttribute('data-lit', 'true')
  await expect(box).toContainText('U9 right')
  await page.keyboard.press('Escape')
  await expect(box).toHaveCount(0)
  // Focus goes back to the unit the box was opened from, its half included.
  await expect(u9).toBeFocused()

  // The middle third lights both halves: the whole unit.
  const middle = await at(u9, 0.5)
  await u9.hover({ position: middle })
  await expect(u9).toHaveAttribute('data-zone', 'whole')
  await expect(half(page, 9, 'left')).toHaveAttribute('data-lit', 'true')
  await expect(half(page, 9, 'right')).toHaveAttribute('data-lit', 'true')
  await u9.click({ position: middle })
  await expect(box).toBeVisible()
  await expect(box.getByRole('button', { name: 'Half width' })).toHaveAttribute(
    'aria-pressed',
    'false',
  )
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

test('PS-08 dragging a 1U device over a free unit lights a half and the drop puts it there', async ({
  page,
  request,
}) => {
  const id = await newPlan(request, unique('Halves'))
  const added = await addActiveDevices(request, id)
  await freeUnits9And10(request, id, added)
  await openDraftRack(page, id)

  // SRV-02 (1U, full width at U6) over U10's right third: the right half lit, and the drop lands there.
  const u10 = slot(page, 10)
  await dragOver(page, block(page, added.srv02), u10, 0.85)
  await expect(u10).toHaveAttribute('data-halves', 'true')
  await expect(u10).toHaveAttribute('data-zone', 'right')
  await expect(half(page, 10, 'right')).toHaveAttribute('data-lit', 'true')
  await expect(half(page, 10, 'left')).not.toHaveAttribute('data-lit', 'true')
  await page.mouse.up()
  await expect(block(page, added.srv02)).toHaveAttribute('data-unit', '10')
  await expect(block(page, added.srv02)).toHaveAttribute('data-half', 'right')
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
