import { expect, test, type Page } from './fixtures'
import { tokenColor } from './tokens'
import {
  addBox,
  boxAdd,
  libraryEntry,
  openLibrary,
  pickAndOpenBox,
} from './add-box'
import {
  fitted,
  openRackInPhysical,
  selectEquipment,
  settledViewport,
  viewport,
  findAggBb,
  leaveTrace,
  traceRoutes,
  openInspector,
} from './helpers'

// VP-02 (D34): on pages an open right drawer keeps the content clear; on the
// conceptual map a drawer floats over the canvas and never moves it.

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await fitted(page)
})

const inspector = (page: Page) =>
  page.getByRole('complementary', { name: 'Equipment inspector' })

async function openEdge17(page: Page) {
  await openRackInPhysical(page, 'Main Campus', 'Building A', 'Rack A03')
  await page.locator('.rack-block[data-equipment-id="edge-17"]').dblclick()
  await expect(page.locator('.equipment-page')).toBeVisible()
}

/** Left edges of every visible block of the equipment page. */
const blockLefts = (page: Page) =>
  page.evaluate(() => {
    const visible = (el: Element) => {
      const r = el.getBoundingClientRect()
      return r.width > 0 && r.height > 0
    }
    const page = document.querySelector('.equipment-page')!
    const blocks = [
      ...page.children,
      ...(page.querySelector('.equipment-main')?.children ?? []),
    ].filter(visible)
    return blocks.map((b) => ({
      cls: b.className || b.tagName,
      left: b.getBoundingClientRect().left,
    }))
  })

const faceWidth = (page: Page) =>
  page
    .locator('.equipment-main')
    .evaluate((el) => el.getBoundingClientRect().width)

test('VP-02 a switch page keeps clear of the inspector', async ({ page }) => {
  // Without the rack strip the face is at its widest (900px) on a wide screen; at 1280 the inspector narrows it.
  await page.setViewportSize({ width: 1280, height: 720 })
  await openEdge17(page)
  const wide = await faceWidth(page)

  await page
    .getByRole('toolbar', { name: 'Panels' })
    .getByRole('button', { name: 'Details', exact: true })
    .click()
  await expect(inspector(page)).toBeVisible()
  await expect(
    inspector(page).getByRole('heading', { name: 'EDGE-17' }),
  ).toBeVisible()
  const drawer = (await inspector(page).boundingBox())!
  const blocks = await blockLefts(page)
  expect(blocks.length).toBeGreaterThan(0)
  for (const b of blocks)
    expect(
      b.left,
      `${b.cls} reaches under the inspector`,
    ).toBeGreaterThanOrEqual(drawer.x + drawer.width - 1)
  const sideways = await page
    .locator('.equipment-page')
    .evaluate((el) => el.scrollWidth - el.clientWidth)
  expect(sideways).toBeLessThanOrEqual(1)
  const narrow = await faceWidth(page)
  // The face is as wide as its content, so it need not shrink.
  expect(narrow).toBeLessThanOrEqual(wide)

  await page.getByRole('button', { name: 'Close Equipment inspector' }).click()
  await expect.poll(() => faceWidth(page)).toBeGreaterThanOrEqual(narrow)
})

test('VP-02 the rack keeps clear of the Changes drawer', async ({ page }) => {
  await openRackInPhysical(page, 'Main Campus', 'Building A', 'Rack A03')
  await page.getByRole('button', { name: 'Plan: Expansion' }).click()
  const drawer = page.getByRole('complementary', { name: 'Changes & plans' })
  await expect(drawer).toBeVisible()
  const box = (await drawer.boundingBox())!
  const cabinet = (await page.locator('.rack-cabinet').boundingBox())!
  expect(cabinet.x).toBeGreaterThanOrEqual(box.x + box.width - 1)
  // Nothing else on the rack page (the notes beside it) reaches under it either.
  const lefts = await page.locator('.rack-work > *').evaluateAll((els) =>
    els
      .map((e) => e.getBoundingClientRect())
      .filter((r) => r.width > 0)
      .map((r) => r.left),
  )
  for (const left of lefts)
    expect(left).toBeGreaterThanOrEqual(box.x + box.width - 1)
})

test('VP-02 on the map the inspector sits beside the canvas, on the left, and nothing moves', async ({
  page,
}) => {
  // EDGE-17 selected on the tree with the dock closed, then open the inspector beside it.
  await selectEquipment(page, 'EDGE-17')
  await page.getByRole('button', { name: 'Close Equipment inspector' }).click()
  await page
    .getByRole('toolbar', { name: 'Panels' })
    .getByRole('button', { name: 'Explore', exact: true })
    .click()
  await fitted(page)
  const surface = await page.locator('.flow-surface').boundingBox()
  const before = await settledViewport(page)
  await page
    .getByRole('toolbar', { name: 'Panels' })
    .getByRole('button', { name: 'Details', exact: true })
    .click()
  await expect(inspector(page)).toBeVisible()
  expect(await page.locator('.flow-surface').boundingBox()).toEqual(surface)
  expect(await viewport(page)).toBe(before)
  const drawer = (await inspector(page).boundingBox())!
  const canvas = (await page.locator('.workspace-canvas').boundingBox())!
  // The dock is on the left and its box does not overlap the canvas's.
  expect(drawer.x).toBeLessThan(canvas.x)
  expect(drawer.x + drawer.width).toBeLessThanOrEqual(canvas.x + 1)
})

// VP-03 (D33, D50, D61): in a plan every free unit of Rack T42 is its own row, 32px or more; the cabinet scrolls inside its box when they do not fit.
test('VP-03 (D50, D61) Rack T42 in a plan keeps rows of 32px or more and labels every unit without U', async ({
  page,
}) => {
  await page.goto('/?plan=expansion')
  await fitted(page)
  await openRackInPhysical(page, 'Annex', 'Annex Hall', 'Rack T42')
  const cabinet = page.locator('.rack-cabinet')
  expect(
    Number(await cabinet.getAttribute('data-unit-px')),
  ).toBeGreaterThanOrEqual(32)
  for (let unit = 1; unit <= 42; unit++) {
    const slot = (await page
      .getByTestId(`rack-slot-rack-t42-${unit}`)
      .boundingBox())!
    expect(slot.height, `U${unit}`).toBeGreaterThanOrEqual(32)
  }
  await expect(cabinet.locator('.unit-label')).toHaveText(
    Array.from({ length: 42 }, (_, i) => `${42 - i}`),
  )
})

test('VP-03 (D50) scrolled to the bottom in a plan, U1 is fully visible beside the dock', async ({
  page,
}) => {
  await page.goto('/?plan=expansion')
  await fitted(page)
  await openRackInPhysical(page, 'Annex', 'Annex Hall', 'Rack T42')
  await openInspector(page)
  const dock = page.locator('.dock:not([hidden])')
  await expect(dock).toBeVisible()
  const level = page.locator('.rack-screen')
  await level.evaluate((el) => (el.scrollTop = el.scrollHeight))
  // A 42U rack at 32px a unit scrolls inside its own box (D61 Q1).
  await page
    .locator('.rack-cabinet')
    .evaluate((el) => (el.scrollTop = el.scrollHeight))
  await expect
    .poll(async () => {
      const slot = (await page
        .getByTestId('rack-slot-rack-t42-1')
        .boundingBox())!
      const d = (await dock.boundingBox())!
      const dockRight = d.x + d.width
      const windowBottom = page.viewportSize()!.height
      const area = (await level.boundingBox())!
      return (
        slot.y + slot.height <= windowBottom + 1 &&
        slot.x >= dockRight - 1 &&
        slot.y >= area.y &&
        slot.y + slot.height <= area.y + area.height + 1
      )
    })
    .toBe(true)
})

test('VP-03 on Rack A03 no name is clipped on its label strip', async ({
  page,
}) => {
  await openRackInPhysical(page, 'Main Campus', 'Building A', 'Rack A03')
  // The name inside the tape (`.name-cut`) is the element that cuts.
  const strips = await page
    .locator('.rack-cabinet .tape .name-cut')
    .evaluateAll((els) =>
      els.map((el) => ({
        text: el.textContent ?? '',
        title: el.getAttribute('title') ?? '',
        clipped: el.scrollWidth > el.clientWidth + 1,
      })),
    )
  expect(strips.length).toBeGreaterThan(0)
  for (const s of strips)
    if (s.clipped) expect(s.title, s.text).toContain(s.text)
})

// VP-03b (D34 follow-up): with the inspector open the face still shows every port,
// and the endpoint detail moves below the face instead of over it.
const boxOf = async (loc: ReturnType<Page['locator']>) =>
  (await loc.boundingBox())!
const overlaps = (
  a: { x: number; y: number; width: number; height: number },
  b: typeof a,
) =>
  a.x < b.x + b.width &&
  b.x < a.x + a.width &&
  a.y < b.y + b.height &&
  b.y < a.y + a.height

async function openEquipmentPage(
  page: Page,
  node: string,
  rack: string,
  id: string,
) {
  await openRackInPhysical(page, 'Main Campus', node, rack)
  await page.locator(`.rack-block[data-equipment-id="${id}"]`).dblclick()
  await expect(page.locator('.equipment-page')).toBeVisible()
}

test('VP-03b EDGE-17 with the inspector open: all 24 ports inside the face card, no sideways scroll, detail below', async ({
  page,
}) => {
  await openEquipmentPage(page, 'Building A', 'Rack A03', 'edge-17')
  await page
    .getByRole('toolbar', { name: 'Panels' })
    .getByRole('button', { name: 'Details', exact: true })
    .click()
  await expect(inspector(page)).toBeVisible()
  const card = await boxOf(page.locator('.face-card'))
  for (let n = 1; n <= 24; n++) {
    const jack = await boxOf(page.locator(`[data-endpoint-id="edge-17:p${n}"]`))
    expect(jack.x, `port ${n} left`).toBeGreaterThanOrEqual(card.x)
    expect(jack.x + jack.width, `port ${n} right`).toBeLessThanOrEqual(
      card.x + card.width,
    )
  }
  const plate = await page
    .locator('.faceplate')
    .evaluate((el) => el.scrollWidth - el.clientWidth)
  expect(plate).toBeLessThanOrEqual(1)
  // The port panel exists only for a selected jack: select one, then check it.
  await page.locator('[data-testid="face-endpoint"]').first().click()
  await expect(page.getByTestId('endpoint-detail')).toBeVisible()
  expect(
    overlaps(
      await boxOf(page.locator('.face-card')),
      await boxOf(page.getByTestId('endpoint-detail')),
    ),
  ).toBe(false)
})

test('VP-03b HDF-01 with the inspector open: the whole grid inside the face card, no sideways scroll, detail below', async ({
  page,
}) => {
  await openEquipmentPage(page, 'North Sub-main', 'Rack SM01', 'hdf-01')
  await page
    .getByRole('toolbar', { name: 'Panels' })
    .getByRole('button', { name: 'Details', exact: true })
    .click()
  await expect(inspector(page)).toBeVisible()
  const card = await boxOf(page.locator('.face-card'))
  const outside = await page
    .locator('[data-testid="face-endpoint"]')
    .evaluateAll(
      (els, c) =>
        els.filter((e) => {
          const r = e.getBoundingClientRect()
          return r.left < c.x || r.right > c.x + c.width
        }).length,
      card,
    )
  expect(outside).toBe(0)
  const scroller = await page
    .locator('.hdf-scroll')
    .evaluate((el) => el.scrollWidth - el.clientWidth)
  expect(scroller).toBeLessThanOrEqual(1)
  // The port panel exists only for a selected jack: select one, then check it.
  await page.locator('[data-testid="face-endpoint"]').first().click()
  await expect(page.getByTestId('endpoint-detail')).toBeVisible()
  expect(
    overlaps(
      await boxOf(page.locator('.face-card')),
      await boxOf(page.getByTestId('endpoint-detail')),
    ),
  ).toBe(false)
})

test('VP-03b without a drawer the compact HDF grid fits its card, and every jack number is at least 11px', async ({
  page,
}) => {
  await openEquipmentPage(page, 'North Sub-main', 'Rack SM01', 'hdf-01')
  const m = await page.evaluate(() => {
    const card = document.querySelector('.face-card') as HTMLElement
    const grid = document.querySelector('.hdf-grid') as HTMLElement
    const cs = getComputedStyle(card)
    const inner =
      card.clientWidth -
      parseFloat(cs.paddingLeft) -
      parseFloat(cs.paddingRight)
    const sizes = [
      ...document.querySelectorAll('[data-testid="face-endpoint"]'),
    ].map((e) => parseFloat(getComputedStyle(e).fontSize))
    return {
      ratio: grid.getBoundingClientRect().width / inner,
      min: Math.min(...sizes),
    }
  })
  expect(m.ratio).toBeLessThanOrEqual(1)
  expect(m.min).toBeGreaterThanOrEqual(11)
})

// VP-04 (D33): one form layout. Label above the control, a focus ring inside the
// box, place selects on one row, proposed forms dashed, ink primary / paper Cancel.
const rgbOf = (locator: ReturnType<Page['locator']>) =>
  locator.evaluate((el) => {
    const cs = getComputedStyle(el)
    return {
      background: cs.backgroundColor,
      border: cs.borderTopColor,
      borderStyle: cs.borderTopStyle,
    }
  })

/** How far the focus ring (outline + offset, outer box-shadow) reaches past the border box. */
const ringReach = (locator: ReturnType<Page['locator']>) =>
  locator.evaluate((el) => {
    const cs = getComputedStyle(el)
    const outline =
      cs.outlineStyle === 'none'
        ? 0
        : Math.max(
            0,
            parseFloat(cs.outlineWidth) + (parseFloat(cs.outlineOffset) || 0),
          )
    let shadow = 0
    // A ring has no blur; an elevation shadow (blurred) is not a ring.
    if (cs.boxShadow !== 'none' && !cs.boxShadow.includes('inset')) {
      const m = cs.boxShadow.match(
        /(-?[\d.]+)px\s+(-?[\d.]+)px\s+(-?[\d.]+)px\s+(-?[\d.]+)px/,
      )
      if (m && Number(m[3]) === 0)
        shadow = Math.max(
          0,
          Number(m[4]) +
            Math.max(Math.abs(Number(m[1])), Math.abs(Number(m[2]))),
        )
    }
    return Math.max(outline, shadow)
  })

const CORE_03 = {
  site: 'Main Campus',
  node: 'Main Distribution',
  rack: 'Rack Core 03',
  rackId: 'rack-core-03',
}

test('VP-04 the small box: label above, focus rings inside, ink and paper buttons, dashed', async ({
  page,
}) => {
  await page.getByRole('button', { name: 'Plan: Expansion' }).click()
  await page.getByRole('button', { name: 'Close Changes & plans' }).click()
  await pickAndOpenBox(page, 'HDF', CORE_03, 12)
  const form = addBox(page)
  await expect(form).toBeVisible()

  // The form's own ring is inside its box.
  await form.focus()
  const own = await form.evaluate((el) => {
    const cs = getComputedStyle(el)
    return {
      style: cs.outlineStyle,
      width: parseFloat(cs.outlineWidth),
      offset: parseFloat(cs.outlineOffset),
      color: cs.outlineColor,
    }
  })
  expect(own.style).not.toBe('none')
  expect(own.width).toBe(2)
  expect(own.offset).toBeLessThanOrEqual(-2)
  expect(own.color).toBe(await tokenColor(page, '--focus'))
  expect(await ringReach(form)).toBe(0)

  // The Name input's ring stays inside the form, its label above it.
  const name = form.getByLabel('Name')
  await name.focus()
  const formBox = (await form.boundingBox())!
  const nameBox = (await name.boundingBox())!
  const reach = await ringReach(name)
  expect(nameBox.x - reach).toBeGreaterThanOrEqual(formBox.x)
  expect(nameBox.x + nameBox.width + reach).toBeLessThanOrEqual(
    formBox.x + formBox.width,
  )
  expect(nameBox.y - reach).toBeGreaterThanOrEqual(formBox.y)
  expect(nameBox.y + nameBox.height + reach).toBeLessThanOrEqual(
    formBox.y + formBox.height,
  )
  const label = (await form
    .locator('label', { hasText: /^Name$/ })
    .boundingBox())!
  expect(label.y + label.height).toBeLessThanOrEqual(nameBox.y + 0.5)

  // Ink Add, paper Cancel with a rule border; a proposed box is dashed.
  const submit = await rgbOf(boxAdd(page))
  expect(submit.background).toBe(await tokenColor(page, '--g12'))
  const cancel = await rgbOf(form.getByRole('button', { name: 'Cancel' }))
  expect(cancel.background).toBe(await tokenColor(page, '--surface'))
  expect(cancel.border).toBe(await tokenColor(page, '--border'))
  expect((await rgbOf(form)).borderStyle).toBe('dashed')
})

test('VP-04 a library entry is one card: icon, then name over its description', async ({
  page,
}) => {
  await page.getByRole('button', { name: 'Plan: Expansion' }).click()
  await openLibrary(page)
  const item = libraryEntry(page, 'Patch panel')
  const icon = (await item.locator('.face-icon').boundingBox())!
  const name = (await item.locator('strong').boundingBox())!
  const description = (await item.locator('small').boundingBox())!
  expect(icon.x + icon.width).toBeLessThanOrEqual(name.x)
  expect(description.y).toBeGreaterThanOrEqual(name.y + name.height - 0.5)
  expect(
    Math.abs(name.y + name.height / 2 - (icon.y + icon.height / 2)),
  ).toBeLessThan(20)
  expect((await rgbOf(item)).border).toBe(await tokenColor(page, '--border'))
})

test('VP-04 the patching screen: the far end Site, Node and Rack share a row, Equipment is below', async ({
  page,
}) => {
  await page.getByRole('button', { name: 'Plan: Expansion' }).click()
  await openRackInPhysical(page, 'Main Campus', 'Building A', 'Rack A03')
  await page.locator('.rack-block[data-equipment-id="edge-17"]').dblclick()
  await page.locator('[data-endpoint-id="edge-17:p4"]').click()
  await page
    .getByTestId('connect-popover')
    .getByRole('button', { name: 'Choose far end…' })
    .click()
  const picker = page
    .getByTestId('patching')
    .getByRole('region', { name: 'To' })
    .getByRole('group', { name: 'Far end' })
  // The picker lives in the popover under the far-end button.
  await page
    .getByTestId('patching')
    .getByRole('button', { name: 'Change far end' })
    .click()
  const box = async (name: string) =>
    (await picker.getByLabel(name, { exact: true }).boundingBox())!
  const [site, node, rack, equipment] = [
    await box('Site'),
    await box('Node'),
    await box('Rack'),
    await box('Equipment'),
  ]
  expect(Math.abs(site.y - node.y)).toBeLessThanOrEqual(1)
  expect(Math.abs(node.y - rack.y)).toBeLessThanOrEqual(1)
  expect(site.x).toBeLessThan(node.x)
  expect(node.x).toBeLessThan(rack.x)
  expect(equipment.y).toBeGreaterThan(site.y + site.height)
  // Each equipment name on the Next line is isolated alone, never with its port label.
  await expect(page.getByTestId('patching-next').locator('bdi')).toHaveText([
    'EDGE-17',
    /^[^·]+$/,
  ])
})

// VP-05 (D33): no text on screen is smaller than 11px.
async function smallText(page: Page) {
  return page.evaluate(() => {
    const out: string[] = []
    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT,
    )
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const text = n.textContent?.trim()
      const el = n.parentElement
      if (!text || !el) continue
      // React Flow's attribution link is a library credit we do not style.
      if (el.closest('.react-flow__attribution')) continue
      if (['SCRIPT', 'STYLE', 'NOSCRIPT'].includes(el.tagName)) continue
      const r = el.getBoundingClientRect()
      const cs = getComputedStyle(el)
      if (r.width === 0 || r.height === 0 || cs.visibility === 'hidden')
        continue
      const size = parseFloat(cs.fontSize)
      if (size < 11)
        out.push(
          `<${el.tagName.toLowerCase()} class="${el.className}"> ${size}px "${text.slice(0, 40)}"`,
        )
    }
    return out
  })
}

test('VP-05 the map with EDGE-17 selected and the inspector open has no text under 11px', async ({
  page,
}) => {
  await selectEquipment(page, 'EDGE-17')
  await expect(inspector(page)).toBeVisible()
  expect(await smallText(page)).toEqual([])
})

test('VP-05 Physical: the site canvas, Rack A03 and HDF-01 have no text under 11px', async ({
  page,
}) => {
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
  await expect(page.locator('.node-card .node-name').first()).toBeVisible()
  expect(await smallText(page), 'site canvas').toEqual([])

  await openRackInPhysical(page, 'Main Campus', 'Building A', 'Rack A03')
  await expect(page.locator('.rack-block').first()).toBeVisible()
  expect(await smallText(page), 'Rack A03').toEqual([])

  await page.goto('/')
  await fitted(page)
  await openEquipmentPage(page, 'North Sub-main', 'Rack SM01', 'hdf-01')
  expect(await smallText(page), 'HDF-01').toEqual([])
})

test('VP-05 the small box and the Changes drawer have no text under 11px', async ({
  page,
}) => {
  await page.getByRole('button', { name: 'Plan: Expansion' }).click()
  await page.getByRole('button', { name: 'Close Changes & plans' }).click()
  await pickAndOpenBox(page, 'HDF', CORE_03, 12)
  await expect(addBox(page)).toBeVisible()
  expect(await smallText(page), 'add box').toEqual([])
  await page.keyboard.press('Escape')
  await openLibrary(page)
  expect(await smallText(page), 'library').toEqual([])
  await page.getByRole('button', { name: 'Close Equipment library' }).click()
  await page.getByRole('button', { name: /^Changes/ }).click()
  await expect(
    page.getByRole('complementary', { name: 'Changes & plans' }),
  ).toBeVisible()
  expect(await smallText(page), 'Changes drawer').toEqual([])
})
