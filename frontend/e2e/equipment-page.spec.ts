import { expect, test, type Page } from './fixtures'
import { fitted, openEquipmentPage, openRackInPhysical } from './helpers'
import {
  addRoom,
  addSwitch,
  command,
  newPlan,
  planWith32RowHdf,
  unique,
} from './plan-api'

// Workbench part 2, task 1: the equipment page's bar, details line and ⋯ menu.
test.use({ viewport: { width: 1536, height: 864 } })

const root = (page: Page) => page.locator('.physical-explorer')
const bar = (page: Page) => page.getByTestId('equipment-bar')
const more = (page: Page) => page.getByRole('button', { name: 'More actions' })
const menu = (page: Page) => page.getByRole('menu')

async function openEquipment(
  page: Page,
  site: string,
  node: string,
  rack: string,
  id: string,
) {
  await openRackInPhysical(page, site, node, rack)
  await page.locator(`.rack-block[data-equipment-id="${id}"]`).dblclick()
  await expect(root(page)).toHaveAttribute('data-physical-level', 'equipment')
}
const openHdf01 = (page: Page) =>
  openEquipment(page, 'Main Campus', 'North Sub-main', 'Rack SM01', 'hdf-01')
const openEdge17 = (page: Page) =>
  openEquipment(page, 'Main Campus', 'Building A', 'Rack A03', 'edge-17')

/** The middle of a control, vertically. */
async function centreY(loc: ReturnType<Page['locator']>) {
  const box = await loc.boundingBox()
  expect(box).not.toBeNull()
  return box!.y + box!.height / 2
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await fitted(page)
})

test('EP-01 one heading: Back and the breadcrumb on one line above the title, the controls on the title’s line, no strip, no card header', async ({
  page,
}) => {
  await openHdf01(page)
  const crumbLine = [
    page.getByRole('button', { name: 'Back', exact: true }),
    page.getByRole('navigation', { name: 'Breadcrumbs' }),
  ]
  const crumbYs = []
  for (const c of crumbLine) {
    await expect(bar(page).locator(c)).toBeVisible()
    crumbYs.push(Math.round(await centreY(c)))
  }
  expect(Math.max(...crumbYs) - Math.min(...crumbYs)).toBeLessThanOrEqual(2)
  expect(crumbYs[0]).toBeLessThan(
    Math.round(await centreY(bar(page).getByRole('heading', { level: 1 }))),
  )
  const controls = [
    page.locator('h1.page-title'),
    page.getByRole('group', { name: 'Side' }),
    page.getByRole('group', { name: 'Numbers' }),
    page.getByRole('button', { name: 'Open in inventory' }),
    more(page),
  ]
  const ys = []
  for (const c of controls) {
    await expect(c).toBeVisible()
    ys.push(Math.round(await centreY(c)))
  }
  expect(Math.max(...ys) - Math.min(...ys)).toBeLessThanOrEqual(2)
  await expect(page.getByTestId('scope-note')).toHaveCount(0)
  await expect(page.getByTestId('rack-strip')).toHaveCount(0)
  await expect(page.locator('.face-head')).toHaveCount(0)
  // R5: the facts strip says what it is; the place is the breadcrumb's alone.
  const facts = page.getByTestId('equipment-facts')
  await expect(facts).toContainText('positions')
  await expect(facts).toContainText('free on the front')
  await expect(facts).toContainText('rows')
  await expect(facts).toContainText('height')
  await expect(facts).not.toContainText('Rack SM01')
  const crumbs = bar(page).getByRole('navigation', { name: 'Breadcrumbs' })
  await expect(crumbs).toContainText('Main Campus')
  await expect(crumbs).toContainText('North Sub-main')
  await expect(crumbs).toContainText('Rack SM01')
  await expect(page.getByTestId('equipment-details')).toHaveCount(0)
})

test('EP-02 ‹ › step through the rack', async ({ page }) => {
  await openEdge17(page)
  // Rack A03 top to bottom: CM-A03, PANEL-A, EDGE-17, UPS-A03.
  const previous = page.getByRole('button', { name: 'Previous in this rack' })
  const next = page.getByRole('button', { name: 'Next in this rack' })
  // R5: icon buttons, the neighbour's name in their tooltip and name (Phys-13).
  await expect(previous).toHaveAttribute(
    'title',
    'Previous in this rack: PANEL-A',
  )
  await expect(next).toHaveAttribute('title', 'Next in this rack: UPS-A03')
  await expect(previous).toHaveAccessibleName('Previous in this rack: PANEL-A')
  await expect(next).toHaveAccessibleName('Next in this rack: UPS-A03')
  await next.click()
  await expect(root(page)).toHaveAttribute(
    'data-location',
    /equipment:ups-a03$/,
  )
  // The last one has no next.
  await expect(next).toHaveCount(0)
  await expect(previous).toHaveAccessibleName(/EDGE-17/)
  await previous.click()
  await expect(root(page)).toHaveAttribute(
    'data-location',
    /equipment:edge-17$/,
  )
  await previous.click()
  await expect(root(page)).toHaveAttribute(
    'data-location',
    /equipment:panel-a$/,
  )
  await previous.click()
  await expect(root(page)).toHaveAttribute('data-location', /equipment:cm-a03$/)
  // The first one has no previous.
  await expect(previous).toHaveCount(0)
  await expect(next).toHaveAccessibleName(/PANEL-A/)
})

test('EP-03 the ⋯ menu: Installed has History, a disabled Move, Print sheet and Show on map; a plan enables Move and adds Duplicate… and Delete…', async ({
  page,
  request,
}) => {
  await openEdge17(page)
  await expect(more(page)).toHaveAttribute('aria-haspopup', 'menu')
  await expect(more(page)).toHaveAttribute('aria-expanded', 'false')
  await more(page).click()
  await expect(more(page)).toHaveAttribute('aria-expanded', 'true')
  await expect(menu(page).getByRole('menuitem')).toHaveText([
    'History',
    'Set model…',
    /^Move to another rack…\s*Installed is read-only\. Changes are made in a draft\.$/,
    'Print sheet',
    'Show on map',
  ])
  await expect(
    menu(page).getByRole('menuitem', { name: /Move to another rack/ }),
  ).toBeDisabled()
  // Escape closes it with focus back on the button.
  await page.keyboard.press('Escape')
  await expect(menu(page)).toHaveCount(0)
  await expect(more(page)).toBeFocused()
  // Print sheet still produces the sheet.
  await more(page).click()
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    menu(page).getByRole('menuitem', { name: 'Print sheet' }).click(),
  ])
  expect(download.suggestedFilename()).toMatch(/\.pdf$/)
  await expect(menu(page)).toHaveCount(0)

  // In a plan: all four, and Delete… opens the same confirm.
  const id = await newPlan(request, 'EP-03 menu')
  await page.goto(`/?plan=${id}`)
  await fitted(page)
  await openEdge17(page)
  await more(page).click()
  await expect(menu(page).getByRole('menuitem')).toHaveText([
    'History',
    /^Set model…\s*Set model in Installed$/,
    'Move to another rack…',
    'Print sheet',
    'Duplicate…',
    'Show on map',
    'Delete…',
  ])
  await menu(page).getByRole('menuitem', { name: 'Delete…' }).click()
  await expect(menu(page)).toHaveCount(0)
  const confirm = page.getByRole('group', { name: 'Confirm delete' })
  await expect(confirm).toContainText('its 24 ports and 3 cables')
  await page.keyboard.press('Escape')
  await expect(confirm).toHaveCount(0)
  await expect(more(page)).toBeFocused()
})

test('EP-04 the bar fits at 1280×720 with a long Hebrew name', async ({
  page,
  request,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  const id = await newPlan(request, 'EP-04 long name')
  await command(request, id, {
    type: 'add_hdf',
    hdf: {
      name: 'לוח-ניתוב-ראשי-בניין-שתים-עשרה-קומה-שלישית',
      rackId: 'rack-a03',
      unit: 3,
      height: 3,
      rows: 2,
    },
  })
  await page.goto(`/?plan=${id}`)
  await fitted(page)
  await openRackInPhysical(page, 'Main Campus', 'Building A', 'Rack A03')
  await page.locator('.rack-block', { hasText: 'לוח-ניתוב-ראשי' }).dblclick()
  await expect(root(page)).toHaveAttribute('data-physical-level', 'equipment')
  const controls = [
    page.getByRole('group', { name: 'Side' }),
    page.getByRole('group', { name: 'Numbers' }),
    page.getByRole('button', { name: 'Open in inventory' }),
    more(page),
  ]
  const ys = []
  for (const c of controls) {
    await expect(c).toBeVisible()
    const box = (await c.boundingBox())!
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(1280)
    ys.push(Math.round(box.y + box.height / 2))
  }
  expect(Math.max(...ys) - Math.min(...ys)).toBeLessThanOrEqual(2)
  // The heading is the crumbs, then the title (two lines at most, R5) with the facts and the controls.
  const barBox = (await bar(page).boundingBox())!
  expect(barBox.height).toBeLessThan(130)
  // A Hebrew name keeps its start and its direction; the title is never more than two lines.
  const name = await bar(page)
    .locator('h1')
    .evaluate((h) => ({
      lines: Math.round(
        h.clientHeight / Number.parseFloat(getComputedStyle(h).lineHeight),
      ),
      direction: getComputedStyle(h.querySelector('bdi')!).direction,
    }))
  expect(name.lines).toBeLessThanOrEqual(2)
  expect(name.direction).toBe('rtl')
  await page.screenshot({ path: 'test-results/workbench-2/hebrew-1280.png' })
})

test('EP-05 the face is right under the details line', async ({ page }) => {
  await openEdge17(page)
  const barBox = (await bar(page).boundingBox())!
  const faceBox = (await page
    .getByRole('region', { name: 'EDGE-17 face' })
    .boundingBox())!
  expect(faceBox.y - (barBox.y + barBox.height)).toBeLessThan(60)
})

const panel = (page: Page) => page.getByTestId('endpoint-detail')
const jack = (page: Page, id: string) =>
  page.locator(`[data-testid="face-endpoint"][data-endpoint-id="${id}"]`)
const faceCard = (page: Page, name: string) =>
  page.getByRole('region', { name: `${name} face` })
const cardOrigin = async (page: Page) => {
  const b = (await page.locator('.face-card').boundingBox())!
  return { x: b.x, y: b.y }
}

test('EP-06 (D50) the port panel opens only for a selected jack', async ({
  page,
}) => {
  await openHdf01(page)
  await expect(panel(page)).toHaveCount(0)
  const before = await cardOrigin(page)
  await page.screenshot({
    path: 'test-results/workbench-2/hdf-01-nothing-selected.png',
  })

  const free = jack(page, 'hdf-01:sp-1D:1:f')
  await free.click()
  await expect(panel(page)).toBeVisible()
  await expect(free).toHaveAttribute('data-selected', 'true')
  // Beside the face, not over it, and the face does not move.
  const face = (await page.locator('.face-card').boundingBox())!
  const side = (await panel(page).boundingBox())!
  expect(side.x).toBeGreaterThanOrEqual(face.x + face.width - 1)
  expect(await cardOrigin(page)).toEqual(before)

  const close = page.getByRole('button', { name: 'Close Port details' })
  await close.click()
  await expect(panel(page)).toHaveCount(0)
  await expect(page.locator('[data-selected="true"]')).toHaveCount(0)
  await expect.poll(() => cardOrigin(page)).toEqual(before)

  // Escape from inside the panel does the same, and focus goes to the jack.
  await free.click()
  await expect(panel(page)).toBeVisible()
  await panel(page).getByRole('button', { name: 'Show on map' }).focus()
  await page.keyboard.press('Escape')
  await expect(panel(page)).toHaveCount(0)
  await expect(page.locator('[data-selected="true"]')).toHaveCount(0)
  await expect.poll(() => cardOrigin(page)).toEqual(before)
  await expect(free).toBeFocused()

  // Back still works after closing.
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(root(page)).toHaveAttribute('data-physical-level', /./)
})

test('EP-07 the port actions come first', async ({ page, request }) => {
  const id = await newPlan(request, 'EP-07 actions')
  await page.goto(`/?plan=${id}`)
  await fitted(page)
  await openHdf01(page)

  await jack(page, 'hdf-01:sp-1D:1:f').click()
  await expect(panel(page)).toBeVisible()
  // The connect popover may open at a free jack; the panel's own buttons count.
  const connect = panel(page).getByRole('button', { name: 'Connect…' })
  const range = panel(page).getByRole('button', { name: 'Connect a range…' })
  const label = panel(page).locator('.detail-head')
  const cableSection = panel(page).getByTestId('peer-actions')
  const y = async (l: ReturnType<Page['locator']>) => (await l.boundingBox())!.y
  expect(await y(connect)).toBeLessThan(await y(label))
  expect(await y(range)).toBeLessThan(await y(label))
  expect(await y(range)).toBeLessThan(await y(cableSection))

  await page.keyboard.press('Escape')
  await jack(page, 'hdf-01:sp-3C:5:f').click()
  const disconnect = panel(page).getByRole('button', { name: /^Disconnect/ })
  await expect(disconnect).toBeVisible()
  expect(await y(disconnect)).toBeLessThan(await y(label))
  expect(await y(disconnect)).toBeLessThan(await y(cableSection))
  await page.screenshot({
    path: 'test-results/workbench-2/hdf-01-cabled-in-plan.png',
  })
})

const openUps = (page: Page) =>
  openEquipment(page, 'Main Campus', 'Building A', 'Rack A03', 'ups-a03')

test('EP-09 a rack item’s page has the same bar; its facts are its height', async ({
  page,
  request,
}) => {
  await openUps(page)
  await expect(bar(page)).toBeVisible()
  await expect(
    bar(page).getByRole('navigation', { name: 'Breadcrumbs' }),
  ).toBeVisible()
  // Last in Rack A03: a previous, no next.
  await expect(
    bar(page).getByRole('button', { name: 'Previous in this rack' }),
  ).toHaveAccessibleName(/EDGE-17/)
  await expect(page.getByRole('group', { name: 'Side' })).toHaveCount(0)
  await expect(page.getByRole('group', { name: 'Numbers' })).toHaveCount(0)
  // R5: a rack item's facts are its height only; the place is the breadcrumb's.
  await expect(page.getByTestId('equipment-facts')).toHaveText(
    /^\s*height\s*2U\s*$/,
  )
  const crumbs = bar(page).getByRole('navigation', { name: 'Breadcrumbs' })
  await expect(crumbs).toContainText('Building A')
  await expect(crumbs).toContainText('Rack A03')
  // Its type is in its details' Type field (UPS), and the head has no Edit details (the details have their own).
  await expect(
    page
      .getByTestId('equipment-details')
      .locator('.details-values > div')
      .filter({ has: page.locator('dt', { hasText: /^Type$/ }) })
      .locator('dd'),
  ).toHaveText('UPS')
  await expect(
    bar(page).getByRole('button', { name: 'Edit details' }),
  ).toHaveCount(0)
  await expect(page.getByTestId('no-ports').first()).toHaveText('No ports')
  await expect(page.locator('.equipment-page')).toContainText('Type')
  await expect(page.getByTestId('rack-strip')).toHaveCount(0)
  await expect(page.locator('.face-head')).toHaveCount(0)
  // Installed: History, and a Move that says a plan is needed (no sheet, no map).
  await more(page).click()
  await expect(menu(page).getByRole('menuitem')).toHaveText([
    'History',
    /^Move to another rack…\s*Installed is read-only\. Changes are made in a draft\.$/,
  ])
  await page.keyboard.press('Escape')
  await expect(
    page.locator('.equipment-page').getByRole('button', { name: /^Delete/ }),
  ).toHaveCount(0)
  await page.screenshot({
    path: 'test-results/workbench-2/rack-item-installed.png',
  })

  const id = await newPlan(request, 'EP-09 rack item')
  await page.goto(`/?plan=${id}`)
  await fitted(page)
  await openUps(page)
  await expect(
    page.locator('.equipment-page').getByRole('button', { name: /^Delete/ }),
  ).toHaveCount(0)
  await more(page).click()
  await expect(menu(page).getByRole('menuitem')).toHaveText([
    'History',
    'Move to another rack…',
    'Delete…',
  ])
  await page.screenshot({
    path: 'test-results/workbench-2/rack-item-plan-menu.png',
  })
  await menu(page).getByRole('menuitem', { name: 'Delete…' }).click()
  const confirm = page.getByRole('group', { name: 'Confirm delete' })
  await expect(confirm).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(confirm).toHaveCount(0)
  await expect(more(page)).toBeFocused()
})

test('EP-10 (D50) the port panel opens in the side column right of the face, not in the dock; the face and the column fill the page and the card holds the plate', async ({
  page,
}) => {
  await openHdf01(page)
  const dockWas = await page.locator('.dock:not([hidden])').count()
  await jack(page, 'hdf-01:sp-1D:1:f').click()
  await expect(panel(page)).toBeVisible()
  const card = (await faceCard(page, 'HDF-01').boundingBox())!
  const side = (await panel(page).boundingBox())!
  const column = (await page.getByTestId('work-side').boundingBox())!
  // The card is in the work area's side column, not in the dock, and the dock did not open for it.
  expect(await page.locator('.dock:not([hidden])').count()).toBe(dockWas)
  expect(await page.getByRole('tab', { name: 'Port' }).count()).toBe(0)
  expect(side.x).toBeGreaterThanOrEqual(column.x - 1)
  expect(side.x + side.width).toBeLessThanOrEqual(column.x + column.width + 1)
  expect(side.x).toBeGreaterThanOrEqual(card.x + card.width - 1)
  expect(side.x + side.width).toBeLessThanOrEqual(1536)
  const plate = (await page
    .locator('.faceplate[data-kind="hdf"]')
    .boundingBox())!
  // The face card and the side column fill the page's column; the plate lies inside the card.
  const main = (await page.locator('.equipment-main').boundingBox())!
  expect(
    Math.abs(column.x + column.width - (main.x + main.width)),
  ).toBeLessThanOrEqual(1)
  expect(Math.abs(card.x - main.x)).toBeLessThanOrEqual(1)
  expect(plate.x).toBeGreaterThanOrEqual(card.x)
  expect(plate.x + plate.width).toBeLessThanOrEqual(card.x + card.width + 0.5)
  const blockD = (await page
    .locator('[data-testid="face-block"][data-block$="D"]')
    .last()
    .boundingBox())!
  expect(plate.x + plate.width - (blockD.x + blockD.width)).toBeLessThan(24)
  await page.screenshot({ path: 'test-results/space/hdf-01-1536.png' })
  await page.setViewportSize({ width: 1920, height: 1080 })
  await expect(panel(page)).toBeVisible()
  await page.screenshot({ path: 'test-results/space/hdf-01-1920.png' })
})

test('EP-11 (D50) a tall HDF keeps readable jacks inside its plate; the page may scroll', async ({
  page,
  request,
}) => {
  const id = await planWith32RowHdf(request)
  await page.goto(`/?plan=${id}`)
  await fitted(page)
  await openRackInPhysical(page, 'Main Campus', 'North Sub-main', 'Rack SM01')
  await page
    .locator('.rack-block[data-kind="hdf"]', { hasText: 'HDF-BIG' })
    .dblclick()
  await expect(root(page)).toHaveAttribute('data-physical-level', 'equipment')
  await expect(page.locator('.faceplate[data-fit]')).toHaveCount(1)
  const m = await page.locator('.faceplate[data-fit]').evaluate((plate) => {
    const p = plate.getBoundingClientRect()
    const jacks = [
      ...plate.querySelectorAll('[data-testid="face-endpoint"]'),
    ].map((j) => j.getBoundingClientRect())
    return {
      count: jacks.length,
      small: jacks.filter((r) => r.width < 17.5).length,
      outside: jacks.filter(
        (r) =>
          r.left < p.left - 0.5 ||
          r.right > p.right + 0.5 ||
          r.top < p.top - 0.5 ||
          r.bottom > p.bottom + 0.5,
      ).length,
    }
  })
  expect(m.count).toBe(768)
  expect(m.small).toBe(0)
  expect(m.outside).toBe(0)
  await page.screenshot({ path: 'test-results/space/hdf-32-1536.png' })
})

test('EP-12 a switch page with a port selected', async ({ page }) => {
  await openEdge17(page)
  await page.locator('[data-testid="face-endpoint"]').first().click()
  await expect(panel(page)).toBeVisible()
  await page.screenshot({ path: 'test-results/space/edge-17-1536.png' })
})

// Workbench part 2b, task 2 (D50: the path card under the face and the column).
const pathBar = (page: Page) => page.getByRole('region', { name: 'Path' })
const plates = (page: Page) => pathBar(page).getByTestId('path-plate')
const plateNames = (page: Page) =>
  plates(page).evaluateAll((els) =>
    els.map((e) => e.querySelector('.pn-top bdi')?.textContent),
  )
const documentScrolls = (page: Page) =>
  page.evaluate(() => {
    const el = document.scrollingElement!
    return {
      top: el.scrollTop,
      over: el.scrollHeight - el.clientHeight,
      left: el.scrollLeft,
      wide: el.scrollWidth - el.clientWidth,
    }
  })

test('EP-13 (D50) a selected jack’s path is drawn in the path card under the face', async ({
  page,
}) => {
  await openEdge17(page)
  // R7: no jack, no path card: the ports table is under the face.
  await expect(pathBar(page)).toHaveCount(0)
  await expect(page.getByTestId('ports-table')).toBeVisible()

  await jack(page, 'edge-17:p1').click()
  await expect(pathBar(page)).toBeVisible()
  await expect(
    pathBar(page).getByRole('heading', { name: /^Path of/ }),
  ).toContainText('Port 1')
  expect(await plateNames(page)).toEqual([
    'EDGE-17',
    'PANEL-A',
    'HDF-01',
    'HDF-02',
    'AGG-03',
  ])
  // One line: the plates share a y.
  const ys = await plates(page).evaluateAll((els) =>
    els.map((e) => Math.round(e.getBoundingClientRect().y)),
  )
  expect(new Set(ys).size).toBe(1)
  await expect(pathBar(page)).toContainText('4 cables')
  await expect(pathBar(page).getByTestId('path-summary')).toHaveText(
    /4 cables · 5 places · EDGE-17 → AGG-03/,
  )
  await expect(plates(page).last()).toContainText('AGG')
  await expect(pathBar(page).getByTestId('path-cable')).toHaveCount(4)
  // The card is in the page, under the face (not fixed to the window); the document does not scroll.
  await expect(pathBar(page)).not.toHaveCSS('position', 'fixed')
  const bar = (await pathBar(page).boundingBox())!
  const face = (await page.locator('.face-card').boundingBox())!
  expect(bar.y).toBeGreaterThanOrEqual(face.y + face.height - 1)
  expect(await documentScrolls(page)).toEqual({
    top: 0,
    over: 0,
    left: 0,
    wide: 0,
  })
  await page.screenshot({ path: 'test-results/path/edge-17-port-1.png' })
  // The port panel no longer draws the chain or the walk sheet.
  await expect(panel(page).getByTestId('chain')).toHaveCount(0)
  await expect(panel(page).getByTestId('walk-sheet')).toHaveCount(0)
})

test('EP-14 from an HDF position the path runs both ways', async ({ page }) => {
  await openHdf01(page)
  await jack(page, 'hdf-01:sp-3C:5:f').click()
  await expect(pathBar(page)).toBeVisible()
  const names = await plateNames(page)
  const here = await plates(page).evaluateAll((els) =>
    els.findIndex((e) => e.getAttribute('data-here') === 'true'),
  )
  expect(names[here]).toBe('HDF-01')
  expect(here).toBeGreaterThan(0)
  expect(here).toBeLessThan(names.length - 1)
  // The selected plate is the only one that is not a button.
  await expect(
    pathBar(page).getByTestId('path-plate').nth(here),
  ).toHaveJSProperty('tagName', 'DIV')
  await expect(
    pathBar(page).getByRole('button', { name: /^Open (?!the Trace page)/ }),
  ).toHaveCount(names.length - 1)
  await page.screenshot({ path: 'test-results/path/hdf-01-3c5.png' })
})

test('EP-15 (R7) a free jack leaves the path card as its one line; the jack card says it is free', async ({
  page,
}) => {
  await openEdge17(page)
  await jack(page, 'edge-17:p4').click()
  await expect(pathBar(page)).toHaveText(
    'Port 4 has no cable, so it has no path.',
  )
  await expect(plates(page)).toHaveCount(0)
  await expect(pathBar(page)).not.toContainText('No cable on this jack')
  await expect(panel(page)).toBeVisible()
  await page.screenshot({ path: 'test-results/path/free-jack.png' })
})

test('EP-16 a plate opens that equipment on that jack', async ({ page }) => {
  await openEdge17(page)
  await jack(page, 'edge-17:p1').click()
  await pathBar(page)
    .getByRole('button', { name: /^Open HDF-02/ })
    .click()
  await expect(root(page)).toHaveAttribute('data-location', /equipment:hdf-02/)
  await expect
    .poll(() => root(page).getAttribute('data-selected-endpoint'))
    .toBe('hdf-02:sp-2B:3:f')
  await expect(jack(page, 'hdf-02:sp-2B:3:f')).toHaveAttribute(
    'data-selected',
    'true',
  )
  // Its own path shows, with HDF-02 as the selected plate.
  await expect(pathBar(page)).toBeVisible()
  await expect(
    pathBar(page).locator('[data-testid="path-plate"][data-here="true"]'),
  ).toContainText('HDF-02')
})

test('EP-17 (D50) Close path on the path card clears the selection', async ({
  page,
}) => {
  await openEdge17(page)
  await jack(page, 'edge-17:p1').click()
  await expect(pathBar(page)).toBeVisible()
  await pathBar(page).getByRole('button', { name: 'Close path' }).click()
  await expect(plates(page)).toHaveCount(0)
  await expect(pathBar(page)).toHaveCount(0)
  await expect(panel(page)).toHaveCount(0)
  await expect(page.locator('[data-selected="true"]')).toHaveCount(0)
  await expect(jack(page, 'edge-17:p1')).toBeFocused()
})

test('EP-18 (D50) at 1280×720 a long path fits the card or scrolls inside it', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await openEdge17(page)
  await jack(page, 'edge-17:p1').click()
  await expect(pathBar(page)).toBeVisible()
  expect(await documentScrolls(page)).toEqual({
    top: 0,
    over: 0,
    left: 0,
    wide: 0,
  })
  const line = pathBar(page).getByTestId('path-line')
  // Either all of it fits, or the line scrolls on its own; the page never does.
  const m = await line.evaluate((el) => ({
    scrolls: el.scrollWidth > el.clientWidth,
    overflowX: getComputedStyle(el).overflowX,
  }))
  expect(m.overflowX).toMatch(/auto|scroll/)
  const here = (await pathBar(page)
    .locator('[data-testid="path-plate"][data-here="true"]')
    .boundingBox())!
  expect(here.x).toBeGreaterThanOrEqual(0)
  expect(here.x + here.width).toBeLessThanOrEqual(1280)
  await page.screenshot({ path: 'test-results/path/edge-17-1280.png' })
})

test('EP-18a a plan’s proposed cable is dashed in the path', async ({
  page,
  request,
}) => {
  const id = await newPlan(request, 'EP-19 path')
  await command(request, id, {
    type: 'add_cable',
    cable: { a: 'edge-17:p4', b: 'panel-a:10:f' },
  })
  await page.goto(`/?plan=${id}`)
  await fitted(page)
  await openEdge17(page)
  await jack(page, 'edge-17:p4').click()
  await expect(pathBar(page)).toContainText('1 cable')
  const cable = pathBar(page).getByTestId('path-cable')
  await expect(cable).toHaveAttribute('data-proposed', 'true')
  await expect(cable.locator('.cable-line')).toHaveCSS(
    'border-top-style',
    'dashed',
  )
  await page.screenshot({ path: 'test-results/path/plan-proposed.png' })
})

test('EP-18b with Pigtails an HDF jack in the path is named by its fibers', async ({
  page,
}) => {
  await openHdf01(page)
  await page
    .getByRole('group', { name: 'Numbers' })
    .getByRole('button', { name: 'Pigtails' })
    .click()
  await jack(page, 'hdf-01:sp-3C:5:f').click()
  await expect(pathBar(page)).toContainText('3C/9,10')
  await expect(
    pathBar(page).getByRole('heading', { name: /^Path of/ }),
  ).toContainText('3C/9,10')
  await page.screenshot({ path: 'test-results/path/hdf-pigtails.png' })
})

test('EP-18c (D50) a tall HDF with a jack selected keeps every jack inside its plate and the path card is under it; the page may scroll', async ({
  page,
  request,
}) => {
  const id = await planWith32RowHdf(request)
  await page.goto(`/?plan=${id}`)
  await fitted(page)
  await openRackInPhysical(page, 'Main Campus', 'North Sub-main', 'Rack SM01')
  await page
    .locator('.rack-block[data-kind="hdf"]', { hasText: 'HDF-BIG' })
    .dblclick()
  await expect(root(page)).toHaveAttribute('data-physical-level', 'equipment')
  await page
    .locator('.faceplate[data-fit] [data-testid="face-endpoint"]')
    .first()
    .click()
  await expect(pathBar(page)).toBeVisible()
  const m = await page.locator('.faceplate[data-fit]').evaluate((plate) => {
    const p = plate.getBoundingClientRect()
    const jacks = [
      ...plate.querySelectorAll('[data-testid="face-endpoint"]'),
    ].map((j) => j.getBoundingClientRect())
    return {
      small: jacks.filter((r) => r.width < 17.5).length,
      outside: jacks.filter(
        (r) =>
          r.left < p.left - 0.5 ||
          r.right > p.right + 0.5 ||
          r.top < p.top - 0.5 ||
          r.bottom > p.bottom + 0.5,
      ).length,
    }
  })
  expect(m.small).toBe(0)
  expect(m.outside).toBe(0)
  const bar = (await pathBar(page).boundingBox())!
  const card = (await faceCard(page, 'HDF-BIG').boundingBox())!
  expect(bar.y).toBeGreaterThanOrEqual(card.y + card.height - 1)
  await page.screenshot({ path: 'test-results/path/hdf-32-path.png' })
})

// Workbench part 2b, task 3: Connects to.
const connects = (page: Page) =>
  page.getByRole('region', { name: 'Connects to' })
const lines = (page: Page) => connects(page).getByTestId('connects-line')

test('EP-19 Connects to lists the far equipment', async ({ page }) => {
  await openEdge17(page)
  await expect(connects(page)).toBeVisible()
  await expect(lines(page)).toHaveCount(1)
  await expect(lines(page).first()).toContainText('PANEL-A')
  // R5 (defect 8): the rack left the line for its tooltip, so the count is never clipped.
  await expect(lines(page).first()).not.toContainText('Rack A03')
  await expect(lines(page).first()).toHaveAttribute('title', /Rack A03/)
  await expect(lines(page).first().getByTestId('connects-count')).toHaveText(
    '3',
  )
  await expect(connects(page)).toContainText('1 device · 3 cables')
  await expect(
    connects(page).getByRole('button', { name: 'Show all' }),
  ).toHaveCount(0)
  const box = (await connects(page).boundingBox())!
  expect(box.width).toBeLessThanOrEqual(340)
  const head = (await connects(page)
    .getByTestId('connects-head')
    .boundingBox())!
  const body = await connects(page)
    .getByTestId('connects-body')
    .evaluate((el) => el.scrollHeight)
  expect(Math.abs(box.height - (head.height + body))).toBeLessThanOrEqual(4)
  await page.screenshot({ path: 'test-results/connects/edge-17.png' })
  await openHdf01(page)
  await expect(lines(page)).toHaveCount(3)
  expect(
    await lines(page).evaluateAll((els) =>
      els.map((e) => e.getAttribute('data-far')),
    ),
  ).toEqual(['hdf-02', 'panel-a', 'panel-dr'])
  await expect(connects(page)).toContainText('3 devices · 8 cables')
})

test('EP-20 a line lights its jacks', async ({ page }) => {
  await openHdf01(page)
  await expect(page.locator('[data-picking]')).toHaveCount(0)
  const toHdf2 = lines(page).filter({ hasText: 'HDF-02' })
  await page.screenshot({ path: 'test-results/connects/hdf-01.png' })
  await toHdf2.click()
  await expect(toHdf2).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('[data-picking="true"]')).toHaveCount(1)
  await expect(
    page.locator('[data-testid="face-endpoint"][data-lit="true"]'),
  ).toHaveCount(4)
  expect(
    await page
      .locator('[data-testid="face-endpoint"][data-lit="false"]')
      .count(),
  ).toBeGreaterThan(0)
  await expect(jack(page, 'hdf-01:sp-3C:5:f')).toHaveAttribute(
    'data-lit',
    'true',
  )
  await expect(jack(page, 'hdf-01:sp-3C:5:f')).toHaveCSS('opacity', '1')
  await expect(jack(page, 'hdf-01:sp-4A:1:f')).toHaveAttribute(
    'data-lit',
    'false',
  )
  await expect(jack(page, 'hdf-01:sp-4A:1:f')).not.toHaveCSS('opacity', '1')
  await page.screenshot({ path: 'test-results/connects/hdf-01-line.png' })
  // Selecting a jack still works while a line is chosen.
  await jack(page, 'hdf-01:sp-3C:5:f').click()
  await expect(panel(page)).toBeVisible()
  await expect(jack(page, 'hdf-01:sp-3C:5:f')).toHaveAttribute(
    'data-selected',
    'true',
  )
  await expect(toHdf2).toHaveAttribute('aria-pressed', 'true')
  await page.screenshot({ path: 'test-results/connects/hdf-01-jack.png' })
  // Choosing the line again clears.
  await toHdf2.click()
  await expect(toHdf2).toHaveAttribute('aria-pressed', 'false')
  await expect(page.locator('[data-picking]')).toHaveCount(0)
  // Show all clears too.
  await toHdf2.click()
  await connects(page).getByRole('button', { name: 'Show all' }).click()
  await expect(page.locator('[data-picking]')).toHaveCount(0)
  await expect(
    connects(page).getByRole('button', { name: 'Show all' }),
  ).toHaveCount(0)
  // A line on the other side: nothing lit here, the head says where they are.
  await lines(page).filter({ hasText: 'PANEL-A' }).click()
  await expect(
    page.locator('[data-testid="face-endpoint"][data-lit="true"]'),
  ).toHaveCount(0)
  await expect(connects(page).getByTestId('connects-hint')).toHaveText(
    '3 on the rear',
  )
  // The choice is a view state: it clears when the equipment changes.
  await page.getByRole('button', { name: 'Rear', exact: true }).click()
  await expect(
    page.locator('[data-testid="face-endpoint"][data-lit="true"]'),
  ).toHaveCount(3)
  await page.getByRole('button', { name: 'Front', exact: true }).click()
  await toHdf2.click()
  await expect(page.locator('[data-picking="true"]')).toHaveCount(1)
  await jack(page, 'hdf-01:sp-3C:5:f').click()
  await pathBar(page)
    .getByRole('button', { name: /^Open HDF-02/ })
    .click()
  await expect(root(page)).toHaveAttribute('data-location', /equipment:hdf-02/)
  await expect(page.locator('[data-picking]')).toHaveCount(0)
  // And coming back does not bring the choice back.
  await pathBar(page)
    .getByRole('button', { name: /^Open HDF-01/ })
    .click()
  await expect(root(page)).toHaveAttribute('data-location', /equipment:hdf-01/)
  await expect(page.locator('[data-picking]')).toHaveCount(0)
})

test('EP-21 (D50) it sits in the side column beside the face, above the jack’s card', async ({
  page,
}) => {
  await openHdf01(page)
  let face = (await faceCard(page, 'HDF-01').boundingBox())!
  let card = (await connects(page).boundingBox())!
  expect(card.x).toBeGreaterThanOrEqual(face.x + face.width)
  expect(card.y).toBeLessThan(face.y + face.height)
  // With a jack selected its card is under Connects to, in the same column.
  await jack(page, 'hdf-01:sp-3C:5:f').click()
  const port = (await panel(page).boundingBox())!
  face = (await faceCard(page, 'HDF-01').boundingBox())!
  card = (await connects(page).boundingBox())!
  expect(port.x).toBeGreaterThanOrEqual(face.x + face.width)
  expect(card.y + card.height).toBeLessThanOrEqual(port.y + 1)
  expect(Math.abs(card.x - port.x)).toBeLessThanOrEqual(1)
  await page.screenshot({ path: 'test-results/connects/hdf-01-jack-1536.png' })
  // A switch's too: beside the face now, not under it.
  await openEdge17(page)
  face = (await faceCard(page, 'EDGE-17').boundingBox())!
  card = (await connects(page).boundingBox())!
  expect(card.x).toBeGreaterThanOrEqual(face.x + face.width)
  // Absent on a rack item.
  await openEquipment(page, 'Main Campus', 'Building A', 'Rack A03', 'ups-a03')
  await expect(connects(page)).toHaveCount(0)
  // 1280×720: nothing sideways.
  await page.setViewportSize({ width: 1280, height: 720 })
  await openHdf01(page)
  await expect(connects(page)).toBeVisible()
  face = (await faceCard(page, 'HDF-01').boundingBox())!
  card = (await connects(page).boundingBox())!
  expect(card.x).toBeGreaterThanOrEqual(face.x + face.width)
  const sideways = await page.evaluate(() => {
    const el = document.querySelector('.equipment-page')!
    return {
      page: el.scrollWidth - el.clientWidth,
      doc:
        document.scrollingElement!.scrollWidth -
        document.scrollingElement!.clientWidth,
    }
  })
  expect(sideways.page).toBeLessThanOrEqual(1)
  expect(sideways.doc).toBeLessThanOrEqual(0)
  await page.screenshot({ path: 'test-results/connects/hdf-01-1280.png' })
})

test('EP-22 (D50, A1) a long name never stops the face fitting its card when the dock opens', async ({
  page,
  request,
}) => {
  const name = 'מתג-גישה-קומה-שלישית-חדר-שרתים-מזרחי-מספר-שבע'
  const plan = await newPlan(request, unique('EP-22'))
  const room = await addRoom(request, plan, 'EP22')
  await addSwitch(request, plan, room.rackId, name, 10, 24)
  await page.goto(`/?plan=${plan}`)
  await fitted(page)
  await openRackInPhysical(page, 'EP22 Site', 'EP22 Hall', 'EP22 R1')
  await page.locator('.rack-block', { hasText: 'מתג-גישה' }).dblclick()
  const card = page.locator('.work-face')
  const plate = card.locator('.faceplate')
  await expect(plate).toBeVisible()
  await page
    .getByRole('toolbar', { name: 'Panels' })
    .getByRole('button', { name: 'Details', exact: true })
    .click()
  await expect
    .poll(async () => {
      const c = (await card.boundingBox())!
      const p = (await plate.boundingBox())!
      return p.x + p.width <= c.x + c.width + 1
    })
    .toBe(true)
  // The name still reads, truncated inside the plate's head.
  await expect(plate.locator('.plate-name')).toBeVisible()
})

test('Edit details: Cancel or Escape with a changed field asks first; unchanged closes at once', async ({
  page,
  request,
}) => {
  const label = unique('Disc')
  const id = await newPlan(request, `Discard ${label}`)
  await addSwitch(request, id, 'rack-a03', `SW-${label}`, 6)
  await page.goto(`/?plan=${id}`)
  await fitted(page)
  await openEquipmentPage(page, `SW-${label}`)
  const form = page.getByTestId('details-form')
  const edit = page
    .getByTestId('equipment-bar')
    .getByRole('button', { name: 'Edit details' })
  await edit.click()
  // Unchanged: closes at once.
  await page.keyboard.press('Escape')
  await expect(form).toHaveCount(0)
  await edit.click()
  await form.getByRole('button', { name: 'Cancel' }).click()
  await expect(form).toHaveCount(0)

  await edit.click()
  await form.getByLabel('Serial number').fill('SN-KEEP')
  const ask = page.getByRole('group', { name: 'Discard changes' })
  await form.getByRole('button', { name: 'Cancel' }).click()
  await expect(ask).toContainText('Discard the changes?')
  await ask.getByRole('button', { name: 'Keep editing' }).click()
  await expect(ask).toHaveCount(0)
  await expect(form.getByLabel('Serial number')).toHaveValue('SN-KEEP')
  await page.keyboard.press('Escape')
  await expect(ask).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(ask).toHaveCount(0)
  await expect(form).toBeVisible()
  await page.keyboard.press('Escape')
  await ask.getByRole('button', { name: 'Discard' }).click()
  await expect(form).toHaveCount(0)
  await expect(edit).toBeFocused()
  await edit.click()
  await expect(form.getByLabel('Serial number')).toHaveValue('')
})

// R7: the ports table under the face and its side column.
const portsTable = (page: Page) => page.getByTestId('ports-table')
const portRow = (page: Page, id: string) =>
  portsTable(page).locator(`tr[data-port-row="${id}"]`)
const faceJack = (page: Page, id: string) =>
  page.locator(`[data-testid="face-endpoint"][data-endpoint-id="${id}"]`)

test('EP-30 (R7) the ports table: cabled first; a row chooses its jack and a jack marks its row', async ({
  page,
}) => {
  await openEdge17(page)
  await expect(portsTable(page)).toBeVisible()
  await expect(portsTable(page).getByTestId('ports-head')).toHaveText(
    /^24 · \d+ cabled · \d+ free · a row chooses its jack$/,
  )
  const rows = portsTable(page).getByTestId('ports-row')
  await expect(rows).toHaveCount(24)
  // Cabled first: port 1 leads, its far end and network on the row.
  await expect(rows.first()).toHaveAttribute('data-port-row', 'edge-17:p1')
  await expect(rows.first()).toHaveAttribute('data-state', 'cabled')
  await expect(rows.first()).toContainText('PANEL-A')
  await expect(rows.first()).toContainText('Network A')
  await expect(rows.last()).toHaveAttribute('data-state', 'free')

  // A row chooses its jack: the jack is the ink key, the row is marked.
  await portRow(page, 'edge-17:p2').click()
  await expect(root(page)).toHaveAttribute(
    'data-selected-endpoint',
    'edge-17:p2',
  )
  await expect(faceJack(page, 'edge-17:p2')).toHaveAttribute(
    'data-selected',
    'true',
  )
  await expect(portRow(page, 'edge-17:p2')).toHaveClass(/selected/)
  // A cabled jack: the path card, then the table.
  const path = page.getByRole('region', { name: 'Path' })
  await expect(path.getByTestId('path-plate').first()).toBeVisible()
  const pathBox = (await path.boundingBox())!
  const tableBox = (await portsTable(page).boundingBox())!
  expect(tableBox.y).toBeGreaterThanOrEqual(pathBox.y + pathBox.height - 1)

  // A jack marks its row.
  await faceJack(page, 'edge-17:p4').click()
  await expect(portRow(page, 'edge-17:p4')).toHaveClass(/selected/)
  await expect(portRow(page, 'edge-17:p2')).not.toHaveClass(/selected/)
  await expect(path).toHaveText('Port 4 has no cable, so it has no path.')

  // A free jack far down the table: its row scrolls into view inside the
  // table's box only; the page (and the face) never moves.
  // The page can scroll (the face, the side column and the table are taller
  // than it), so "the page did not move" below means something.
  expect(
    await page
      .locator('.equipment-page')
      .evaluate((el) => el.scrollHeight > el.clientHeight),
  ).toBe(true)
  const pageTop = await page
    .locator('.equipment-page')
    .evaluate((el) => el.scrollTop)
  await faceJack(page, 'edge-17:p24').click()
  await expect(portRow(page, 'edge-17:p24')).toHaveClass(/selected/)
  expect(
    await page.locator('.equipment-page').evaluate((el) => el.scrollTop),
  ).toBe(pageTop)
  const faceBox = (await page.locator('.face-card').boundingBox())!
  expect(faceBox.y).toBeGreaterThanOrEqual(0)
  const scroller = portsTable(page).locator('.ports-box')
  const inner = (await scroller.boundingBox())!
  const rowBox = (await portRow(page, 'edge-17:p24').boundingBox())!
  expect(rowBox.y + rowBox.height).toBeLessThanOrEqual(
    inner.y + inner.height + 1,
  )
  await faceJack(page, 'edge-17:p4').click()

  // One tab stop: ↑ ↓ move along the rows, Enter chooses.
  const chosen = portRow(page, 'edge-17:p4').getByRole('button')
  await expect(chosen).toHaveAttribute('tabindex', '0')
  await chosen.focus()
  await page.keyboard.press('ArrowDown')
  await expect(portRow(page, 'edge-17:p5').getByRole('button')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(root(page)).toHaveAttribute(
    'data-selected-endpoint',
    'edge-17:p5',
  )
})

test('EP-31 (R7) an HDF lists the positions of the side shown; a rack item has no table', async ({
  page,
}) => {
  await openHdf01(page)
  await expect(portsTable(page).getByTestId('ports-row')).not.toHaveCount(0)
  const ids = await portsTable(page)
    .getByTestId('ports-row')
    .evaluateAll((rows) => rows.map((r) => r.getAttribute('data-port-row')))
  expect(ids.every((id) => id?.endsWith(':f'))).toBe(true)
  await page
    .getByRole('group', { name: 'Side' })
    .getByRole('button', { name: 'Rear' })
    .click()
  await expect(
    portsTable(page).getByTestId('ports-row').first(),
  ).toHaveAttribute('data-port-row', /:r$/)
  // The row of a chosen rear position marks it on the face.
  const first = portsTable(page).getByTestId('ports-row').first()
  const id = (await first.getAttribute('data-port-row'))!
  await first.click()
  await expect(faceJack(page, id)).toHaveAttribute('data-selected', 'true')

  await openUps(page)
  await expect(portsTable(page)).toHaveCount(0)
})
