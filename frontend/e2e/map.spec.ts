import { expect, test, type Page } from './fixtures'
import {
  cardPositions,
  fitted,
  viewport,
  viewportParts as parts,
} from './helpers'
import { BUILDING_A_RACK, pickAndOpenBox, boxAdd, addBox } from './add-box'
import { createModel, modelInput } from './models-api'
import { unique } from './plan-api'

/**
 * Opens each tool in turn; the dock sits beside the canvas and the map is not
 * refit: it pans sideways only (D66 R11), its first column 24 px right of the
 * dock, and back where it was when the dock closes.
 */
async function expectToolsBesideTheMap(page: Page, openers: string[]) {
  await fitted(page) // read the viewport only after the one-time fit has settled
  const bounds = (await page.locator('.flow-surface').boundingBox())!
  const port = await viewport(page)
  const firstColumn = page.locator('.react-flow__node').first()
  for (const name of openers) {
    await page.getByRole('button', { name, exact: true }).click()
    const dock = page.locator('.dock:not([hidden])')
    await expect(dock).toBeVisible()
    const d = (await dock.boundingBox())!
    const surface = (await page.locator('.flow-surface').boundingBox())!
    // The map's left edge is the dock's right edge; its other edges stay.
    expect(Math.abs(surface.x - (d.x + d.width))).toBeLessThanOrEqual(1)
    expect(surface.x + surface.width).toBe(bounds.x + bounds.width)
    expect(surface.y).toBe(bounds.y)
    expect(surface.height).toBe(bounds.height)
    // Nothing scrolls sideways.
    expect(
      await page.evaluate(() =>
        [
          document.documentElement,
          ...document.querySelectorAll('.studio, .workspace-canvas'),
        ].some((el) => el.scrollWidth > el.clientWidth + 1),
      ),
    ).toBe(false)
    // The tree is not refit: it pans, never zooms, and its y stays.
    await expect.poll(() => viewport(page)).not.toBe(port)
    const now = parts(await viewport(page))
    expect(now.zoom).toBe(parts(port).zoom)
    expect(now.y).toBe(parts(port).y)
    // Its first column is 24 px right of the dock.
    const left = Math.min(
      ...(await page
        .locator('.react-flow__node')
        .evaluateAll((els) => els.map((e) => e.getBoundingClientRect().left))),
    )
    expect(Math.abs(left - (surface.x + 24))).toBeLessThanOrEqual(1)
    await expect(firstColumn).toBeVisible()
    await page.getByRole('button', { name, exact: true }).click()
    await expect(dock).toHaveCount(0)
    expect(await page.locator('.flow-surface').boundingBox()).toEqual(bounds)
    // Closed, it pans back to where it was.
    await expect.poll(() => viewport(page)).toBe(port)
  }
}

test('C10 a tool opens the dock beside the canvas and the map is not refit: it pans beside the dock', async ({
  page,
}) => {
  await page.goto('/')
  await expectToolsBesideTheMap(page, ['Explore', 'Details'])
  // Add is for plans only: disabled in Installed, and the dock never shows it there.
  await expect(
    page
      .getByRole('toolbar', { name: 'Panels' })
      .getByRole('button', { name: 'Add', exact: true }),
  ).toBeDisabled()
  await expect(page.locator('.dock:not([hidden])')).toHaveCount(0)
})

test('C10b Add, in a plan, opens the dock beside the canvas and the map is not refit: it pans beside the dock', async ({
  page,
}) => {
  await page.goto('/?plan=expansion')
  await expectToolsBesideTheMap(page, ['Add'])
})

test('C10c the dock opened on another view: back on the tree, its first column is 24 px right of the dock (D66 R11)', async ({
  page,
}) => {
  await page.goto('/')
  await fitted(page)
  const port = parts(await viewport(page))
  await page.getByRole('button', { name: 'Physical', exact: true }).click()
  await expect(page.locator('.physical-explorer')).toBeVisible()
  await page
    .getByRole('toolbar', { name: 'Panels' })
    .getByRole('button', { name: 'Explore', exact: true })
    .click()
  const dock = page.locator('.dock:not([hidden])')
  await expect(dock).toBeVisible()
  await page.getByRole('button', { name: 'Conceptual', exact: true }).click()
  await fitted(page)
  const surface = (await page.locator('.flow-surface').boundingBox())!
  const d = (await dock.boundingBox())!
  expect(Math.abs(surface.x - (d.x + d.width))).toBeLessThanOrEqual(1)
  // Panned once the cards are measured: never zoomed, the same height.
  await expect
    .poll(async () => {
      const left = Math.min(
        ...(await page
          .locator('.react-flow__node')
          .evaluateAll((els) =>
            els.map((e) => e.getBoundingClientRect().left),
          )),
      )
      return Math.abs(left - (surface.x + 24)) <= 1
    })
    .toBe(true)
  const now = parts(await viewport(page))
  expect(now.zoom).toBe(port.zoom)
  expect(now.y).toBe(port.y)
})

test('C12 saving and refetching reconcile by ID without refitting or resetting the tree', async ({
  page,
  request,
}) => {
  const model = await createModel(request, modelInput(unique('C12')))
  await page.goto('/?plan=expansion')
  await fitted(page) // read the viewport only after the one-time fit has settled
  // A switch with no cable goes under No AGG: that card is not there yet.
  const added = page.locator('[data-card-key="none|node-building-a"]')
  await expect(added).toHaveCount(0)
  const port = await viewport(page)
  const before = await cardPositions(page)

  // The switch is added in Physical, through the box at a free unit of Rack A03.
  await pickAndOpenBox(page, model.name, BUILDING_A_RACK, 4)
  await addBox(page).getByLabel('Name').fill('EDGE-SAVED')
  await boxAdd(page).click()
  await expect(page.getByRole('status')).toContainText('revision 2')
  await page.getByRole('button', { name: 'Conceptual', exact: true }).click()
  await fitted(page)

  // The refetched plan shows the new switch under No AGG, in the same viewport.
  await expect(added).toContainText('1')
  await expect(added).toContainText('Building A')
  expect(await viewport(page)).toBe(port)
  // Cards that were there stay where they were; only the top row recentres over the new group.
  const after = await cardPositions(page)
  for (const [key, at] of Object.entries(before))
    if (key !== 'bb-01') expect(after[key]).toBe(at)
})
