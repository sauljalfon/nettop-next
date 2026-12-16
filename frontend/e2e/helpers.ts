import { expect, type APIRequestContext, type Page } from '@playwright/test'
import { command } from './plan-api'

/** Building A's node card under AGG-03 + AGG-08 in the acceptance fixture's Network A. */
export const BUILDING_A = 'agg-03+agg-08|node-building-a'

/**
 * Selects EDGE-17 from the hierarchy: Building A's drawer, the switch, Inspector.
 * This only selects (the inspector opens).
 */
export async function selectEdge17(page: Page) {
  await page.locator(`[data-card-key="${BUILDING_A}"]`).click()
  const drawer = page.getByTestId('hierarchy-drawer')
  await drawer.locator('[data-switch-id="edge-17"]').click()
  await drawer.getByRole('button', { name: 'Inspector' }).click()
  await expect(page.locator('.dock-head h2')).toHaveText('EDGE-17')
}

export const viewport = (page: Page) =>
  page.locator('.react-flow__viewport').getAttribute('style')

/** Waits for the hierarchy to be drawn and fitted. */
export async function fitted(page: Page) {
  const hierarchy = page.locator('[data-view="hierarchy"]')
  await expect(hierarchy).toBeVisible()
  await expect(hierarchy).toHaveAttribute('data-fitted', 'true')
}

/** The hierarchy as the user sees it: where the cards are, and what the selected route lights. */
export const hierarchyState = (page: Page) =>
  page.locator('[data-view="hierarchy"]').evaluate((el) => ({
    positions: el.getAttribute('data-card-positions'),
    cards: [...el.querySelectorAll('[data-card-key][data-on-route="true"]')]
      .map((n) => n.getAttribute('data-card-key'))
      .sort(),
    lines: [...el.querySelectorAll('[data-line][data-on-route="true"]')]
      .map((n) => n.getAttribute('data-line'))
      .sort(),
  }))

/** Where each card is, by its key, from the hierarchy's `data-card-positions`. */
export async function cardPositions(page: Page) {
  const text =
    (await page
      .locator('[data-view="hierarchy"]')
      .getAttribute('data-card-positions')) ?? ''
  return Object.fromEntries(
    text
      .split(' ')
      .filter(Boolean)
      .map((p) => {
        const at = p.lastIndexOf(':')
        return [p.slice(0, at), p.slice(at + 1)]
      }),
  )
}

/**
 * Chooses equipment by its exact name through Explore: search, Enter. On the
 * hierarchy this selects it on the tree and opens the inspector.
 */
export async function selectEquipment(page: Page, name: string) {
  await openExplore(page)
  const search = page.getByLabel('Find equipment')
  await search.fill(name)
  await search.press('Enter')
  await expect(page.locator('.dock-head h2')).toHaveText(name)
}

/**
 * The equipment's page in Physical: the Physical view, Explore's search, Enter (in Physical it
 * opens the page, with its ports and ⋯ menu; the inspector card does not hold them any more).
 */
export async function openEquipmentPage(page: Page, name: string) {
  await page.getByRole('button', { name: 'Physical', exact: true }).click()
  await openExplore(page)
  const search = page.getByLabel('Find equipment')
  await search.fill(name)
  await search.press('Enter')
  await expect(page.getByTestId('equipment-bar')).toContainText(name)
}

/** Chooses an item of the equipment page's ⋯ menu. */
export async function chooseMore(page: Page, item: string) {
  await page.getByRole('button', { name: 'More actions' }).click()
  await page.getByRole('menuitem', { name: item }).click()
}

/** Find AGG / BB from a switch: selects it through Explore, then uses the inspector's button. The Trace page opens, on All routes. */
export async function findAggBb(page: Page, name = 'EDGE-17') {
  await selectEquipment(page, name)
  await page
    .getByRole('button', { name: `Find AGG / BB from ${name}`, exact: true })
    .click()
  await expect(page.getByTestId('trace-page')).toBeVisible()
}

/** The Trace page's route results (not the mismatches). */
export const traceRoutes = (page: Page) =>
  page
    .getByTestId('trace-list')
    .locator('[data-testid="trace-item"][data-kind="route"]')

/** A rail button by its caption (Add, Explore, Details, Changes, Settings). */
export const railButton = (page: Page, name: string | RegExp) =>
  page
    .getByRole('toolbar', { name: 'Panels' })
    .getByRole('button', { name, exact: typeof name === 'string' })

/** Opens that panel from the rail, unless it is already the open one. */
export async function openPanel(page: Page, name: string) {
  const button = railButton(page, name)
  if ((await button.getAttribute('aria-expanded')) !== 'true')
    await button.click()
  await expect(button).toHaveAttribute('aria-expanded', 'true')
}

/** Opens the dock on the Inspector, unless it is already open (← Back brings the dock back as it was). */
export async function openInspector(page: Page) {
  if (!(await page.locator('.dock:not([hidden])').count()))
    await railButton(page, 'Details').click()
  await expect(page.locator('.dock:not([hidden])')).toBeVisible()
}

/** The Trace page's One route view (the walk is shown there; All routes stacks the drawings). */
export async function oneRoute(page: Page) {
  await page
    .getByTestId('trace-page')
    .getByRole('button', { name: 'One route', exact: true })
    .click()
}

/** ← Back on the Trace page: the view it came from, with the route chip. */
export async function leaveTrace(page: Page) {
  await page
    .getByTestId('trace-page')
    .getByRole('button', { name: 'Back', exact: true })
    .click()
  await expect(page.getByTestId('trace-page')).toHaveCount(0)
}

/**
 * Every given card is inside the part of the canvas that is visible: not under
 * an open dock or the tool rail.
 */
export async function expectInsideVisibleArea(page: Page, ids: string[]) {
  await expect
    .poll(async () => {
      const boxes = await Promise.all(
        ids.map((id) => page.getByTestId(`rf__node-${id}`).boundingBox()),
      )
      return page.evaluate((cards) => {
        const surface = document
          .querySelector('.flow-surface')!
          .getBoundingClientRect()
        let left = 0
        let right = 0
        let bottom = 0
        for (const d of document.querySelectorAll('.dock:not([hidden])')) {
          const r = d.getBoundingClientRect()
          if (d.classList.contains('left')) left = Math.max(left, r.right)
          else right = Math.max(right, surface.right - r.left)
        }
        const rail = document
          .querySelector('.tool-rail')
          ?.getBoundingClientRect()
        if (rail) left = Math.max(left, rail.right)
        return cards.every(
          (c) =>
            c !== null &&
            c.x >= Math.max(surface.left, left) - 1 &&
            c.y >= surface.top - 1 &&
            c.x + c.width <= surface.right - right + 1 &&
            c.y + c.height <= surface.bottom - bottom + 1,
        )
      }, boxes)
    })
    .toBe(true)
}

/** The viewport once two reads in a row agree, so an animation has finished. */
export async function settledViewport(page: Page) {
  let previous = ''
  await expect
    .poll(async () => {
      const current = (await viewport(page)) ?? ''
      const same = current === previous
      previous = current
      return same
    })
    .toBe(true)
  return previous
}

/**
 * The tree was not refit or zoomed: the same zoom and the same height. A dock
 * opening or closing pans it sideways only (D66 R11), so x is not compared.
 */
export function expectNotRefit(before: string | null, now: string | null) {
  const read = (style: string | null) => {
    const { y, zoom } = viewportParts(style)
    return { y, zoom }
  }
  expect(read(now)).toEqual(read(before))
}

/** The tree's viewport style read as numbers: translate(x, y) scale(zoom). */
export function viewportParts(style: string | null) {
  const m = /translate\((-?[\d.]+)px, (-?[\d.]+)px\) scale\(([\d.]+)\)/.exec(
    style ?? '',
  )
  if (!m) throw new Error(`cannot read the viewport ${style}`)
  return { x: Number(m[1]), y: Number(m[2]), zoom: Number(m[3]) }
}

/** Every drawn card's transform, keyed by node ID. */
export const layout = (page: Page) =>
  page.evaluate(() =>
    Object.fromEntries(
      [...document.querySelectorAll('.react-flow__node')].map((n) => [
        n.getAttribute('data-id'),
        (n as HTMLElement).style.transform,
      ]),
    ),
  )

export async function openExplore(page: Page) {
  if (
    (await page
      .getByRole('complementary', { name: 'Explore infrastructure' })
      .count()) === 0
  )
    await page
      .getByRole('toolbar', { name: 'Panels' })
      .getByRole('button', { name: 'Explore', exact: true })
      .click()
}

/** Click a site or node name in the Explore drawer: it opens that place in Physical. */
export async function openPlaceFromExplore(page: Page, name: string) {
  await openExplore(page)
  await page.getByRole('button', { name: `Open ${name} in Physical` }).click()
}

/** A node card's name on the site screen: a click on the card opens its racks (D52). */
export const nodeCardName = (page: Page, name: string) =>
  page.locator('.node-card .node-name').filter({
    hasText: new RegExp(
      `^\\s*${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`,
    ),
  })

/** Opens a node's racks from the site screen by clicking its card. */
export async function openNodeRacks(page: Page, name: string) {
  await nodeCardName(page, name).click()
}

/**
 * Opens a rack in Physical from wherever the explorer is: the Physical switch,
 * the Sites breadcrumb, then site, node and rack. Names are the displayed ones.
 */
export async function openRackInPhysical(
  page: Page,
  site: string,
  node: string,
  rack: string,
) {
  await page.getByRole('button', { name: 'Physical', exact: true }).click()
  // Physical loads on first use: count the crumbs only once it is drawn. The first
  // load of a run compiles the view on the test server while every lane starts, which
  // has taken more than the default 5s (D51-04, placement on 2026-12-16).
  await expect(page.locator('.physical-explorer')).toBeVisible({
    timeout: 15_000,
  })
  const sites = page
    .getByRole('navigation', { name: 'Breadcrumbs' })
    .getByRole('button', { name: 'Sites', exact: true })
  if (await sites.count()) await sites.click()
  await page.getByRole('button', { name: `Open ${site}`, exact: true }).click()
  await openNodeRacks(page, `${node}`)
  // The corner of the mini rack: its centre can lie on an equipment block, which opens that equipment instead.
  await page
    .getByRole('button', { name: `Open ${rack}`, exact: true })
    .click({ position: { x: 2, y: 2 } })
}

/** Shows the Trace page: opens it from the route chip when it is closed. */
export async function expandResults(page: Page) {
  const tp = page.getByTestId('trace-page')
  const chip = page.getByTestId('route-chip')
  // The Trace page loads on first use: wait for it or the chip before choosing.
  await expect(tp.or(chip).first()).toBeVisible()
  if (!(await tp.count())) await chip.getByRole('button').first().click()
  await expect(tp).toBeVisible()
}

/**
 * What the Path bar draws next to the selected plate. `left` is the cable and
 * the equipment on the selected jack's side (its far end); `right` is the
 * selected plate itself (both jacks of a panel or HDF position), then the
 * cable and equipment on the other side. `places` are the plates' places
 * (their tooltip, site first).
 */
export const pathNear = (page: Page, side: 'left' | 'right') =>
  page.getByTestId('path-line').evaluate((line, which) => {
    const cells = [...line.children]
    const at = cells.findIndex((c) => c.querySelector('[data-here="true"]'))
    const picked =
      which === 'left'
        ? cells.slice(Math.max(0, at - 2), at)
        : cells.slice(at, at + 3)
    return {
      // A cable line's button label names it; on the path card the line also shows the
      // cable's label or ID as text (D61), so the ID may appear twice here.
      text: picked
        .map(
          (c) =>
            (c.textContent ?? '') +
            (c.querySelector('.cable-hit')?.getAttribute('aria-label') ?? ''),
        )
        .join(' | '),
      places: picked
        .map(
          (c) =>
            c
              .querySelector('[data-testid="path-plate"]')
              ?.getAttribute('title') ?? '',
        )
        .filter(Boolean),
    }
  }, side)

/** The Path bar shows all of these next to the selected plate, on that side. */
export async function expectNear(
  page: Page,
  side: 'left' | 'right',
  ...parts: string[]
) {
  for (const part of parts)
    await expect
      .poll(async () => (await pathNear(page, side)).text, {
        message: `${side} of the selected plate`,
      })
      .toContain(part)
}

/** The Path bar's plate next to the selected one has this place (site › node › rack). */
export async function expectNearPlace(
  page: Page,
  side: 'left' | 'right',
  place: string,
) {
  await expect
    .poll(async () => (await pathNear(page, side)).places)
    .toContain(place)
}

/** The details tab (Node) in the dock: a selection made from Explore or Show on map leaves the dock on its tab. */
export async function showNodeDetails(page: Page) {
  await openPanel(page, 'Details')
  // Details shows the one chosen last: from the equipment's card, Show on map chooses the node.
  const show = page.getByRole('button', { name: /^Show on map: / })
  if (await show.count()) await show.click()
  await expect(
    page.getByRole('complementary', { name: 'Node details' }),
  ).toBeVisible()
}

/**
 * Adds the 2b devices to a draft of Rack A03 (acceptance data, free units 3 to 7, 9 and 10),
 * through the API: RTR-01 (router, Networks A and B) U3, FW-01 (firewall, Network A) U4,
 * SRV-01 on the left and WLC-01 (other, "Wireless controller") on the right half of U5,
 * SRV-02 full width U6, LC-01 (Lancast, 1 converter) U7, SRV-09 (Network A, uncabled) U9,
 * SRV-04 (Network A) on U10's left half (its right half stays free); the cable SRV-01 port 1
 * to EDGE-17's first free port (returned as `cable`), and SRV-04 port 1 to EDGE-22's
 * (Network B) first free port. Returns their IDs and the cable's.
 */
export async function addActiveDevices(
  request: APIRequestContext,
  planId: string,
) {
  const add = async (equipment: Record<string, unknown>) => {
    const plan = await command(request, planId, {
      type: 'add_equipment',
      equipment: { rackId: 'rack-a03', height: 1, ...equipment },
    })
    return plan.equipment.find(
      (e: { name: string }) => e.name === equipment.name,
    ).id as string
  }
  const router = await add({
    name: 'RTR-01',
    kind: 'switch',
    deviceType: 'router',
    networkIds: ['net-a', 'net-b'],
    unit: 3,
    portCount: 4,
  })
  const firewall = await add({
    name: 'FW-01',
    kind: 'switch',
    deviceType: 'firewall',
    networkIds: ['net-a'],
    unit: 4,
    portCount: 4,
  })
  const srv01 = await add({
    name: 'SRV-01',
    kind: 'switch',
    deviceType: 'server',
    networkId: 'net-a',
    unit: 5,
    half: 'left',
    portCount: 2,
  })
  const wlc01 = await add({
    name: 'WLC-01',
    kind: 'switch',
    deviceType: 'other',
    deviceText: 'Wireless controller',
    networkId: 'net-a',
    unit: 5,
    half: 'right',
    portCount: 2,
  })
  const srv02 = await add({
    name: 'SRV-02',
    kind: 'switch',
    deviceType: 'server',
    networkId: 'net-a',
    unit: 6,
    portCount: 2,
  })
  const lc01 = await add({
    name: 'LC-01',
    kind: 'panel',
    deviceType: 'lancast',
    unit: 7,
    portCount: 1,
  })
  // Rack A03's last free units: SRV-09 uncabled at U9, SRV-04 on U10's left half.
  const srv09 = await add({
    name: 'SRV-09',
    kind: 'switch',
    deviceType: 'server',
    networkId: 'net-a',
    unit: 9,
    portCount: 2,
  })
  const srv04 = await add({
    name: 'SRV-04',
    kind: 'switch',
    deviceType: 'server',
    networkId: 'net-a',
    unit: 10,
    half: 'left',
    portCount: 2,
  })
  const installed = await (
    await request.get('/api/topology?context=installed')
  ).json()
  const cabled = new Set<string>(
    installed.links
      .filter((l: { kind: string }) => l.kind === 'cable')
      .flatMap((l: { a: string; b: string }) => [l.a, l.b]),
  )
  const portNumber = (id: string) => Number(id.slice(id.lastIndexOf(':p') + 2))
  const firstFree = (equipmentId: string) =>
    installed.endpoints
      .filter((p: { equipmentId: string }) => p.equipmentId === equipmentId)
      .sort(
        (a: { id: string }, b: { id: string }) =>
          portNumber(a.id) - portNumber(b.id),
      )
      .find((p: { id: string }) => !cabled.has(p.id))
  const free = firstFree('edge-17')
  expect(free, 'EDGE-17 has a free port').toBeTruthy()
  const plan = await command(request, planId, {
    type: 'add_cable',
    cable: { a: `${srv01}:p1`, b: free.id },
  })
  const cable = plan.links.at(-1).id as string
  // SRV-04 (Network A) into EDGE-22 (Network B): Task 7's "Cabled into" Problem.
  const free22 = firstFree('edge-22')
  expect(free22, 'EDGE-22 has a free port').toBeTruthy()
  await command(request, planId, {
    type: 'add_cable',
    cable: { a: `${srv04}:p1`, b: free22.id },
  })
  return {
    router,
    firewall,
    srv01,
    wlc01,
    srv02,
    lc01,
    srv09,
    srv04,
    cable,
  }
}

/**
 * Takes SRV-09 and SRV-04 (and SRV-04's cable) out of a draft built by
 * `addActiveDevices`, so Rack A03's U9 and U10 are free again: the 4a specs
 * that click, drop or count on those units.
 */
export async function freeUnits9And10(
  request: APIRequestContext,
  planId: string,
  added: { srv09: string; srv04: string },
) {
  for (const id of [added.srv09, added.srv04]) {
    await command(request, planId, {
      type: 'delete_equipment',
      target: { id },
    })
  }
}

/** The header's Plan menu button (M7, decision 13: one menu in place of Installed | Plan). */
export const planButton = (page: Page) => page.getByTestId('plan-button')

/** The Plan menu, opened. */
export async function openPlanMenu(page: Page) {
  const menu = page.getByTestId('plan-menu')
  if (!(await menu.isVisible())) await planButton(page).click()
  await expect(menu).toBeVisible()
  return menu
}

/** The Plan menu's Installed. */
export async function chooseInstalled(page: Page) {
  const menu = await openPlanMenu(page)
  await menu.getByRole('menuitemradio', { name: /^Installed/ }).click()
  await expect(planButton(page)).toHaveAttribute('data-context', 'installed')
  await expect(planButton(page)).toHaveText(/^Installed/)
}

/** The Plan menu's one draft of that exact name (or the draft of that id): opened in Plan. Two drafts of one name fail, by design. */
export async function choosePlan(page: Page, draft: string | { id: string }) {
  const menu = await openPlanMenu(page)
  const item =
    typeof draft === 'string'
      ? menu
          .getByRole('menuitemradio')
          .filter({ has: page.getByText(draft, { exact: true }) })
      : menu.locator(`[role="menuitemradio"][data-plan-id="${draft.id}"]`)
  await item.click()
  await expect(planButton(page)).toHaveAttribute('data-context', 'planned')
  await expect(planButton(page)).toContainText(
    typeof draft === 'string' ? `Plan: ${draft}` : 'Plan: ',
  )
}
