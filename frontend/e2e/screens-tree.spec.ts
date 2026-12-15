import { expect, test, type Page } from './fixtures'
import { fitted } from './helpers'
import { command, freeUnit, newPlan, unique } from './plan-api'

// M5d part 4b, the tree's screens (SCR-…). The acceptance fixture's Network A:
// its three AGGs reach no BB, its one switch is clean. Nothing is recorded; SCR-04
// makes its own draft. Each test starts from goto, so none needs serial mode.

const root = (page: Page) => page.locator('[data-view="hierarchy"]')
const panel = (page: Page) => page.locator('.hierarchy-panel')
const card = (page: Page, key: string) =>
  page.locator(`[data-card-key="${key}"]`)
const frame = (page: Page, groupKey: string) =>
  page.locator(`[data-frame-key="${groupKey}"]`)
const drawer = (page: Page) => page.getByTestId('hierarchy-drawer')
const count = (page: Page, name: string) =>
  panel(page).getByRole('button', { name, exact: true })
const BUILDING_A = 'agg-03+agg-08|node-building-a'

async function toTree(page: Page) {
  await page.goto('/')
  await fitted(page)
  await expect(root(page)).toHaveAttribute('data-network', 'net-a')
}

test('SCR-01 the head of the tree: the network, its totals, a count per kind, a 0 greyed', async ({
  page,
}) => {
  await toTree(page)
  await expect(panel(page).locator('.network-badge')).toContainText('Network A')
  // D66 R11: the head is a strip, each total a label then its number.
  await expect(panel(page).locator('.hierarchy-total')).toHaveText([
    'Backbone 1',
    'Aggregation 3',
    'Nodes 1',
    'Switches 1',
  ])
  await expect(panel(page).locator('.hierarchy-meta')).toHaveAttribute(
    'title',
    'Backbone 1 · Aggregation 3 · Nodes 1 · Switches 1',
  )
  await expect(count(page, '3 problems')).toHaveAttribute(
    'aria-pressed',
    'false',
  )
  await expect(count(page, 'No BB 3')).not.toHaveAttribute('aria-disabled')
  // A 0 is off but focusable (aria-disabled), its reason on its title; a click does nothing.
  for (const zero of [
    'No uplink 0',
    'Chained only 0',
    'Only another network 0',
  ]) {
    await expect(count(page, zero)).toHaveAttribute('aria-disabled', 'true')
    await expect(count(page, zero)).toHaveAttribute(
      'title',
      'None of this kind in this network',
    )
  }
  await count(page, 'No uplink 0').focus()
  await expect(count(page, 'No uplink 0')).toBeFocused()
  // Off, it stays in the Tab order; Enter and a forced click do nothing.
  await page.keyboard.press('Enter')
  await count(page, 'No uplink 0').click({ force: true })
  await expect(count(page, 'No uplink 0')).toHaveAttribute(
    'aria-pressed',
    'false',
  )
  await expect(panel(page).locator('.hierarchy-step-at')).toHaveText('– of 3')
  await expect(
    panel(page).getByRole('button', { name: 'Previous problem: AGG-15' }),
  ).toBeVisible()
})

test('SCR-01 No BB keeps only those AGGs; › selects the next one and its drawer opens; a second click shows everything', async ({
  page,
}) => {
  await toTree(page)
  const noBB = count(page, 'No BB 3')
  await noBB.click()
  await expect(noBB).toHaveAttribute('aria-pressed', 'true')
  await expect(count(page, '3 problems')).toHaveAttribute(
    'aria-pressed',
    'false',
  )
  await expect(card(page, BUILDING_A)).toHaveCount(0)
  await expect(frame(page, 'agg-03+agg-08')).toBeVisible()
  await expect(frame(page, 'agg-15')).toBeVisible()
  await expect(panel(page).locator('.hierarchy-step-at')).toHaveText('– of 3')

  await panel(page)
    .getByRole('button', { name: 'Next problem: AGG-03' })
    .click()
  await expect(card(page, 'agg-03')).toHaveAttribute('data-selected', 'true')
  await expect(drawer(page).getByRole('heading', { level: 2 })).toHaveText(
    'AGG-03',
  )
  await expect(panel(page).locator('.hierarchy-step-at')).toHaveText('1 of 3')

  await panel(page)
    .getByRole('button', { name: 'Next problem: AGG-08' })
    .click()
  await expect(drawer(page).getByRole('heading', { level: 2 })).toHaveText(
    'AGG-08',
  )
  await expect(panel(page).locator('.hierarchy-step-at')).toHaveText('2 of 3')
  await expect(
    panel(page).getByRole('button', { name: 'Previous problem: AGG-03' }),
  ).toBeVisible()

  await panel(page)
    .getByRole('button', { name: 'Next problem: AGG-15' })
    .click()
  await expect(drawer(page).getByRole('heading', { level: 2 })).toHaveText(
    'AGG-15',
  )
  await expect(panel(page).locator('.hierarchy-step-at')).toHaveText('3 of 3')
  await panel(page)
    .getByRole('button', { name: 'Next problem: AGG-03' })
    .click()
  await expect(panel(page).locator('.hierarchy-step-at')).toHaveText('1 of 3')

  await noBB.click()
  await expect(noBB).toHaveAttribute('aria-pressed', 'false')
  await expect(card(page, BUILDING_A)).toBeVisible()
})

test('SCR-06 the strip (D66 R11): one line above the canvas; when the whole words do not fit it says BB and AGG and folds the kinds at 0', async ({
  page,
}) => {
  await toTree(page)
  const strip = panel(page)
  const area = page.locator('.hierarchy-area')
  const s = (await strip.boundingBox())!
  const a = (await area.boundingBox())!
  // Across the top, not over the canvas, one line.
  expect(s.height).toBeGreaterThanOrEqual(44)
  expect(s.height).toBeLessThanOrEqual(45)
  expect(Math.abs(a.y - (s.y + s.height))).toBeLessThanOrEqual(1)
  await expect(strip.locator('.hierarchy-folded')).toHaveCount(0)
  // The dock opens (a card is chosen): the whole words no longer fit.
  await card(page, BUILDING_A).click()
  await expect(drawer(page)).toBeVisible()
  await expect(strip.locator('.hierarchy-total')).toHaveText([
    'BB 1',
    'AGG 3',
    'Nodes 1',
    'Switches 1',
  ])
  const folded = strip.locator('.hierarchy-folded')
  await expect(folded).toContainText('3 kinds at 0')
  // A screen reader hears which kinds.
  await expect(folded).toContainText(
    'No uplink 0, Chained only 0, Only another network 0',
  )
  await expect(folded).toHaveAttribute(
    'title',
    'No uplink 0 · Chained only 0 · Only another network 0',
  )
  await expect(count(page, 'No BB 3')).toBeVisible()
  await expect(count(page, 'No uplink 0')).toHaveCount(0)
  // Still one line.
  expect((await strip.boundingBox())!.height).toBeLessThanOrEqual(45)
})

test('SCR-06 at 1280×720 with the dock closed the strip is still one line (short words when the whole ones do not fit)', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await toTree(page)
  const s = (await panel(page).boundingBox())!
  expect(s.height).toBeLessThanOrEqual(45)
  // Every control is on that line, the Tree | List switch included.
  const as = (await panel(page)
    .getByRole('group', { name: 'Show as' })
    .boundingBox())!
  expect(as.y + as.height).toBeLessThanOrEqual(s.y + s.height)
  expect(as.x + as.width).toBeLessThanOrEqual(s.x + s.width)
})

// Task 2: dimming keeps the text (Map-6), the other-network dots (Q3) and the key.

/** Every opacity from the element up to the tree's root: all 1 when nothing is washed out. */
const opacities = (page: Page, selector: string) =>
  page
    .locator(selector)
    .first()
    .evaluate((el) => {
      const out: string[] = []
      for (
        let n: Element | null = el;
        n && !n.matches('[data-view="hierarchy"]');
        n = n.parentElement
      )
        out.push(getComputedStyle(n).opacity)
      return out
    })

/** The contrast of an element's text on the first opaque background up the tree. */
const textContrast = (page: Page, selector: string) =>
  page
    .locator(selector)
    .first()
    .evaluate((el) => {
      const rgb = (c: string) => {
        const m = /rgba?\(([^)]+)\)/.exec(c)
        if (!m) throw new Error(`cannot read ${c}`)
        const p = m[1]
          .split(/[,/ ]+/)
          .filter(Boolean)
          .map(Number)
        return { c: [p[0], p[1], p[2]], a: p[3] ?? 1 }
      }
      let bg = rgb('rgba(0, 0, 0, 0)')
      for (let n: Element | null = el; n; n = n.parentElement) {
        bg = rgb(getComputedStyle(n).backgroundColor)
        if (bg.a === 1) break
      }
      const fg = rgb(getComputedStyle(el).color).c
      const lum = (x: number[]) =>
        x
          .map((v) => v / 255)
          .map((s) =>
            s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4),
          )
          .reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0)
      const [hi, lo] = [lum(fg), lum(bg.c)].sort((x, y) => y - x)
      return (hi + 0.05) / (lo + 0.05)
    })

const AGG_15_NAME = '[data-card-key="agg-15"] .hframe-name'

async function selectBuildingA(page: Page) {
  await card(page, BUILDING_A).click()
  await expect(card(page, BUILDING_A)).toHaveAttribute('data-selected', 'true')
  await expect(card(page, 'agg-15')).toHaveAttribute('data-dim', 'true')
}

for (const scheme of ['light', 'dark'] as const)
  test(`SCR-03 (${scheme}) a dimmed AGG keeps its name readable: no opacity below 1, 4.5:1 on its fill`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: scheme })
    await toTree(page)
    await expect(page.locator('html')).toHaveAttribute('data-theme', scheme)
    // A dimmed line: AGG-15 is not on Building A's group line, so selecting it
    // dims that line by colour, never by opacity.
    const groupLine = page.locator(`[data-line="group:${BUILDING_A}"]`)
    const linePath = groupLine.locator('path.hline')
    const stroke = () => linePath.evaluate((el) => getComputedStyle(el).stroke)
    const undimmed = await stroke()
    await card(page, 'agg-15').click()
    await expect(groupLine).toHaveAttribute('data-dim', /.*/)
    await expect(linePath).toHaveClass(/\bdim\b/)
    await expect(linePath).toHaveCSS('opacity', '1')
    expect(await stroke()).not.toBe(undimmed)
    await selectBuildingA(page)
    for (const o of await opacities(page, AGG_15_NAME)) expect(o).toBe('1')
    expect(await textContrast(page, AGG_15_NAME)).toBeGreaterThanOrEqual(4.5)
    // The dimmed frame is quieter by colour, not opacity.
    await expect(frame(page, 'agg-15')).toHaveAttribute('data-dim', 'true')
    await expect(frame(page, 'agg-15')).toHaveCSS('opacity', '1')
  })

test('SCR-04 a node with a Network B switch shows a Network B dot on its closed card, named "Also on Network B: 1 switch"', async ({
  page,
  request,
}) => {
  const id = await newPlan(request, unique('Dots'))
  await command(request, id, {
    type: 'add_equipment',
    equipment: {
      name: unique('EDGE-B'),
      kind: 'switch',
      role: 'access',
      networkId: 'net-b',
      rackId: 'rack-a03',
      unit: await freeUnit(request, 'rack-a03'),
      height: 1,
      portCount: 4,
    },
  })
  await page.goto(`/?plan=${id}`)
  await fitted(page)
  await expect(root(page)).toHaveAttribute('data-network', 'net-a')
  const building = card(page, BUILDING_A)
  const dot = building.locator('[data-other-network="net-b"]')
  await expect(dot).toBeVisible()
  await expect(dot).toHaveAttribute('title', 'Also on Network B: 1 switch')
  await expect(dot.locator('[aria-hidden="true"]')).toHaveText('1')
  await expect(building).toHaveAccessibleName(/Also on Network B: 1 switch/)
  // Open, the card lists it on its quiet line instead.
  await building.click()
  await expect(building).toHaveAttribute('data-open', 'true')
  await expect(building.locator('[data-other-network]')).toHaveCount(0)
  await expect(building.locator('.hcard-rest')).toContainText('1 on')
  await expect(building.locator('.hcard-rest')).toContainText('Network B')
  // Map-18: an open card's quiet line is not italic.
  await expect(building.locator('.hcard-rest')).toHaveCSS(
    'font-style',
    'normal',
  )
  // The List says what the closed card's dot says, after the row's marks.
  await panel(page)
    .getByRole('group', { name: 'Show as' })
    .getByRole('button', { name: 'List', exact: true })
    .click()
  const row = page
    .getByRole('tree', { name: 'Network A as a list' })
    .locator(`[role="treeitem"][data-row-key="${BUILDING_A}"]`)
  await expect(row.locator('.tree-list-also')).toHaveText(
    'Also on Network B: 1 switch',
  )
})

test('SCR-05 the key has the demo’s rows, each drawn with the tree’s own classes', async ({
  page,
}) => {
  await toTree(page)
  await selectBuildingA(page)
  await panel(page).getByRole('button', { name: 'Key', exact: true }).click()
  const key = panel(page).locator('.hierarchy-legend')
  for (const text of [
    "The selected node's way up",
    'A cable path',
    'Proposed in this plan',
    'Cut off: no way up',
    'An AGG that reaches no backbone',
  ])
    await expect(key).toContainText(text)
  const row = (mark: string) => key.locator(`[data-key-mark="${mark}"]`)
  await expect(row('way-up').locator('path')).toHaveClass('hline lit')
  await expect(row('cable').locator('path')).toHaveClass('hline')
  await expect(row('proposed').locator('path')).toHaveClass('hline proposed')
  await expect(row('no-bb').locator('.hcard-warn')).toHaveText('no BB')
  await expect(row('cut-off').locator('.hcard-warn')).toHaveText('cut off')
  // The key's way up is the tree's lit line, its dimmed card the tree's dimmed AGG.
  const stroke = (l: ReturnType<Page['locator']>) =>
    l.evaluate((el) => getComputedStyle(el).stroke)
  expect(await stroke(row('way-up').locator('path'))).toBe(
    await stroke(page.locator('[data-line][data-lit] path.hline').first()),
  )
  const dimmed = row('dimmed').locator('.hcard')
  await expect(dimmed).toHaveAttribute('data-dim', 'true')
  const look = (l: ReturnType<Page['locator']>) =>
    l.evaluate((el) => {
      const s = getComputedStyle(el)
      return [s.color, s.backgroundColor, s.opacity]
    })
  expect(await look(dimmed)).toEqual(await look(card(page, 'agg-15')))
})

// Task 3: Tree | List (Q2), the same tree as a keyboard list, kept per browser.

test('SCR-06 List: ↓ to Building A, Enter selects it as a click does and its drawer opens; back to Tree keeps it selected', async ({
  page,
}) => {
  await toTree(page)
  const show = (name: 'Tree' | 'List') =>
    panel(page)
      .getByRole('group', { name: 'Show as' })
      .getByRole('button', { name, exact: true })
  await expect(show('Tree')).toHaveAttribute('aria-pressed', 'true')
  await show('List').click()
  await expect(show('List')).toHaveAttribute('aria-pressed', 'true')
  await expect(root(page)).toHaveAttribute('data-as', 'list')
  const list = page.getByRole('tree', { name: 'Network A as a list' })
  await expect(list).toBeVisible()
  await expect(card(page, BUILDING_A)).toBeHidden()
  // The canvas stays mounted but nothing on it shows or takes the focus.
  await expect(page.locator('.react-flow__node:visible')).toHaveCount(0)
  await card(page, BUILDING_A).evaluate((el: HTMLElement) => el.focus())
  await expect(card(page, BUILDING_A)).not.toBeFocused()
  const item = (key: string) =>
    list.locator(`[role="treeitem"][data-row-key="${key}"]`)

  // One tab stop: the first row. The three AGGs reach no BB, so their frames
  // are outer rows after BB-01, as the tree draws them; the pair's row only
  // opens, with a row per AGG under it, each with its own "no BB".
  await expect(list.locator('[role="treeitem"][tabindex="0"]')).toHaveCount(1)
  await expect(item('bb-01')).toHaveAttribute('aria-level', '1')
  const pair = item('frame:agg-03+agg-08')
  await expect(pair).toContainText('AGG-03 and AGG-08')
  await expect(pair).not.toContainText('no BB')
  for (const agg of ['agg-03', 'agg-08']) {
    await expect(item(agg)).toHaveAttribute('aria-level', '2')
    await expect(item(agg)).toContainText('no BB')
  }
  await expect(item(BUILDING_A)).toHaveAttribute('aria-level', '2')
  await expect(item(BUILDING_A)).toHaveAttribute('aria-expanded', 'false')
  // Building A's switches are all on Network A here: no "Also on" words.
  await expect(item(BUILDING_A).locator('.tree-list-also')).toHaveCount(0)

  await item('bb-01').focus()
  await page.keyboard.press('End')
  await expect(item('frame:agg-15')).toBeFocused()
  await page.keyboard.press('Home')
  await expect(item('bb-01')).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(pair).toBeFocused()
  // Enter on the pair opens and closes it; it selects nothing.
  await page.keyboard.press('Enter')
  await expect(pair).toHaveAttribute('aria-expanded', 'false')
  await expect(item('agg-03')).toHaveCount(0)
  await page.keyboard.press('Enter')
  await expect(pair).toHaveAttribute('aria-expanded', 'true')
  await expect(drawer(page)).toHaveCount(0)
  await page.keyboard.press('ArrowDown')
  await expect(item('agg-03')).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(item('agg-08')).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(item(BUILDING_A)).toBeFocused()
  // → opens the node, → again moves to its switch; ← goes back to the node,
  // ← again closes it.
  await page.keyboard.press('ArrowRight')
  await expect(item(BUILDING_A)).toHaveAttribute('aria-expanded', 'true')
  await expect(item('edge-17')).toHaveAttribute('aria-level', '3')
  await page.keyboard.press('ArrowRight')
  await expect(item('edge-17')).toBeFocused()
  await page.keyboard.press('ArrowLeft')
  await expect(item(BUILDING_A)).toBeFocused()
  await page.keyboard.press('ArrowLeft')
  await expect(item(BUILDING_A)).toHaveAttribute('aria-expanded', 'false')

  await page.keyboard.press('Enter')
  await expect(item(BUILDING_A)).toHaveAttribute('aria-selected', 'true')
  await expect(drawer(page).getByRole('heading', { level: 2 })).toHaveText(
    'Building A',
  )

  await show('Tree').click()
  await expect(root(page)).toHaveAttribute('data-as', 'tree')
  await expect(list).toHaveCount(0)
  await expect(card(page, BUILDING_A)).toHaveAttribute('data-selected', 'true')
  await expect(drawer(page).getByRole('heading', { level: 2 })).toHaveText(
    'Building A',
  )
})

test('SCR-07 List is kept per browser and honours the problem filter', async ({
  page,
}) => {
  await toTree(page)
  await panel(page)
    .getByRole('group', { name: 'Show as' })
    .getByRole('button', { name: 'List', exact: true })
    .click()
  await page.reload()
  await fitted(page)
  const list = page.getByRole('tree', { name: 'Network A as a list' })
  await expect(list).toBeVisible()
  // No BB keeps only the AGGs' frames, as on the tree: Building A goes.
  await count(page, 'No BB 3').click()
  await expect(list.locator(`[data-row-key="${BUILDING_A}"]`)).toHaveCount(0)
  await expect(list.locator('[data-row-key="frame:agg-15"]')).toBeVisible()
  await count(page, 'No BB 3').click()
  await expect(list.locator(`[data-row-key="${BUILDING_A}"]`)).toBeVisible()
})
