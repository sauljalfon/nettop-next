import { expect, test, useAccountTheme, type Page } from './fixtures'
import { tokenColor } from './tokens'
import {
  fitted,
  findAggBb,
  leaveTrace,
  openRackInPhysical,
  traceRoutes,
  openInspector,
  openNodeRacks,
} from './helpers'

const root = (page: Page) => page.locator('.physical-explorer')
const mark = (page: Page, name: string) =>
  root(page).evaluate((el, n) => el.getAttribute(n) ?? '', name)
const expectMark = (page: Page, name: string, value: string) =>
  expect.poll(() => mark(page, name)).toBe(value)
const block = (page: Page, id: string) =>
  page.locator(`.rack-block[data-equipment-id="${id}"]`)
const endpoint = (page: Page, id: string) =>
  page.locator(`[data-testid="face-endpoint"][data-endpoint-id="${id}"]`)
const focused = (page: Page) =>
  page.evaluate(
    () => document.activeElement?.getAttribute('data-endpoint-id') ?? '',
  )
const box = async (page: Page, id: string) =>
  (await endpoint(page, id).boundingBox())!

async function openEquipment(
  page: Page,
  site: string,
  node: string,
  rack: string,
  id: string,
) {
  await openRackInPhysical(page, site, node, rack)
  await block(page, id).dblclick()
  await expectMark(page, 'data-physical-level', 'equipment')
}
async function traceAgg03(page: Page) {
  await findAggBb(page)
  await expect(traceRoutes(page)).toHaveCount(3)
  await leaveTrace(page)
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await fitted(page)
})

test('RK-01 (D50, D61) a 12U rack has 40px units with numbers without U and its free runs folded, and a node preview of a 42U rack is a small fixed drawing', async ({
  page,
}) => {
  await openRackInPhysical(page, 'Main Campus', 'North Sub-main', 'Rack SM01')
  const cabinet = page.locator('.rack-cabinet')
  await expect(cabinet).toHaveAttribute('data-unit-px', '40')
  // Compact rack (D50): numbers without "U", low to high (D61), the free runs folded.
  await expect(cabinet.locator('.unit-label')).toHaveText(['4–6'])
  await expect(
    page.locator('[data-testid^="rack-run-rack-sm01-"]'),
  ).toHaveCount(2)

  // The annex has an empty 42U rack.
  await page
    .getByRole('navigation', { name: 'Breadcrumbs' })
    .getByRole('button', { name: 'Sites', exact: true })
    .click()
  await page.getByRole('button', { name: 'Open Annex', exact: true }).click()
  // A node preview of a 42U rack is a fixed small drawing, about 260 px.
  await openNodeRacks(page, 'Annex Hall')
  const mini = await page.locator('.mini-rack').boundingBox()
  expect(mini!.height).toBeGreaterThanOrEqual(255)
  expect(mini!.height).toBeLessThanOrEqual(275)
  // The 42U rack itself is VP-03 (visual-pass.spec.ts).
})

test('RK-02 (D50, D61) each block shows its name over its type and size; the small line is in the tooltip', async ({
  page,
}) => {
  await openRackInPhysical(
    page,
    'Main Campus',
    'Main Distribution',
    'Rack Core 01',
  )
  await expect(block(page, 'agg-03')).toHaveAttribute('data-kind', 'switch')
  // The rack level draws no plate: the second line says what it would (D61 Q2).
  await expect(block(page, 'agg-03').locator('.block-second')).toHaveText(
    /^Switch · \d+ ports?$/,
  )
  await expect(block(page, 'hdf-02')).toHaveAttribute('data-kind', 'hdf')
  await expect(block(page, 'hdf-02').locator('.block-second')).toHaveText(
    'HDF · 3 rows',
  )
  await expect(block(page, 'agg-03')).toContainText('AGG-03')
  // The network and the unit are not on the block; they are in the tooltip (D50).
  await expect(block(page, 'agg-03')).toHaveAttribute(
    'title',
    /AGG · Network A · 1U at U8/,
  )
  await expect(block(page, 'hdf-02')).toHaveAttribute(
    'title',
    /passive · 3U at U4–6/,
  )
  await page
    .getByRole('navigation', { name: 'Breadcrumbs' })
    .getByRole('button', { name: 'Main Distribution', exact: true })
    .click()
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await openRackInPhysical(page, 'Main Campus', 'Building A', 'Rack A03')
  await expect(block(page, 'panel-a')).toHaveAttribute('data-kind', 'panel')
  await expect(block(page, 'panel-a').locator('.block-second')).toHaveText(
    /^Patch panel · \d+$/,
  )

  // Short of room the units stay 32px and two lines; the rack scrolls inside its box (D61 Q1).
  await page.setViewportSize({ width: 1440, height: 430 })
  await expect(page.locator('.rack-cabinet')).toHaveAttribute(
    'data-unit-px',
    /^(3[2-9]|40)$/,
  )
  const edge = block(page, 'edge-17')
  await expect(edge).toContainText('EDGE-17')
  await expect(edge.locator('.block-second')).toBeVisible()
  await expect(edge).not.toContainText('Network A')
  await expect(edge).toHaveAttribute('title', /access · Network A · 1U at U8/)
})

test('RK-02 (D50, D66) states: route teal, selected ink edge, proposed dashed, other networks greyed without opacity', async ({
  page,
}) => {
  await traceAgg03(page)
  await openRackInPhysical(page, 'Main Campus', 'Building A', 'Rack A03')
  await expect(block(page, 'edge-17')).toHaveCSS(
    'border-top-color',
    await tokenColor(page, '--route'),
  )
  await expect(block(page, 'panel-a')).toHaveCSS(
    'border-top-color',
    await tokenColor(page, '--route'),
  )
  await block(page, 'edge-17').dblclick() // opens its page; Back returns with it selected
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(block(page, 'edge-17')).toHaveAttribute('data-selected', 'true')
  await expect(block(page, 'edge-17')).toHaveCSS(
    'outline-color',
    await tokenColor(page, '--select'),
  )
  await expect(block(page, 'edge-17')).toHaveCSS('outline-width', '3px')

  await page.goto('/?plan=expansion')
  await fitted(page)
  await openRackInPhysical(page, 'Main Campus', 'Building A', 'Rack A03')
  await expect(block(page, 'edge-18')).toHaveCSS('border-top-style', 'dashed')
  await expect(block(page, 'edge-18')).toHaveAttribute('data-proposed', 'true')
  await expect(block(page, 'edge-18')).toHaveAttribute('title', /Proposed/)
  await page
    .getByRole('combobox', { name: 'Show network' })
    .selectOption({ label: 'Network B' })
  // Muted (Phys-9): a grey stripe and a quieter plate, never opacity.
  await expect(block(page, 'edge-17')).toHaveAttribute('data-muted', 'true')
  await expect(block(page, 'edge-17')).toHaveCSS('opacity', '1')
  await expect(block(page, 'edge-17')).toHaveCSS(
    'background-color',
    await tokenColor(page, '--steel-2'),
  )
  await expect(block(page, 'edge-17')).toBeVisible() // muted, not hidden
})

test('PB-01 EDGE-17’s faceplate puts ports 1,3,5… on top and 2,4,6… below, with a link dot on cabled ports and the cable in the tooltip', async ({
  page,
}) => {
  await openEquipment(page, 'Main Campus', 'Building A', 'Rack A03', 'edge-17')
  const plate = page.locator('.faceplate[data-kind="switch"]')
  await expect(plate).toHaveCSS(
    'background-color',
    await tokenColor(page, '--steel-1'),
  )
  const [p1, p2, p3, p4] = await Promise.all(
    [1, 2, 3, 4].map((n) => box(page, `edge-17:p${n}`)),
  )
  expect(Math.abs(p1.x - p2.x)).toBeLessThan(1.5) // the same column
  expect(p2.y).toBeGreaterThan(p1.y + 10) // 2 below 1
  expect(Math.abs(p3.y - p1.y)).toBeLessThan(1.5) // 3 on the top row
  expect(p3.x).toBeGreaterThan(p1.x + 10)
  expect(Math.abs(p4.y - p2.y)).toBeLessThan(1.5)
  for (const [n, row] of [
    [1, '0'],
    [2, '1'],
    [12, '1'],
    [13, '0'],
    [24, '1'],
  ] as const)
    await expect(endpoint(page, `edge-17:p${n}`)).toHaveAttribute(
      'data-row',
      row,
    )
  await expect(endpoint(page, 'edge-17:p1')).toHaveAttribute(
    'data-state',
    'cabled',
  )
  await expect(endpoint(page, 'edge-17:p4')).toHaveAttribute(
    'data-state',
    'free',
  )
  await expect(
    endpoint(page, 'edge-17:p1').locator('.uplink-arrow'),
  ).toHaveCount(1)
  await expect(
    endpoint(page, 'edge-17:p4').locator('.uplink-arrow'),
  ).toHaveCount(0)
  await expect(endpoint(page, 'edge-17:p3')).toHaveAttribute(
    'title',
    'port 3 · cable-a09 → PANEL-A 3 front',
  )
  await expect(endpoint(page, 'edge-17:p4')).toHaveAttribute(
    'title',
    'port 4 · free',
  )
  // States are as before: cabled in the circuit network's color, a ring on the selected one.
  await expect(endpoint(page, 'edge-17:p1')).toHaveAttribute(
    'data-state',
    'cabled',
  )
  await endpoint(page, 'edge-17:p1').click()
  await expect(endpoint(page, 'edge-17:p1')).toHaveAttribute(
    'data-selected',
    'true',
  )
  await expect(endpoint(page, 'edge-17:p1')).toHaveAccessibleName(
    'EDGE-17 port 1, cabled, Network A, selected',
  )
})

/** A computed style of a jack's ::after (the link or fault light). */
const light = (page: Page, id: string) =>
  endpoint(page, id).evaluate((el) => {
    const s = getComputedStyle(el, '::after')
    return {
      content: s.content,
      color: s.backgroundColor,
      shadow: s.boxShadow,
      width: s.width,
    }
  })
const luminance = (rgb: string) => {
  const [r, g, b] = rgb.match(/\d+/g)!.map(Number)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

for (const theme of ['light', 'dark'] as const)
  test(`D55-01 ${theme}: a cabled jack is its network colour with a --link-light light (glow only in dark); a free jack has none; the plate is steel`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: theme })
    await page.evaluate((t) => localStorage.setItem('nettop-theme', t), theme)
    await useAccountTheme(page, theme)
    await page.reload()
    await fitted(page)
    await openEquipment(
      page,
      'Main Campus',
      'Building A',
      'Rack A03',
      'edge-17',
    )
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
    const cabled = endpoint(page, 'edge-17:p1')
    const free = endpoint(page, 'edge-17:p4')
    await expect(cabled).toHaveAttribute('data-link', 'true')
    await expect(free).not.toHaveAttribute('data-link', /.*/)
    // The network fill, not the socket.
    await expect(cabled).not.toHaveCSS(
      'background-color',
      await tokenColor(page, '--socket'),
    )
    const on = await light(page, 'edge-17:p1')
    expect(on.color).toBe(await tokenColor(page, '--link-light'))
    expect(on.width).toBe('5px')
    if (theme === 'dark') expect(on.shadow).not.toBe('none')
    else expect(on.shadow).not.toContain(on.color)
    expect((await light(page, 'edge-17:p4')).content).toBe('none')
    // A free socket is the darker well with its rim.
    await expect(free).toHaveCSS(
      'background-color',
      await tokenColor(page, '--socket'),
    )
    const plate = page.locator('.faceplate[data-kind="switch"]')
    await expect(plate).toHaveCSS(
      'background-color',
      await tokenColor(page, '--steel-1'),
    )
    if (theme === 'light') {
      const [steel, g9] = await Promise.all([
        plate.evaluate((el) => getComputedStyle(el).backgroundColor),
        tokenColor(page, '--g9'),
      ])
      expect(luminance(steel)).toBeGreaterThan(luminance(g9))
    }
  })

test('PB-01 a standard panel is a strip in the same style, rows of 12, with Front and Rear unchanged', async ({
  page,
}) => {
  await openEquipment(page, 'Main Campus', 'Building A', 'Rack A03', 'panel-a')
  await expect(page.locator('.faceplate[data-kind="panel"]')).toHaveCSS(
    'background-color',
    await tokenColor(page, '--steel-1'),
  )
  await expect(endpoint(page, 'panel-a:1:f')).toHaveAttribute('data-row', '0')
  await expect(endpoint(page, 'panel-a:13:f')).toHaveAttribute('data-row', '1')
  await expect(endpoint(page, 'panel-a:1:f')).toHaveAttribute(
    'title',
    'position 1 front · cable-a01 → EDGE-17 Port 1',
  )
  await page
    .getByRole('group', { name: 'Side' })
    .getByRole('button', { name: 'Rear' })
    .click()
  await expect(endpoint(page, 'panel-a:1:r')).toHaveAttribute(
    'title',
    /^position 1 rear · cable-a02 → HDF-01 3C\/5 rear/,
  )
})

test('PB-02 the legend has one swatch per network present on the face, plus free, route and selected', async ({
  page,
}) => {
  await traceAgg03(page)
  await openEquipment(
    page,
    'Main Campus',
    'North Sub-main',
    'Rack SM01',
    'hdf-01',
  )
  await page
    .getByRole('group', { name: 'Side' })
    .getByRole('button', { name: 'Rear' })
    .click()
  const legend = page.getByLabel('Legend')
  await expect(legend.getByTestId('legend-network')).toHaveText([
    'Network A',
    'Network B',
  ])
  const ids = await legend
    .getByTestId('legend-network')
    .evaluateAll((els) => els.map((e) => e.getAttribute('data-network')))
  expect(ids).toEqual(['net-a', 'net-b'])
  await expect(legend).toContainText('free')
  await expect(legend).toContainText('on the selected route')
  await expect(legend).toContainText('selected')
  // A switch with only Network A cables has one network swatch.
  await openEquipment(page, 'Main Campus', 'Building A', 'Rack A03', 'edge-17')
  await expect(
    page.getByLabel('Legend').getByTestId('legend-network'),
  ).toHaveText(['Network A'])
})

test('PB-03 a switch face is one tab stop; arrows, Home, End, Enter and Space move and select', async ({
  page,
}) => {
  await openEquipment(page, 'Main Campus', 'Building A', 'Rack A03', 'edge-17')
  const stops = page.locator('[data-testid="face-endpoint"][tabindex="0"]')
  await expect(stops).toHaveCount(1)
  await stops.focus()
  expect(await focused(page)).toBe('edge-17:p1')
  const press = async (key: string, expected: string) => {
    await page.keyboard.press(key)
    expect(await focused(page)).toBe(expected)
    await expect(stops).toHaveCount(1) // the one tab stop travels with the focus
    expect(await stops.getAttribute('data-endpoint-id')).toBe(expected)
  }
  await press('ArrowRight', 'edge-17:p3')
  await press('ArrowDown', 'edge-17:p4')
  await press('ArrowLeft', 'edge-17:p2')
  await press('ArrowUp', 'edge-17:p1')
  await press('End', 'edge-17:p24')
  await press('Home', 'edge-17:p1')
  await press('ArrowRight', 'edge-17:p3')
  await page.keyboard.press('Enter')
  await expectMark(page, 'data-selected-endpoint', 'edge-17:p3')
  await press('ArrowRight', 'edge-17:p5')
  await page.keyboard.press(' ')
  await expectMark(page, 'data-selected-endpoint', 'edge-17:p5')
  // Tab leaves the face.
  await page.keyboard.press('Tab')
  expect(await focused(page)).not.toMatch(/^edge-17:p/)
})

test('PB-03 on an HDF the arrows cross blocks, and the whole grid is one tab stop', async ({
  page,
}) => {
  await openEquipment(
    page,
    'Main Campus',
    'North Sub-main',
    'Rack SM01',
    'hdf-01',
  )
  const stops = page.locator('[data-testid="face-endpoint"][tabindex="0"]')
  await expect(stops).toHaveCount(1)
  await stops.focus()
  // The first jack drawn: the top-left of the highest row.
  expect(await focused(page)).toBe('hdf-01:sp-4A:1:f')
  const press = async (key: string, expected: string) => {
    await page.keyboard.press(key)
    expect(await focused(page)).toBe(expected)
  }
  await press('ArrowRight', 'hdf-01:sp-4A:2:f')
  await press('ArrowRight', 'hdf-01:sp-4A:3:f')
  await press('ArrowRight', 'hdf-01:sp-4B:1:f') // into the next block
  await press('ArrowDown', 'hdf-01:sp-4B:4:f')
  await press('ArrowDown', 'hdf-01:sp-3B:1:f') // into the block row below
  await press('ArrowUp', 'hdf-01:sp-4B:4:f')
  await press('End', 'hdf-01:sp-1D:6:f')
  await press('Home', 'hdf-01:sp-4A:1:f')
  // After selecting, the tab stop is the selected endpoint.
  await page
    .getByRole('group', { name: 'Side' })
    .getByRole('button', { name: 'Rear' })
    .click()
  await endpoint(page, 'hdf-01:sp-3C:5:r').click()
  await expect(stops).toHaveCount(1)
  expect(await stops.getAttribute('data-endpoint-id')).toBe('hdf-01:sp-3C:5:r')
})

test('RK-01 (D50) an empty 42U rack is one free run in Installed, beside the dock, and nothing scrolls', async ({
  page,
}) => {
  await traceAgg03(page)
  await openRackInPhysical(page, 'Annex', 'Annex Hall', 'Rack T42')
  await expectMark(page, 'data-physical-level', 'rack')
  const dock = page.locator('.dock:not([hidden])')
  await openInspector(page)
  await expect(dock).toBeVisible()
  await expect(page.getByTestId('rack-run-rack-t42-42-1')).toContainText(
    'U1–42 · 42U free',
  )
  await expect
    .poll(async () => {
      const cab = (await page.locator('.rack-cabinet').boundingBox())!
      const db = (await dock.boundingBox())!
      const dockRight = db.x + db.width
      const scrolls = await page
        .locator('.rack-screen')
        .evaluate((el) => el.scrollHeight > el.clientHeight + 1)
      return cab.x >= dockRight - 1 && !scrolls
    })
    .toBe(true)
})

for (const size of [
  { width: 1440, height: 900 },
  { width: 1280, height: 720 },
]) {
  test(`RK-01 (D50) at ${size.width}×${size.height} in a plan U1 of the 42U rack is fully visible beside the dock once scrolled to the bottom`, async ({
    page,
  }) => {
    await page.setViewportSize(size)
    await page.goto('/?plan=expansion')
    await fitted(page)
    await openRackInPhysical(page, 'Annex', 'Annex Hall', 'Rack T42')
    await expectMark(page, 'data-physical-level', 'rack')
    const dock = page.locator('.dock:not([hidden])')
    await openInspector(page)
    await expect(dock).toBeVisible()
    const check = async () => {
      await page
        .locator('.rack-screen')
        .evaluate((el) => (el.scrollTop = el.scrollHeight))
      // A cabinet taller than its room scrolls inside itself (D50): U1 is at its end.
      await page
        .locator('.rack-cabinet')
        .evaluate((el) => (el.scrollTop = el.scrollHeight))
      const level = (await page.locator('.rack-screen').boundingBox())!
      const db = (await dock.boundingBox())!
      const dockRight = db.x + db.width
      const slot = (await page
        .getByTestId('rack-slot-rack-t42-1')
        .boundingBox())!
      // The rack screen scrolls, never the page around it.
      const pageScrolls = await page.evaluate(
        () => document.documentElement.scrollHeight > window.innerHeight + 1,
      )
      const cab = (await page.locator('.rack-cabinet').boundingBox())!
      return (
        slot.y + slot.height <= cab.y + cab.height + 1 &&
        slot.y + slot.height <= level.y + level.height + 1 &&
        slot.y + slot.height <= page.viewportSize()!.height + 1 &&
        slot.x >= dockRight - 1 &&
        !pageScrolls
      )
    }
    await expect.poll(check).toBe(true)
    // Resizing the window keeps it so.
    await page.setViewportSize({ width: size.width, height: size.height - 60 })
    await expect.poll(check).toBe(true)
  })
}
