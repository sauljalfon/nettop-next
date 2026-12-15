import { expect, test, type Page, type Route } from './fixtures'
import { tokenColor, tokenValue } from './tokens'
import {
  BUILDING_A,
  chooseMore,
  openEquipmentPage,
  findAggBb,
  fitted,
  leaveTrace,
  nodeCardName,
  oneRoute,
  openPanel,
  railButton,
  openExplore,
  openNodeRacks,
  openRackInPhysical,
  selectEquipment,
  settledViewport,
  viewport,
} from './helpers'
import { addBox, dragAndOpenBox } from './add-box'
import { createModel, modelInput, openModelsFromPlan } from './models-api'
import { addRoom, addSwitch, command, newPlan, unique } from './plan-api'

const header = (page: Page) => page.locator('.studio-header')
const rail = (page: Page) =>
  page.getByRole('navigation', { name: 'Workspace tools' })
const canvas = (page: Page) => page.locator('.workspace-canvas')
const dock = (page: Page, name: string) =>
  page.getByRole('complementary', { name, exact: true })
const open = (page: Page, name: string) => railButton(page, name)

const sidewaysScroll = (page: Page) =>
  page.evaluate(() => {
    const els = [
      document.documentElement,
      document.body,
      ...document.querySelectorAll('.studio, .workspace-canvas'),
    ]
    return els
      .filter((el) => el.scrollWidth > el.clientWidth + 1)
      .map((el) => el.className || el.tagName)
  })

test.use({ viewport: { width: 1536, height: 864 } })

test('FR-01 the header is 44px and the rail 48px', async ({ page }) => {
  await page.goto('/')
  await expect(canvas(page)).toBeVisible()
  expect((await header(page).boundingBox())!.height).toBe(44)
  expect((await rail(page).boundingBox())!.width).toBe(48)
  // Add is there (off) in Installed too; Changes is on the rail in both.
  await expect(rail(page).locator('button')).toHaveCount(5)
  await expect(open(page, 'Add')).toBeDisabled()
  await expect(
    rail(page).getByRole('button', { name: 'Changes', exact: true }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Plan: Expansion' }).click()
  await expect(rail(page).locator('button')).toHaveCount(5)
  await page.getByRole('button', { name: 'Installed', exact: true }).click()
  await expect(rail(page).locator('button')).toHaveCount(5)
  await expect(open(page, 'Open trace tools')).toHaveCount(0)
  // Each icon has its caption under it, Settings at the foot.
  await expect(rail(page)).toHaveText('AddExploreDetailsChangesSettings')
})

test('FR-02 a rail icon opens its dock tab and narrows the page', async ({
  page,
}) => {
  await page.goto('/')
  await expect(canvas(page)).toBeVisible()
  const wide = (await canvas(page).boundingBox())!
  await open(page, 'Details').click()
  const inspector = dock(page, 'Equipment inspector')
  await expect(inspector).toBeVisible()
  const d = (await inspector.boundingBox())!
  const c = (await canvas(page).boundingBox())!
  const r = (await rail(page).boundingBox())!
  expect(d.width).toBe(380)
  // rail | dock | page
  expect(Math.abs(d.x - (r.x + r.width))).toBeLessThanOrEqual(1)
  expect(Math.abs(c.x - (d.x + d.width))).toBeLessThanOrEqual(1)
  expect(c.width).toBeLessThan(wide.width - 370)
  expect(await sidewaysScroll(page)).toEqual([])
  await expect(open(page, 'Details')).toHaveAttribute('aria-expanded', 'true')
})

test('FR-03 one tab at a time', async ({ page }) => {
  await page.goto('/')
  await open(page, 'Explore').click()
  await expect(dock(page, 'Explore infrastructure')).toBeVisible()
  await open(page, 'Details').click()
  await expect(dock(page, 'Equipment inspector')).toBeVisible()
  await expect(page.getByRole('complementary')).toHaveCount(1)
  await expect(open(page, 'Details')).toHaveAttribute('aria-expanded', 'true')
  await expect(open(page, 'Explore')).toHaveAttribute('aria-expanded', 'false')
  await expect(page.getByRole('tab')).toHaveCount(0)
  await open(page, 'Explore').click()
  await expect(dock(page, 'Explore infrastructure')).toBeVisible()
  await expect(page.getByRole('complementary')).toHaveCount(1)
})

test('FR-04 the same icon again, ×, and Esc close it', async ({ page }) => {
  await page.goto('/')
  await open(page, 'Details').click()
  await expect(dock(page, 'Equipment inspector')).toBeVisible()
  await open(page, 'Details').click()
  await expect(page.getByRole('complementary')).toHaveCount(0)
  await open(page, 'Details').click()
  await page.getByRole('button', { name: 'Close Equipment inspector' }).click()
  await expect(page.getByRole('complementary')).toHaveCount(0)
  await open(page, 'Explore').click()
  await expect(dock(page, 'Explore infrastructure')).toBeVisible()
  await page.locator('body').click({ position: { x: 5, y: 5 } })
  await page.keyboard.press('Escape')
  await expect(page.getByRole('complementary')).toHaveCount(0)
  // The page widens again.
  const c = (await canvas(page).boundingBox())!
  // Closed: the page starts at the rail.
  const r = (await rail(page).boundingBox())!
  expect(Math.abs(c.x - (r.x + r.width))).toBeLessThanOrEqual(1)
  expect(c.x + c.width).toBeGreaterThanOrEqual(1535)
})

test('FR-05 Add is only in a plan', async ({ page }) => {
  await page.goto('/')
  const add = open(page, 'Add')
  await expect(add).toBeDisabled()
  await expect(add).toHaveAttribute('aria-disabled', 'true')
  await open(page, 'Explore').click()
  await expect(add).toHaveAttribute('aria-expanded', 'false')
  await page.getByRole('button', { name: 'Plan: Expansion' }).click()
  await expect(add).toBeEnabled()
  await add.click()
  await expect(dock(page, 'Equipment library')).toBeVisible()
  await expect(add).toHaveAttribute('aria-expanded', 'true')
})

test('FR-06 Changes is a rail button with the count; the header has none', async ({
  page,
}) => {
  await page.goto('/')
  await expect(
    header(page).getByRole('button', { name: /Changes/ }),
  ).toHaveCount(0)
  await page.getByRole('button', { name: 'Plan: Expansion' }).click()
  await expect(
    header(page).getByRole('button', { name: /Changes/ }),
  ).toHaveCount(0)
  await page.getByRole('button', { name: 'Close Changes & plans' }).click()
  const changes = rail(page).getByRole('button', { name: /^Changes, \d+$/ })
  await expect(changes).toBeVisible()
  await changes.click()
  await expect(dock(page, 'Changes & plans')).toBeVisible()
  await expect(changes).toHaveAttribute('aria-expanded', 'true')
  await changes.click()
  await expect(page.getByRole('complementary')).toHaveCount(0)
})

test.describe('1280×720', () => {
  test.use({ viewport: { width: 1280, height: 720 } })
  test('FR-07 at 1280×720 nothing scrolls sideways', async ({ page }) => {
    await page.goto('/')
    await expect(canvas(page)).toBeVisible()
    expect(await sidewaysScroll(page)).toEqual([])
    for (const name of ['Details', 'Explore']) {
      await open(page, name).click()
      await expect(page.getByRole('complementary')).toBeVisible()
      expect(await sidewaysScroll(page)).toEqual([])
    }
    await page.getByRole('button', { name: 'Plan: Expansion' }).click()
    await open(page, 'Add').click()
    expect(await sidewaysScroll(page)).toEqual([])
  })
})

test('FR-07b in a plan the header is amber and shows the plan name; in Installed it is paper', async ({
  page,
}) => {
  await page.goto('/')
  const bg = () =>
    header(page).evaluate((el) => getComputedStyle(el).backgroundColor)
  expect(await bg()).toBe(await tokenColor(page, '--surface'))
  await page.getByRole('button', { name: 'Plan: Expansion' }).click()
  await expect(
    header(page).getByRole('button', { name: /Plan:.*Expansion/ }),
  ).toBeVisible()
  expect(await bg()).toBe(await tokenColor(page, '--plan-band'))
  await page.getByRole('button', { name: 'Installed', exact: true }).click()
  expect(await bg()).toBe(await tokenColor(page, '--surface'))
})

test('FR-07c switching Installed ↔ Plan keeps the dock', async ({ page }) => {
  await page.goto('/')
  await expect(canvas(page)).toBeVisible()
  // Entering a plan still opens Changes.
  await page.getByRole('button', { name: 'Plan: Expansion' }).click()
  await expect(dock(page, 'Changes & plans')).toBeVisible()
  // Inspector open → back to Installed → still the Inspector.
  await open(page, 'Details').click()
  await expect(dock(page, 'Equipment inspector')).toBeVisible()
  await page.getByRole('button', { name: 'Installed', exact: true }).click()
  await expect(dock(page, 'Equipment inspector')).toBeVisible()
  // Add open in a plan → Installed → Changes.
  await page.getByRole('button', { name: 'Plan: Expansion' }).click()
  await open(page, 'Add').click()
  await expect(dock(page, 'Equipment library')).toBeVisible()
  await page.getByRole('button', { name: 'Installed', exact: true }).click()
  await expect(dock(page, 'Changes & plans')).toBeVisible()
  await expect(open(page, 'Add')).toHaveAttribute('aria-disabled', 'true')
  await expect(
    rail(page).getByRole('button', { name: 'Changes' }),
  ).toHaveAttribute('aria-expanded', 'true')
})

test('FR-07d the dock has no tab row, and × stays inside its 380px', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Plan: Expansion' }).click()
  await page
    .getByRole('combobox', { name: 'Show network' })
    .selectOption({ label: 'Manage networks…' })
  const dockEl = dock(page, 'Manage networks')
  await expect(dockEl).toBeVisible()
  await expect(page.getByRole('tablist')).toHaveCount(0)
  await expect(page.getByRole('tab')).toHaveCount(0)
  const d = (await dockEl.boundingBox())!
  const x = page.getByRole('button', { name: 'Close Manage networks' })
  const xb = (await x.boundingBox())!
  expect(xb.x + xb.width).toBeLessThanOrEqual(d.x + d.width + 1)
  expect(d.width).toBe(380)
  expect(await sidewaysScroll(page)).toEqual([])
  // Networks has no rail button and none is shown as open.
  await expect(rail(page).locator('[aria-expanded="true"]')).toHaveCount(0)
})

// Task 2: the details tab (Node on the tree, Port on an equipment page) and the Key.
const card = (page: Page) => page.locator(`[data-card-key="${BUILDING_A}"]`)
const surface = (page: Page) => page.locator('.flow-surface')

test('FR-08 a node card opens Node in the dock and the tree narrows', async ({
  page,
}) => {
  await page.goto('/')
  await fitted(page)
  const wide = (await surface(page).boundingBox())!
  await card(page).click()
  const node = dock(page, 'Node details')
  await expect(node).toBeVisible()
  await expect(open(page, 'Details')).toHaveAttribute('aria-expanded', 'true')
  await expect(node.getByTestId('hierarchy-drawer')).toBeVisible()
  const d = (await node.boundingBox())!
  await expect
    .poll(async () => {
      const s = (await surface(page).boundingBox())!
      return Math.abs(s.x - (d.x + d.width))
    })
    .toBeLessThanOrEqual(1)
  expect((await surface(page).boundingBox())!.width).toBeLessThan(
    wide.width - 370,
  )
  // Nothing floats over the tree any more.
  await expect(page.locator('.hierarchy-drawer')).toHaveCount(0)
  // The selected card is visible in the narrowed canvas after the pan.
  await expect
    .poll(async () => {
      const c = (await card(page).boundingBox())!
      const s = (await surface(page).boundingBox())!
      return (
        c.x >= s.x - 1 &&
        c.y >= s.y - 1 &&
        c.x + c.width <= s.x + s.width + 1 &&
        c.y + c.height <= s.y + s.height + 1
      )
    })
    .toBe(true)
})

test('FR-09 × and Esc clear the selection', async ({ page }) => {
  await page.goto('/')
  await fitted(page)
  await card(page).click()
  await expect(dock(page, 'Node details')).toBeVisible()
  await page.getByRole('button', { name: 'Close Node details' }).click()
  await expect(page.getByRole('complementary')).toHaveCount(0)
  await expect(page.locator('[data-selected="true"]')).toHaveCount(0)
  await card(page).click()
  await expect(dock(page, 'Node details')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('complementary')).toHaveCount(0)
  await expect(page.locator('[data-selected="true"]')).toHaveCount(0)
  await expect(page.getByTestId('hierarchy-drawer')).toHaveCount(0)
})

test('FR-10 (D50) a jack opens its card beside the face, not a Port tab in the dock', async ({
  page,
  request,
}) => {
  const id = await newPlan(request, 'FR-10 jack')
  await page.goto(`/?plan=${id}`)
  await fitted(page)
  await openRackInPhysical(page, 'Main Campus', 'North Sub-main', 'Rack SM01')
  await page.locator('.rack-block[data-equipment-id="hdf-01"]').dblclick()
  await expect(page.locator('.physical-explorer')).toHaveAttribute(
    'data-physical-level',
    'equipment',
  )
  const faceCard = page.locator('.face-card')
  const before = (await faceCard.boundingBox())!
  const free = page.locator(
    '[data-testid="face-endpoint"][data-endpoint-id="hdf-01:sp-1D:1:f"]',
  )
  await free.click()
  // The dock stays closed: no Port tab, no dock.
  await expect(page.getByRole('complementary')).toHaveCount(0)
  await expect(page.getByRole('tab', { name: 'Port' })).toHaveCount(0)
  const panel = page.getByTestId('work-side').getByTestId('endpoint-detail')
  await expect(panel.getByRole('button', { name: 'Connect…' })).toBeVisible()
  await expect(
    panel.getByRole('button', { name: 'Connect a range…' }),
  ).toBeVisible()
  // The face does not move sideways: nothing opened beside the page.
  const after = (await faceCard.boundingBox())!
  expect(Math.abs(after.x - before.x)).toBeLessThanOrEqual(1)
  await page.getByRole('button', { name: 'Close Port details' }).click()
  await expect(page.getByRole('complementary')).toHaveCount(0)
  await expect(page.locator('[data-selected="true"]')).toHaveCount(0)
})

test('FR-11 selecting nothing closes the details tab, not the dock’s other tab', async ({
  page,
}) => {
  await page.goto('/')
  await fitted(page)
  await open(page, 'Explore').click()
  await expect(dock(page, 'Explore infrastructure')).toBeVisible()
  await card(page).click()
  await expect(dock(page, 'Node details')).toBeVisible()
  await page.getByRole('button', { name: 'Close Node details' }).click()
  await expect(dock(page, 'Explore infrastructure')).toBeVisible()
  await expect(open(page, 'Explore')).toHaveAttribute('aria-expanded', 'true')
})

test('FR-11b (D50) a jack opened from the Changes list keeps Changes and adds no Port tab', async ({
  page,
}) => {
  await page.goto('/')
  await fitted(page)
  await page.getByRole('button', { name: 'Plan: Expansion' }).click()
  await expect(dock(page, 'Changes & plans')).toBeVisible()
  await page
    .getByTestId('change-line')
    .filter({ hasText: /Port/ })
    .getByRole('button')
    .first()
    .click()
  await expect(page.locator('.physical-explorer')).toBeVisible()
  // No Port tab (D50); the dock stays on Changes with its list, and the card is on the page.
  await expect(page.getByRole('tab', { name: 'Port' })).toHaveCount(0)
  await expect(dock(page, 'Changes & plans')).toBeVisible()
  await expect(page.getByTestId('change-line').first()).toBeVisible()
  await expect(
    page.getByTestId('work-side').getByTestId('endpoint-detail'),
  ).toBeVisible()
})

test('FR-12 Key shows and hides the legend', async ({ page }) => {
  await page.goto('/')
  await fitted(page)
  const legend = page.locator('.hierarchy-legend')
  await expect(legend).toHaveCount(0)
  await page.getByRole('button', { name: 'Key', exact: true }).click()
  await expect(legend).toBeVisible()
  await expect(legend).toContainText('peers')
  await page.getByRole('button', { name: 'Hide key', exact: true }).click()
  await expect(legend).toHaveCount(0)
})

test('D52-01 at 1536×864 with the dock open nothing scrolls sideways and the path card is in the window', async ({
  page,
}) => {
  await page.goto('/')
  await fitted(page)
  await open(page, 'Details').click()
  await expect(dock(page, 'Equipment inspector')).toBeVisible()
  expect(await sidewaysScroll(page)).toEqual([])
  await openRackInPhysical(page, 'Main Campus', 'North Sub-main', 'Rack SM01')
  expect(await sidewaysScroll(page)).toEqual([])
  await page.locator('.rack-block[data-equipment-id="hdf-01"]').click()
  expect(await sidewaysScroll(page)).toEqual([])
  await page.locator('.rack-block[data-equipment-id="hdf-01"]').dblclick()
  await expect(page.locator('.physical-explorer')).toHaveAttribute(
    'data-physical-level',
    'equipment',
  )
  expect(await sidewaysScroll(page)).toEqual([])
  // R7: with no jack the page has no path card (the ports table is under the face); a cabled jack draws it.
  await expect(page.getByTestId('path-bar')).toHaveCount(0)
  await page
    .locator('[data-testid="face-endpoint"][data-state="cabled"]')
    .first()
    .click()
  const card = page.getByTestId('path-bar')
  await expect(card).toBeVisible()
  const b = (await card.boundingBox())!
  expect(b.x).toBeGreaterThanOrEqual(0)
  expect(b.x + b.width).toBeLessThanOrEqual(1536)
  expect(b.y).toBeGreaterThanOrEqual(0)
  expect(b.y + b.height).toBeLessThanOrEqual(864)
})

test('D52-02 the add box and a row menu beside the open dock lie inside the page', async ({
  page,
  request,
}) => {
  const inside = async (loc: ReturnType<Page['locator']>) => {
    const b = (await loc.boundingBox())!
    const c = (await canvas(page).boundingBox())!
    expect(b.x).toBeGreaterThanOrEqual(c.x - 1)
    expect(b.x + b.width).toBeLessThanOrEqual(c.x + c.width + 1)
    expect(b.y + b.height).toBeLessThanOrEqual(c.y + c.height + 1)
  }
  const model = await createModel(request, modelInput(unique('D52 model')))
  const plan = await newPlan(request, unique('D52 box'))
  await page.goto(`/?plan=${plan}`)
  await openRackInPhysical(page, 'Main Campus', 'Building A', 'Rack A03')
  await dragAndOpenBox(page, model.name, 'rack-a03', 6)
  await expect(dock(page, 'Equipment library')).toBeVisible()
  await inside(addBox(page))
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Inventory', exact: true }).click()
  await page
    .getByRole('button', { name: /^More actions for/ })
    .first()
    .click()
  await inside(page.getByRole('menu').first())
})

test('D52-02b a box open beside a closed dock stays inside the page when the dock opens later', async ({
  page,
  request,
}) => {
  const model = await createModel(request, modelInput(unique('D52 later')))
  const plan = await newPlan(request, unique('D52 later'))
  await page.goto(`/?plan=${plan}`)
  await openRackInPhysical(page, 'Main Campus', 'Building A', 'Rack A03')
  await dragAndOpenBox(page, model.name, 'rack-a03', 6)
  // Close the dock (the box stays), then open another tab: the page narrows under the box.
  await open(page, 'Add').click()
  await expect(page.getByRole('complementary')).toHaveCount(0)
  await expect(addBox(page)).toBeVisible()
  await open(page, 'Explore').click()
  await expect(dock(page, 'Explore infrastructure')).toBeVisible()
  await expect(addBox(page)).toBeVisible()
  const b = (await addBox(page).boundingBox())!
  const c = (await canvas(page).boundingBox())!
  expect(b.x).toBeGreaterThanOrEqual(c.x - 1)
})

test('D52-03 Changes on the rail has no count in Installed and opens the drafts list; in a plan it counts', async ({
  page,
}) => {
  await page.goto('/')
  await expect(canvas(page)).toBeVisible()
  const changes = rail(page).getByRole('button', {
    name: 'Changes',
    exact: true,
  })
  await expect(changes).toBeVisible()
  await expect(changes.locator('.rail-badge')).toHaveCount(0)
  await changes.click()
  await expect(dock(page, 'Changes & plans')).toBeVisible()
  await expect(page.getByTestId('draft-row').first()).toBeVisible()
  await page.getByRole('button', { name: 'Plan: Expansion' }).click()
  await page.getByRole('button', { name: 'Close Changes & plans' }).click()
  await expect(
    rail(page).getByRole('button', { name: /^Changes, \d+$/ }),
  ).toBeVisible()
})

test('D52-04 every page has one heading: crumb above, title, actions on the right, the same size and left', async ({
  page,
  request,
}) => {
  const seen: { name: string; size: string; left: number }[] = []
  const check = async (
    name: string,
    title: string | RegExp,
    crumb: string | RegExp,
    actions?: string,
  ) => {
    const heads = page.locator('header.page-head')
    await expect(heads, `${name}: one head`).toHaveCount(1)
    const h1 = page.locator('h1.page-title')
    await expect(h1, `${name}: one h1`).toHaveCount(1)
    await expect(page.locator('h1')).toHaveCount(1)
    await expect(h1).toContainText(title)
    const here = heads.locator('nav.crumbs [aria-current="page"]')
    await expect(here).toHaveCount(1)
    await expect(here).toContainText(crumb)
    const t = (await h1.boundingBox())!
    const c = (await here.boundingBox())!
    expect(
      c.y + c.height,
      `${name}: crumb above the title`,
    ).toBeLessThanOrEqual(t.y + 2)
    if (actions) {
      const a = heads.locator('.page-actions')
      await expect(a.getByRole('button', { name: actions })).toBeVisible()
      const ab = (await a.boundingBox())!
      expect(
        ab.x,
        `${name}: actions right of the title`,
      ).toBeGreaterThanOrEqual(t.x + t.width - 1)
      const h = (await heads.boundingBox())!
      expect(ab.x + ab.width).toBeGreaterThan(h.x + h.width * 0.5)
    }
    seen.push({
      name,
      size: await h1.evaluate((e) => getComputedStyle(e).fontSize),
      left: Math.round(t.x),
    })
  }
  const physical = page.getByRole('button', { name: 'Physical', exact: true })

  await page.goto('/')
  await expect(canvas(page)).toBeVisible()
  await physical.click()
  await check('sites', 'Sites', 'Sites')
  await page
    .getByRole('button', { name: 'Open Main Campus', exact: true })
    .click()
  await check('site', 'Main Campus', 'Main Campus')
  await openNodeRacks(page, 'North Sub-main')
  await check('node', 'North Sub-main', 'North Sub-main')
  await page
    .getByRole('button', { name: 'Open Rack SM01', exact: true })
    .click({ position: { x: 2, y: 2 } })
  await check('rack', 'Rack SM01', 'Rack SM01', 'Print sheet')
  await page.locator('.rack-block[data-equipment-id="hdf-01"]').dblclick()
  await check('equipment', 'HDF-01', 'HDF-01', 'Open in inventory')
  await page.getByRole('button', { name: 'Inventory', exact: true }).click()
  await check('inventory', 'Inventory', 'Inventory')
  await page.getByRole('button', { name: 'Conceptual', exact: true }).click()
  await findAggBb(page)
  await check('trace', /All routes from/, 'Trace', 'PNG')
  await leaveTrace(page)

  const plan = await newPlan(request, unique('D52 head'))
  await openModelsFromPlan(page, plan)
  await check('models', 'Device models', 'Device models')

  expect(new Set(seen.map((s) => s.size)), JSON.stringify(seen)).toHaveProperty(
    'size',
    1,
  )
  expect(new Set(seen.map((s) => s.left)), JSON.stringify(seen)).toHaveProperty(
    'size',
    1,
  )
})

const unitBlock = (page: Page, id: string) =>
  page.locator(`.rack-block[data-equipment-id="${id}"]`)
const explorer = (page: Page) => page.locator('.physical-explorer')
const chosenUnit = (page: Page) => page.getByTestId('rack-chosen')

async function toBuildingANode(page: Page) {
  await page.goto('/')
  await fitted(page)
  await page.getByRole('button', { name: 'Physical', exact: true }).click()
  await page
    .getByRole('button', { name: 'Open Main Campus', exact: true })
    .click()
  await openNodeRacks(page, 'Building A')
  await expect(explorer(page)).toHaveAttribute('data-physical-level', 'node')
}

test('D52-05 a cable line opens its card, Go to cable opens Inventory, Esc closes, on the Trace page too', async ({
  page,
}) => {
  await page.goto('/')
  await fitted(page)
  await openRackInPhysical(page, 'Main Campus', 'Building A', 'Rack A03')
  await unitBlock(page, 'edge-17').click()
  await chosenUnit(page).locator('[data-endpoint-id="edge-17:p1"]').click()
  const card = page.getByTestId('path-bar')
  await expect(card.getByTestId('path-cable')).toHaveCount(4)
  const line = card.getByRole('button', { name: 'Cable cable-a02' })
  await line.click()
  const cable = page.getByTestId('cable-card')
  await expect(cable).toBeVisible()
  await expect(cable).toContainText('cable-a02')
  await expect(cable).toContainText('Network A')
  await expect(cable.getByTestId('cable-end-a')).toContainText('PANEL-A')
  await expect(cable.getByTestId('cable-end-b')).toContainText('HDF-01')
  // The card sits beside its line, inside the window.
  const at = (await cable.boundingBox())!
  const from = (await line.boundingBox())!
  expect(at.x).toBeGreaterThanOrEqual(0)
  expect(at.x + at.width).toBeLessThanOrEqual(1536)
  expect(at.y + at.height).toBeLessThanOrEqual(864)
  expect(
    Math.abs(at.x + at.width / 2 - (from.x + from.width / 2)),
  ).toBeLessThan(at.width)
  // Esc closes it and the focus returns to the cable line.
  await page.keyboard.press('Escape')
  await expect(cable).toHaveCount(0)
  await expect(line).toBeFocused()
  // Go to cable: Inventory's Cables, that one cable.
  await line.click()
  await page.getByRole('button', { name: 'Go to cable' }).click()
  const inventory = page.locator('[data-inventory-list]')
  await expect(inventory).toHaveAttribute('data-inventory-list', 'cables')
  await expect(inventory).toHaveAttribute('data-inventory-total', '1')
  await expect(inventory).toHaveAttribute(
    'data-inventory-filters',
    JSON.stringify({ id: ['cable-a02'] }),
  )

  // The Trace drawing shares the line: a click opens the same card.
  await findAggBb(page)
  const trace = page.getByTestId('trace-page')
  await expect(trace.getByTestId('path-cable').first()).toBeVisible()
  const first = trace.getByRole('button', { name: /^Cable cable-/ }).first()
  await first.click()
  await expect(page.getByTestId('cable-card')).toContainText('Network A')
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('cable-card')).toHaveCount(0)
  await expect(first).toBeFocused()
})

test('D52-06 a click on a device block in a node preview opens its rack with that unit chosen; in a plan the block still drags to another rack', async ({
  page,
  request,
}) => {
  await toBuildingANode(page)
  // With the Inspector open, the clicked device is what it shows.
  await open(page, 'Details').click()
  await page
    .locator(
      '[data-testid="rack-preview"][data-rack-id="rack-a03"] [data-equipment-id="edge-17"]',
    )
    .click()
  await expect(page.locator('.dock-head h2')).toHaveText('EDGE-17')
  await expect(explorer(page)).toHaveAttribute('data-physical-level', 'rack')
  await expect(chosenUnit(page)).toHaveAttribute('data-equipment-id', 'edge-17')
  await expect(
    page.getByRole('navigation', { name: 'Breadcrumbs' }).getByText('Rack A03'),
  ).toBeVisible()

  // Elsewhere on the mini rack: the rack, with no unit chosen.
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await page
    .getByRole('button', { name: 'Open Rack A03', exact: true })
    .click({ position: { x: 2, y: 2 } })
  await expect(explorer(page)).toHaveAttribute('data-physical-level', 'rack')
  await expect(chosenUnit(page)).toHaveCount(0)

  // In a plan a block still drags to another rack of the node.
  const id = await newPlan(request, unique('D52 drag'))
  await page.goto(`/?plan=${id}`)
  await fitted(page)
  await page.getByRole('button', { name: 'Physical', exact: true }).click()
  await page
    .getByRole('button', { name: 'Open Main Campus', exact: true })
    .click()
  await openNodeRacks(page, 'Main Distribution')
  const preview = (rack: string) =>
    page.locator(`[data-testid="rack-preview"][data-rack-id="${rack}"]`)
  await preview('rack-core-02')
    .locator('[data-equipment-id="agg-15"]')
    .dragTo(preview('rack-core-03'))
  await expect(
    preview('rack-core-03').locator('[data-equipment-id="agg-15"]'),
  ).toHaveCount(1)
  await expect(explorer(page)).toHaveAttribute('data-physical-level', 'node')
})

test('D52-09 a rack opens as the rack only; a click shows a unit, Esc or empty space hides it, Back keeps it, and a plan keeps its drop targets and the box', async ({
  page,
  request,
}) => {
  await toBuildingANode(page)
  await page
    .getByRole('button', { name: 'Open Rack A03', exact: true })
    .click({ position: { x: 2, y: 2 } })
  await expect(explorer(page)).toHaveAttribute('data-physical-level', 'rack')
  // Rack only (R6): wider than the slim rack, on the left at the page's padding, no unit and no path card.
  await expect(chosenUnit(page)).toHaveCount(0)
  await expect(page.getByTestId('path-bar')).toHaveCount(0)
  const screen = page.locator('.rack-screen')
  const cab = page.locator('.rack-cabinet')
  const only = (await cab.boundingBox())!
  expect(Math.round(only.width)).toBe(400)
  const area = (await screen.boundingBox())!
  const padding = await screen.evaluate((el) =>
    parseFloat(getComputedStyle(el).paddingLeft),
  )
  expect(Math.abs(only.x - (area.x + padding))).toBeLessThanOrEqual(1)
  // Units are 32–40px (D61 Q1) and nothing scrolls.
  const px = Number(await cab.getAttribute('data-unit-px'))
  expect(px).toBeGreaterThanOrEqual(32)
  expect(px).toBeLessThanOrEqual(40)
  expect(await screen.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(
    false,
  )

  // A click on a unit shows it beside the rack, with its path card.
  await unitBlock(page, 'edge-17').click()
  await expect(chosenUnit(page)).toHaveAttribute('data-equipment-id', 'edge-17')
  await expect(page.getByTestId('path-bar')).toBeVisible()
  const slim = (await cab.boundingBox())!
  expect(Math.round(slim.width)).toBe(300)
  // Choosing a unit never moves the rack's left edge.
  expect(Math.abs(slim.x - only.x)).toBeLessThanOrEqual(1)
  // Esc hides it again.
  await page.keyboard.press('Escape')
  await expect(chosenUnit(page)).toHaveCount(0)
  await expect(page.getByTestId('path-bar')).toHaveCount(0)
  // So does a click on the rack's empty space.
  await unitBlock(page, 'edge-17').click()
  await expect(chosenUnit(page)).toHaveCount(1)
  await page.locator('[data-testid^="rack-run-rack-a03"]').first().click()
  await expect(chosenUnit(page)).toHaveCount(0)
  // The page's margin beside the rack counts as empty space too.
  await unitBlock(page, 'edge-17').click()
  await expect(chosenUnit(page)).toHaveCount(1)
  const area2 = (await screen.boundingBox())!
  await page.mouse.click(area2.x + 6, area2.y + area2.height - 6)
  await expect(chosenUnit(page)).toHaveCount(0)
  // Back from the page shows the same unit chosen.
  await unitBlock(page, 'edge-17').click()
  await chosenUnit(page).getByRole('button', { name: 'Open page' }).click()
  await expect(explorer(page)).toHaveAttribute(
    'data-physical-level',
    'equipment',
  )
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(explorer(page)).toHaveAttribute('data-physical-level', 'rack')
  await expect(chosenUnit(page)).toHaveAttribute('data-equipment-id', 'edge-17')
  // A double-click opens the page too.
  await unitBlock(page, 'panel-a').dblclick()
  await expect(explorer(page)).toHaveAttribute(
    'data-selected-equipment',
    'panel-a',
  )
  // Opening the rack again from a breadcrumb shows it alone.
  await page
    .getByRole('navigation', { name: 'Breadcrumbs' })
    .getByRole('button', { name: 'Rack A03' })
    .click()
  await expect(explorer(page)).toHaveAttribute('data-physical-level', 'rack')
  await expect(chosenUnit(page)).toHaveCount(0)

  // In a plan every free unit is a drop target and the box opens beside the unit.
  const model = await createModel(request, modelInput(unique('D52 rack')))
  const plan = await newPlan(request, unique('D52 rack plan'))
  await page.goto(`/?plan=${plan}`)
  await openRackInPhysical(page, 'Main Campus', 'Building A', 'Rack A03')
  await expect(chosenUnit(page)).toHaveCount(0)
  for (const unit of [3, 4, 5, 6, 7, 9, 10])
    await expect(
      page.getByTestId(`rack-slot-rack-a03-${unit}`),
    ).toHaveAttribute('data-drop-target', 'true')
  await dragAndOpenBox(page, model.name, 'rack-a03', 6)
  await expect(addBox(page)).toBeVisible()
  await expect(chosenUnit(page)).toHaveCount(0)
})

test('D52-07 the site screen: a click on a node card opens its racks, a 3px drag too, a 10px drag moves it and saves once; no Open racks button', async ({
  page,
}) => {
  const puts: string[] = []
  page.on('request', (r) => {
    if (r.method() === 'PUT' && r.url().includes('/layout/nodes/'))
      puts.push(r.url())
  })
  const toSite = async () => {
    await page.goto('/')
    await fitted(page)
    await page.getByRole('button', { name: 'Physical', exact: true }).click()
    await page
      .getByRole('button', { name: 'Open Main Campus', exact: true })
      .click()
    await expect(explorer(page)).toHaveAttribute('data-site-fitted', 'true')
    await expect(nodeCardName(page, 'North Sub-main')).toBeVisible()
  }
  await toSite()
  await expect(
    page.getByRole('button', { name: /^Open racks of / }),
  ).toHaveCount(0)
  await expect(page.getByText('Open racks →')).toHaveCount(0)

  // A plain click.
  await nodeCardName(page, 'North Sub-main').click()
  await expect(explorer(page)).toHaveAttribute('data-physical-level', 'node')
  expect(puts).toHaveLength(0)

  // A 3px drag counts as a click: it opens the racks and saves nothing.
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(explorer(page)).toHaveAttribute('data-physical-level', 'site')
  const name = nodeCardName(page, 'North Sub-main')
  const box = (await name.boundingBox())!
  await page.mouse.move(box.x + 8, box.y + 4)
  await page.mouse.down()
  await page.mouse.move(box.x + 11, box.y + 4, { steps: 3 })
  await page.mouse.up()
  await expect(explorer(page)).toHaveAttribute('data-physical-level', 'node')
  expect(puts).toHaveLength(0)

  // A 10px drag moves the card, saves once at the drop and does not open it.
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(explorer(page)).toHaveAttribute('data-physical-level', 'site')
  const card = page.getByTestId('rf__node-node-north-sub-main')
  const before = (await card.boundingBox())!
  const grab = (await nodeCardName(page, 'North Sub-main').boundingBox())!
  const stored = page.waitForResponse(
    (r) => r.request().method() === 'PUT' && r.url().includes('/layout/nodes/'),
  )
  await page.mouse.move(grab.x + 8, grab.y + 4)
  await page.mouse.down()
  await page.mouse.move(grab.x + 58, grab.y + 4, { steps: 10 })
  await page.mouse.up()
  expect((await stored).ok()).toBe(true)
  expect(puts).toHaveLength(1)
  const after = (await card.boundingBox())!
  expect(after.x).toBeGreaterThan(before.x + 20)
  await expect(explorer(page)).toHaveAttribute('data-physical-level', 'site')
})

test('D52-08 a draft can be deleted from the Changes panel and from the chooser; a recorded plan has no Delete draft', async ({
  page,
  request,
}) => {
  // From the Changes panel, inside the draft: two changes, then gone, back in Installed.
  const mine = unique('Scrap draft')
  const id = await newPlan(request, mine)
  for (const n of [1, 2])
    await command(request, id, {
      type: 'add_site',
      site: { name: unique(`Scrap site ${n}`) },
    })
  await page.goto(`/?plan=${id}`)
  await page.getByRole('button', { name: /^Plan: / }).click()
  await page.getByRole('combobox', { name: 'Draft' }).selectOption(id)
  await page.getByRole('button', { name: 'Delete draft…' }).click()
  const confirm = page.getByRole('group', { name: 'Delete draft' })
  await expect(confirm).toContainText(`Delete the draft ${mine}?`)
  await expect(confirm).toContainText(
    'Its 2 changes are lost. Installed does not change.',
  )
  // Esc closes the confirm and nothing is deleted.
  await page.keyboard.press('Escape')
  await expect(confirm).toHaveCount(0)
  expect((await request.get(`/api/plans/${id}`)).status()).toBe(200)
  await page.getByRole('button', { name: 'Delete draft…' }).click()
  await confirm
    .getByRole('button', { name: 'Delete draft', exact: true })
    .click()
  await expect(
    page.getByRole('button', { name: 'Installed', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator(`[data-plan-id="${id}"]`)).toHaveCount(0)
  expect((await request.get(`/api/plans/${id}`)).status()).toBe(404)

  // From the chooser in Installed: beside a draft, never beside a recorded plan.
  const other = unique('Chooser draft')
  const otherId = await newPlan(request, other)
  await command(request, otherId, {
    type: 'add_site',
    site: { name: unique('Site') },
  })
  await page.goto('/')
  await page
    .getByRole('toolbar', { name: 'Panels' })
    .getByRole('button', { name: 'Explore', exact: true })
    .click()
  await open(page, 'Changes').click()
  const row = page.locator(
    `[data-testid="draft-row"][data-plan-id="${otherId}"]`,
  )
  await expect(
    page.locator('[data-testid="recorded-row"]').getByRole('button', {
      name: /Delete draft/,
    }),
  ).toHaveCount(0)
  // 4c (R9): a draft row's Delete draft… is in its ⋯ menu.
  await row.getByRole('button', { name: 'More actions' }).click()
  await row.getByRole('menuitem', { name: 'Delete draft…' }).click()
  const ask = row.getByRole('group', { name: 'Delete draft' })
  await expect(ask).toContainText('Its 1 change is lost.')
  await ask.getByRole('button', { name: 'Delete draft', exact: true }).click()
  await expect(row).toHaveCount(0)
  expect((await request.get(`/api/plans/${otherId}`)).status()).toBe(404)
})

test('D52-10 a click inside a card drawn out of the rack screen (cable card, connect popover) keeps the chosen unit', async ({
  page,
  request,
}) => {
  await page.goto('/')
  await fitted(page)
  await openRackInPhysical(page, 'Main Campus', 'Building A', 'Rack A03')
  await unitBlock(page, 'edge-17').click()
  await chosenUnit(page).locator('[data-endpoint-id="edge-17:p1"]').click()
  await page
    .getByTestId('path-bar')
    .getByRole('button', { name: 'Cable cable-a02' })
    .click()
  const cable = page.getByTestId('cable-card')
  await expect(cable).toBeVisible()
  await cable.click({ position: { x: 4, y: 4 } })
  await cable.getByTestId('cable-end-a').click()
  await expect(cable).toBeVisible()
  await expect(chosenUnit(page)).toHaveAttribute('data-equipment-id', 'edge-17')

  // The connect popover of a free jack in a plan.
  const id = await newPlan(request, unique('D52 popover'))
  const added = await addSwitch(request, id, 'rack-a03', 'EDGE-19', 3, 24)
  await page.goto(`/?plan=${id}`)
  await openRackInPhysical(page, 'Main Campus', 'Building A', 'Rack A03')
  await unitBlock(page, added).click()
  await chosenUnit(page).locator(`[data-endpoint-id="${added}:p1"]`).click()
  const popover = page.getByTestId('connect-popover')
  await expect(popover).toBeVisible()
  await popover.click({ position: { x: 4, y: 4 } })
  await expect(popover).toBeVisible()
  await expect(chosenUnit(page)).toHaveAttribute('data-equipment-id', added)
})

test('D52-11 Esc does one thing: an open dock closes first, typing keeps the unit, then the unit hides', async ({
  page,
}) => {
  await page.goto('/')
  await fitted(page)
  await openRackInPhysical(page, 'Main Campus', 'Building A', 'Rack A03')
  await unitBlock(page, 'edge-17').click()
  await expect(chosenUnit(page)).toHaveCount(1)
  await open(page, 'Explore').click()
  await expect(dock(page, 'Explore infrastructure')).toBeVisible()
  // Typing in the search: Esc is the input's, the unit stays.
  const search = page.getByRole('textbox', { name: 'Find equipment' })
  await search.fill('edge')
  await page.keyboard.press('Escape')
  await expect(chosenUnit(page)).toHaveCount(1)
  // Outside the input: the first Esc closes the dock, the second hides the unit.
  await page.locator('.rack-screen').focus()
  await page.evaluate(() => (document.activeElement as HTMLElement)?.blur())
  await page.keyboard.press('Escape')
  await expect(page.getByRole('complementary')).toHaveCount(0)
  await expect(chosenUnit(page)).toHaveCount(1)
  await page.keyboard.press('Escape')
  await expect(chosenUnit(page)).toHaveCount(0)
})

test('D52-12 Delete draft… on a draft someone else already deleted removes it from the list', async ({
  page,
  request,
}) => {
  const id = await newPlan(request, unique('Gone already'))
  await page.goto('/')
  await open(page, 'Changes').click()
  const row = page.locator(`[data-testid="draft-row"][data-plan-id="${id}"]`)
  await expect(row).toBeVisible()
  expect((await request.delete(`/api/plans/${id}`)).status()).toBe(204)
  await row.getByRole('button', { name: 'More actions' }).click()
  await row.getByRole('menuitem', { name: 'Delete draft…' }).click()
  await row
    .getByRole('group', { name: 'Delete draft' })
    .getByRole('button', { name: 'Delete draft', exact: true })
    .click()
  await expect(row).toHaveCount(0)
  await expect(page.getByRole('status')).toHaveText('Draft deleted.')
})

test('D52-13 a node card on the site screen takes the keyboard: Tab to it, Enter opens its racks', async ({
  page,
}) => {
  await page.goto('/')
  await fitted(page)
  await page.getByRole('button', { name: 'Physical', exact: true }).click()
  await page
    .getByRole('button', { name: 'Open Main Campus', exact: true })
    .click()
  await expect(explorer(page)).toHaveAttribute('data-site-fitted', 'true')
  const card = page.getByRole('group', { name: 'Open racks of North Sub-main' })
  await card.focus()
  await expect(card).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(explorer(page)).toHaveAttribute('data-physical-level', 'node')
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(explorer(page)).toHaveAttribute('data-physical-level', 'site')
  await page
    .getByRole('group', { name: 'Open racks of North Sub-main' })
    .focus()
  await page.keyboard.press(' ')
  await expect(explorer(page)).toHaveAttribute('data-physical-level', 'node')
})

test('D52-15 the page title is 24px on every page (D66 identity); a fitted jack number is 11 to 16px', async ({
  page,
  request,
}) => {
  const title = async (name: string) =>
    expect(
      await page
        .locator('h1.page-title')
        .evaluate((e) => getComputedStyle(e).fontSize),
      `${name}: title size`,
    ).toBe('24px')
  await page.setViewportSize({ width: 1920, height: 1080 })
  await page.goto('/')
  await expect(canvas(page)).toBeVisible()
  await page.getByRole('button', { name: 'Physical', exact: true }).click()
  await title('sites')
  await page
    .getByRole('button', { name: 'Open Main Campus', exact: true })
    .click()
  await openNodeRacks(page, 'North Sub-main')
  await page
    .getByRole('button', { name: 'Open Rack SM01', exact: true })
    .click({ position: { x: 2, y: 2 } })
  await title('rack')
  await page.locator('.rack-block[data-equipment-id="hdf-01"]').dblclick()
  await title('equipment')
  const sizes = await page
    .locator(
      '.faceplate[data-fit] .face-cell.jack, .faceplate[data-fit] .face-cell.jack .jack-line, .faceplate[data-fit] .face-cell.jack .jack-number',
    )
    .evaluateAll((els) =>
      els.map((e) => parseFloat(getComputedStyle(e).fontSize)),
    )
  expect(sizes.length).toBeGreaterThan(0)
  for (const s of sizes) {
    expect(s).toBeLessThanOrEqual(16)
    expect(s).toBeGreaterThanOrEqual(11)
  }
  await page.getByRole('button', { name: 'Inventory', exact: true }).click()
  await title('inventory')
  await page.getByRole('button', { name: 'Conceptual', exact: true }).click()
  await findAggBb(page)
  await title('trace')
  await leaveTrace(page)
  const plan = await newPlan(request, unique('D52 type'))
  await openModelsFromPlan(page, plan)
  await title('models')
})

// ---- D52-16 / D52-17: the dark theme (A2 task 3) ----

const theme = (page: Page) =>
  page.evaluate(() => document.documentElement.getAttribute('data-theme'))

/** The contrast of a named element's text against its effective background (the first opaque one up the tree). */
async function textContrast(page: Page, selector: string): Promise<number> {
  const loc = page.locator(selector).first()
  await expect(loc, selector).toBeVisible()
  return loc.evaluate((el) => {
    type RGBA = [number, number, number, number]
    const parse = (c: string): RGBA => {
      const m = /^rgba?\(([^)]+)\)$/.exec(c)
      if (m) {
        const p = m[1]
          .split(/[,/ ]+/)
          .filter(Boolean)
          .map(Number)
        return [p[0], p[1], p[2], p[3] ?? 1]
      }
      const s = /^color\(srgb ([^)]+)\)$/.exec(c)
      if (s) {
        const p = s[1].split(/[ /]+/).filter(Boolean).map(Number)
        return [p[0] * 255, p[1] * 255, p[2] * 255, p[3] ?? 1]
      }
      throw new Error(`cannot read ${c}`)
    }
    const over = (top: RGBA, under: RGBA): RGBA => {
      if (top[3] === 0) return under
      const a = top[3] + under[3] * (1 - top[3])
      return [0, 1, 2]
        .map((i) => (top[i] * top[3] + under[i] * under[3] * (1 - top[3])) / a)
        .concat(a) as RGBA
    }
    let bg: RGBA = [0, 0, 0, 0]
    for (let n: Element | null = el; n && bg[3] < 1; n = n.parentElement)
      bg = over(bg, parse(getComputedStyle(n).backgroundColor))
    if (bg[3] < 1) bg = over(bg, [255, 255, 255, 1])
    const fg = over(parse(getComputedStyle(el).color), bg)
    const lum = ([r, g, b]: RGBA) => {
      const f = (v: number) => {
        const s = v / 255
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)
      }
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
    }
    const [hi, lo] = [lum(fg), lum(bg)].sort((x, y) => y - x)
    return (hi + 0.05) / (lo + 0.05)
  })
}

async function expectReadable(page: Page, where: string, selectors: string[]) {
  for (const s of selectors)
    expect(
      await textContrast(page, s),
      `${where}: ${s}`,
    ).toBeGreaterThanOrEqual(4.5)
}

test('D52-16 with the system dark and no choice, a fresh page opens dark, already set at domcontentloaded', async ({
  browser,
  baseURL,
  adminState,
}) => {
  const context = await browser.newContext({
    colorScheme: 'dark',
    baseURL,
    storageState: adminState,
    viewport: { width: 1536, height: 864 },
  })
  const page = await context.newPage()
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  expect(await theme(page)).toBe('dark')
  // A live system change is followed while nothing is stored, and the page flips back.
  await expect(canvas(page)).toBeVisible()
  await page.emulateMedia({ colorScheme: 'light' })
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await page.emulateMedia({ colorScheme: 'dark' })
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  // After a choice it stops following.
  await openPanel(page, 'Settings')
  await page.getByRole('radio', { name: 'Light', exact: true }).click()
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.emulateMedia({ colorScheme: 'light' })
  await page.emulateMedia({ colorScheme: 'dark' })
  expect(await theme(page)).toBe('light')
  await context.close()
})

test('D52-16 in dark, named text on a rack, an equipment page with a jack and its path card, the tree and Inventory reads at 4.5:1', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto('/')
  await fitted(page)
  expect(await theme(page)).toBe('dark')
  // The tree, with the dock on Explore.
  await openExplore(page)
  await expectReadable(page, 'tree', [
    '.dock-head h2',
    '.hierarchy-surface .hierarchy-label',
    '.studio-header .brand',
  ])
  // A rack with a unit chosen and its path card.
  await openRackInPhysical(page, 'Main Campus', 'Building A', 'Rack A03')
  await unitBlock(page, 'edge-17').click()
  await chosenUnit(page).locator('[data-endpoint-id="edge-17:p1"]').click()
  await expect(page.getByTestId('path-bar')).toBeVisible()
  await expectReadable(page, 'rack', [
    'h1.page-title',
    '.crumbs button',
    '.dock-head h2',
    '.pathbar-head h3',
  ])
  // The equipment page with a cabled jack.
  await unitBlock(page, 'edge-17').dblclick()
  await expect(page.getByTestId('equipment-bar')).toContainText('EDGE-17')
  await page.locator('[data-endpoint-id="edge-17:p1"]').first().click()
  await expectReadable(page, 'equipment page', [
    'h1.page-title',
    '.crumbs button',
    '[data-testid="equipment-facts"] dt',
    '.dock-head h2',
    '[data-testid="path-bar"] p, [data-testid="path-bar"] h3, [data-testid="path-bar"] h2',
  ])
  // Inventory.
  await page.getByRole('button', { name: 'Inventory', exact: true }).click()
  await expectReadable(page, 'inventory', [
    'h1.page-title',
    '.inv-scroll thead th',
    '.inv-scroll tbody td:nth-child(3)',
    '.inv-scroll tbody td:nth-child(4)',
  ])
})

test('D52-17 an export captures the page in the light theme and puts the dark one back', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  // Watch every data-theme change: what --surface resolves to on the element at that moment.
  await page.addInitScript(() => {
    const seen: { value: string; surface: string }[] = []
    ;(window as unknown as { __themeSeen: typeof seen }).__themeSeen = seen
    new MutationObserver((records) => {
      for (const r of records) {
        const el = r.target as HTMLElement
        if (el === document.documentElement) continue
        seen.push({
          value: el.getAttribute('data-theme') ?? '',
          surface: getComputedStyle(el).getPropertyValue('--surface').trim(),
        })
      }
    }).observe(document, {
      subtree: true,
      attributes: true,
      attributeFilter: ['data-theme'],
    })
  })
  await page.goto('/')
  await fitted(page)
  await selectEquipment(page, 'EDGE-17')
  await page
    .getByRole('button', { name: 'Find AGG / BB from EDGE-17', exact: true })
    .click()
  await expect(page.getByTestId('trace-drawing')).toBeVisible()
  await oneRoute(page)
  expect(await theme(page)).toBe('dark')
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page
      .getByTestId('trace-bar')
      .getByRole('button', { name: 'PNG', exact: true })
      .click(),
  ])
  expect(file.suggestedFilename()).toMatch(/\.png$/)
  const seen = await page.evaluate(
    () =>
      (
        window as unknown as {
          __themeSeen: { value: string; surface: string }[]
        }
      ).__themeSeen,
  )
  const set = seen.filter((s) => s.value === 'light')
  expect(set.length).toBeGreaterThan(0)
  const lightSurface = (
    await tokenValue(page, '--surface', 'light')
  ).toLowerCase()
  expect(set.every((s) => s.surface.toLowerCase() === lightSurface)).toBe(true)
  // Cleared again; the page stays dark.
  expect(seen[seen.length - 1].value).toBe('')
  await expect(page.locator('[data-theme="light"]')).toHaveCount(0)
  expect(await theme(page)).toBe('dark')
})

test('FR-13 Tab goes rail, then dock, then page', async ({ page }) => {
  await page.goto('/')
  await fitted(page)
  await open(page, 'Details').click()
  await expect(dock(page, 'Equipment inspector')).toBeVisible()
  await rail(page).getByRole('button', { name: 'Changes' }).focus()
  await page.keyboard.press('Tab')
  await expect(
    page.getByRole('button', { name: 'Close Equipment inspector' }),
  ).toBeFocused()
  // The dock still sits between the rail and the page on screen.
  const r = (await rail(page).boundingBox())!
  const d = (await dock(page, 'Equipment inspector').boundingBox())!
  expect(Math.abs(d.x - (r.x + r.width))).toBeLessThanOrEqual(1)
})

test('FR-14 a rail icon moves focus to the dock heading; × and Esc return it to that icon', async ({
  page,
}) => {
  await page.goto('/')
  await fitted(page)
  await open(page, 'Explore').click()
  await expect(dock(page, 'Explore infrastructure')).toBeVisible()
  await expect(
    dock(page, 'Explore infrastructure').getByRole('heading', {
      name: 'Explore',
      exact: true,
    }),
  ).toBeFocused()
  await page
    .getByRole('button', { name: 'Close Explore infrastructure' })
    .click()
  await expect(page.getByRole('complementary')).toHaveCount(0)
  await expect(open(page, 'Explore')).toBeFocused()
  // Esc, with the focus on the heading.
  await open(page, 'Details').click()
  await expect(
    dock(page, 'Equipment inspector').locator('.dock-head h2'),
  ).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('complementary')).toHaveCount(0)
  await expect(open(page, 'Details')).toBeFocused()
})

test.describe('a refetch that fails', () => {
  test.afterEach(async ({ request }) => {
    await request.patch('/api/networks/net-a', {
      data: { name: 'Network A', color: '#2f6fdb' },
    })
  })

  test('FR-15 keeps the page, the selection and the viewport, says so quietly, and Retry clears it', async ({
    page,
  }) => {
    await page.goto('/')
    await fitted(page)
    await card(page).click()
    await expect(dock(page, 'Node details')).toBeVisible()
    await expect(page.locator('[data-selected="true"]')).toHaveCount(1)
    await page
      .getByRole('combobox', { name: 'Show network' })
      .selectOption({ label: 'Manage networks…' })
    const drawer = dock(page, 'Manage networks')
    await expect(drawer).toBeVisible()
    // The selection's pan has finished before the viewport is taken.
    const before = await settledViewport(page)
    const fail = (route: import('@playwright/test').Route) =>
      route.fulfill({ status: 500, body: 'down' })
    await page.route('**/api/topology*', fail)
    // A rename refetches the workspace, and the refetch fails.
    await drawer.getByRole('button', { name: 'Rename Network A' }).click()
    await drawer.getByLabel('Network name').fill('Network A2')
    await drawer.getByRole('button', { name: 'Save name' }).click()
    const line = page
      .getByRole('status')
      .filter({ hasText: 'Could not refresh.' })
    await expect(line).toBeVisible()
    await expect(line.getByRole('button', { name: 'Retry' })).toBeVisible()
    await expect(page.getByText('Cannot load the workspace')).toHaveCount(0)
    await expect(page.locator('[data-view="hierarchy"]')).toBeVisible()
    await expect(page.locator('[data-selected="true"]')).toHaveCount(1)
    expect(await viewport(page)).toBe(before)
    // The line sits in the status line, at the foot of the frame.
    await expect(
      page.locator('footer.status-line').getByRole('status'),
    ).toContainText('Could not refresh.')
    // Still failing: Retry keeps the line; restored: it clears.
    await page.unroute('**/api/topology*', fail)
    await line.getByRole('button', { name: 'Retry' }).click()
    await expect(line).toHaveCount(0)
    await expect(page.locator('[data-selected="true"]')).toHaveCount(1)
    expect(await viewport(page)).toBe(before)
  })

  test('FR-16 a first load that fails still shows Cannot load the workspace', async ({
    page,
  }) => {
    await page.route('**/api/topology*', (route) =>
      route.fulfill({ status: 500, body: 'down' }),
    )
    await page.goto('/')
    await expect(page.getByText('Cannot load the workspace')).toBeVisible()
    await expect(
      page.getByRole('status').filter({ hasText: 'Could not refresh.' }),
    ).toHaveCount(0)
  })
})

test('FR-17 the fonts load: Saira for Latin, Plex Hebrew for a Hebrew name in a tree card', async ({
  page,
  request,
}) => {
  const id = await newPlan(request, unique('FONT'))
  const { rackId } = await addRoom(request, id, 'אולם-מזרחי')
  await addSwitch(request, id, rackId, unique('FONT-SW'), 4)
  await page.goto(`/?plan=${id}`)
  await expect(canvas(page)).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  // document.fonts.check() is true for a family that is not declared at all:
  // require a declared, loaded Saira face, and the page's text drawn in it.
  expect(
    await page.evaluate(() =>
      [...document.fonts].some(
        (f) =>
          f.family.includes('Saira Semi Condensed') && f.status === 'loaded',
      ),
    ),
  ).toBe(true)
  expect(
    await page.evaluate(() => getComputedStyle(document.body).fontFamily),
  ).toMatch(/^"?Saira Semi Condensed/)
  const hebrew = page.locator('.hcard-name bdi', { hasText: 'אולם' }).first()
  await expect(hebrew).toBeVisible()
  const family = await hebrew.evaluate((el) => getComputedStyle(el).fontFamily)
  expect(family).toContain('IBM Plex Sans Hebrew')
  expect(
    await page.evaluate(() =>
      [...document.fonts].some(
        (f) =>
          f.family.includes('IBM Plex Sans Hebrew') && f.status === 'loaded',
      ),
    ),
  ).toBe(true)
})

test('FR-16 the dock has no tab row and the rail names Add, Explore, Details, Changes, Settings in order', async ({
  page,
}) => {
  await page.goto('/')
  await fitted(page)
  await open(page, 'Explore').click()
  await expect(page.getByRole('tablist')).toHaveCount(0)
  await expect(page.getByRole('tab')).toHaveCount(0)
  await expect(rail(page).getByRole('button')).toHaveText([
    'Add',
    'Explore',
    'Details',
    'Changes',
    'Settings',
  ])
  const names = await rail(page)
    .getByRole('button')
    .evaluateAll((els) => els.map((el) => el.getAttribute('aria-label')))
  expect(names).toEqual(['Add', 'Explore', 'Details', 'Changes', 'Settings'])
})

test('FR-17 Details on the tree shows the selected node’s name as the heading and takes focus; Esc closes and returns to the rail button', async ({
  page,
}) => {
  await page.goto('/')
  await fitted(page)
  await card(page).click()
  const node = dock(page, 'Node details')
  await expect(node).toBeVisible()
  // The rail button closes it and opens it again: the heading takes focus.
  await open(page, 'Details').click()
  await expect(page.getByRole('complementary')).toHaveCount(0)
  await open(page, 'Details').click()
  const heading = node.locator('.hd-head h2')
  await expect(heading).toBeFocused()
  await expect(heading).not.toHaveText('')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('complementary')).toHaveCount(0)
  await expect(open(page, 'Details')).toBeFocused()
})

test('FR-18 Add in Installed is focusable and aria-disabled, and a click says why in the status', async ({
  page,
}) => {
  await page.goto('/')
  await fitted(page)
  const add = open(page, 'Add')
  await add.focus()
  await expect(add).toBeFocused()
  await expect(add).toHaveAttribute('aria-disabled', 'true')
  await add.click({ force: true })
  await expect(page.getByRole('status')).toContainText(
    'Open a plan to add equipment',
  )
  await expect(page.getByRole('complementary')).toHaveCount(0)
})

test('FR-19 the rail is a toolbar: ↓ and ↑ move focus, Home and End go to the ends', async ({
  page,
}) => {
  await page.goto('/')
  await fitted(page)
  const bar = page.getByRole('toolbar', { name: 'Panels' })
  await expect(bar).toHaveAttribute('aria-orientation', 'vertical')
  await open(page, 'Add').focus()
  await page.keyboard.press('ArrowDown')
  await expect(open(page, 'Explore')).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(open(page, 'Details')).toBeFocused()
  await page.keyboard.press('ArrowUp')
  await expect(open(page, 'Explore')).toBeFocused()
  await page.keyboard.press('End')
  await expect(open(page, 'Settings')).toBeFocused()
  await page.keyboard.press('Home')
  await expect(open(page, 'Add')).toBeFocused()
  // One stop in the Tab order, and it is the button last left.
  await expect(bar.locator('button[tabindex="0"]')).toHaveCount(1)
  await page.keyboard.press('End')
  await expect(open(page, 'Settings')).toHaveAttribute('tabindex', '0')
})

test.describe('the status line, the plan edge, the refresh mark and the title (task 3)', () => {
  const footer = (page: Page) => page.locator('footer.status-line')
  const message = (page: Page) => footer(page).getByRole('status')

  test('FR-21 the status line keeps the last ten, newest first', async ({
    page,
  }) => {
    await page.goto('/')
    await fitted(page)
    const add = open(page, 'Add')
    for (let i = 0; i < 12; i++) await add.click({ force: true })
    await message(page).getByRole('button').click()
    await expect(
      page.getByRole('region', { name: 'Recent messages' }).locator('li'),
    ).toHaveCount(10)
  })

  test('FR-22 in a plan the header has a 2px plan edge, and the status line shows the plan and its count', async ({
    page,
    request,
  }) => {
    const name = unique('EDGE')
    const id = await newPlan(request, name)
    await addSwitch(request, id, 'rack-a03', unique('SW'), 6)
    await page.goto(`/?plan=${id}`)
    await fitted(page)
    await expect(header(page)).toHaveCSS('border-bottom-width', '2px')
    await expect(header(page)).toHaveCSS(
      'border-bottom-color',
      await tokenColor(page, '--plan-edge'),
    )
    await expect(footer(page)).toContainText(name)
    await expect(footer(page)).toContainText('Changes 1')
    await expect(footer(page)).toContainText('Installed revision')
    await expect(footer(page)).toContainText('Server DEV')
  })

  test('FR-23 the Plan button is amber text on the plan band', async ({
    page,
  }) => {
    await page.goto('/')
    await fitted(page)
    await page.getByRole('button', { name: /^Plan:/ }).click()
    await expect(page.getByRole('button', { name: /^Plan:/ })).toHaveCSS(
      'color',
      await tokenColor(page, '--proposed'),
    )
  })

  test('FR-25 the tab title names the place, the view and the plan', async ({
    page,
    request,
  }) => {
    const name = unique('Title')
    const id = await newPlan(request, name)
    await page.goto(`/?plan=${id}`)
    await fitted(page)
    await expect(page).toHaveTitle(`DEV · Map · Plan “${name}” — Net-Top`)
    await openEquipmentPage(page, 'EDGE-17')
    await expect(page).toHaveTitle(
      `DEV · EDGE-17 · Physical · Plan “${name}” — Net-Top`,
    )
  })

  test('FR-26 a refetch held for a second sets aria-busy and shows the bar; a quick one shows neither', async ({
    page,
    request,
  }) => {
    const id = await newPlan(request, unique('BUSY'))
    await page.goto(`/?plan=${id}`)
    await fitted(page)
    const main = page.getByRole('main')
    await expect(main).toHaveAttribute('aria-busy', 'false')
    // Records whether aria-busy ever turned true.
    await page.evaluate(() => {
      const w = window as unknown as { busySeen: boolean }
      w.busySeen = false
      new MutationObserver(() => {
        if (document.querySelector('main[aria-busy="true"]')) w.busySeen = true
      }).observe(document.body, {
        attributes: true,
        subtree: true,
        attributeFilter: ['aria-busy'],
      })
    })
    // A delete in the plan saves it, and saving refetches the plan's topology.
    const deleteInPlan = async (name: string) => {
      await openEquipmentPage(page, name)
      await chooseMore(page, 'Delete…')
      await page
        .getByRole('group', { name: 'Confirm delete', exact: true })
        .getByRole('button', { name: 'Delete in plan' })
        .click()
    }
    const delayed = (ms: number) => async (route: Route) => {
      await new Promise((r) => setTimeout(r, ms))
      await route.continue()
    }
    // Quick: a refetch of 100 ms shows nothing.
    const quick = delayed(100)
    await page.route('**/api/topology*', quick)
    await deleteInPlan('PANEL-A')
    await expect(footer(page)).toContainText('Changes 1')
    await page.waitForTimeout(600)
    expect(
      await page.evaluate(
        () => (window as unknown as { busySeen: boolean }).busySeen,
      ),
    ).toBe(false)
    await expect(page.getByTestId('refresh-bar')).toHaveCount(0)
    await page.unroute('**/api/topology*', quick)
    // Held for 1.5 s: aria-busy and a 2px bar.
    const hold = delayed(1500)
    await page.route('**/api/topology*', hold)
    await deleteInPlan('PANEL-DR')
    await expect(main).toHaveAttribute('aria-busy', 'true')
    await expect(page.getByTestId('refresh-bar')).toHaveCSS('height', '2px')
    await expect(main).toHaveAttribute('aria-busy', 'false', { timeout: 8000 })
    await page.unroute('**/api/topology*', hold)
  })
})
