import { expect, test, type Page } from './fixtures'
import { tokenColor } from './tokens'
import { fitted, openRackInPhysical } from './helpers'
import {
  addRoom,
  addSwitch,
  command,
  getPlan,
  newPlan,
  planWith32RowHdf,
  unique,
} from './plan-api'
import {
  chooseFar,
  farJack,
  farName,
  fromHalf,
  madeCount,
  openPatching,
  pairs,
  patching,
  toHalf,
  useRange,
} from './patching-helpers'

const shot = (page: Page, name: string) =>
  page.screenshot({ path: `test-results/pt-${name}.png` })
const fs_shot = (page: Page, name: string) =>
  page.screenshot({ path: `test-results/workbench-1/${name}.png` })
const popover = (page: Page) => page.getByTestId('connect-popover')
const cablesOf = async (request: Parameters<typeof getPlan>[0], id: string) =>
  ((await getPlan(request, id)).links as { a: string; b: string }[])
    .map((l) => [l.a, l.b].sort().join(' ↔ '))
    .sort()

async function openInRackA03(page: Page, planId: string, equipment: string) {
  await page.goto(`/?plan=${planId}`)
  await fitted(page)
  await openRackInPhysical(page, 'Main Campus', 'Building A', 'Rack A03')
  await page.locator(`.rack-block[data-equipment-id="${equipment}"]`).dblclick()
}

test('PT-06 one at a time: a click on a far jack makes the cable, then Enter makes the next ones; Undo last takes one back', async ({
  page,
  request,
}) => {
  const id = await newPlan(request, unique('Patch'))
  await openInRackA03(page, id, 'edge-17')

  // A free jack opens the popover; Choose far end… opens the screen on PANEL-A, the panel in the same node.
  await page.locator('[data-endpoint-id="edge-17:p4"]').click()
  await expect(popover(page)).toBeVisible()
  await popover(page).getByRole('button', { name: 'Choose far end…' }).click()
  await expect(patching(page)).toBeVisible()
  await expect(farName(page)).toHaveText('PANEL-A')
  await shot(page, 'open')

  // A jack that already has a cable is pale and flat (D66 R1).
  await expect(toHalf(page).locator('.face-cell.is-off').first()).toHaveCSS(
    'background-color',
    await tokenColor(page, '--jack-off'),
  )
  await farJack(page, 'panel-a:4:f').click()
  await madeCount(page, 1)
  // Both sides moved on: the next far jack is amber and dashed, and Enter makes it.
  await expect(farJack(page, 'panel-a:5:f')).toHaveAttribute(
    'data-tone',
    'next',
  )
  const proposed = await tokenColor(page, '--proposed')
  await expect(farJack(page, 'panel-a:5:f')).toHaveCSS(
    'border-top-style',
    'dashed',
  )
  await expect(farJack(page, 'panel-a:5:f')).toHaveCSS('color', proposed)
  // Made here, on both faces: the same amber, solid.
  await expect(farJack(page, 'panel-a:4:f')).toHaveAttribute(
    'data-tone',
    'made',
  )
  await expect(farJack(page, 'panel-a:4:f')).toHaveCSS(
    'border-top-style',
    'solid',
  )
  await expect(farJack(page, 'panel-a:4:f')).toHaveCSS('color', proposed)
  await expect(patching(page).getByTestId('patching-next')).toContainText(
    'EDGE-17',
  )
  await page.keyboard.press('Enter')
  await madeCount(page, 2)
  await page.keyboard.press('Enter')
  await madeCount(page, 3)
  expect(await cablesOf(request, id)).toEqual(
    [4, 5, 6].map((n) => `edge-17:p${n} ↔ panel-a:${n}:f`).sort(),
  )
  await shot(page, 'three-made')

  await patching(page).getByRole('button', { name: 'Undo last' }).click()
  await madeCount(page, 2)
  await expect
    .poll(() => cablesOf(request, id))
    .toEqual([4, 5].map((n) => `edge-17:p${n} ↔ panel-a:${n}:f`).sort())
  await expect(farJack(page, 'panel-a:6:f')).toHaveAttribute(
    'data-tone',
    'next',
  )

  await patching(page).getByRole('button', { name: 'Done' }).click()
  await expect(patching(page)).toHaveCount(0)
})

test('PT-13 the Label field: C-101 goes with the cable, C-102 is offered selected, an empty field makes an unlabelled cable', async ({
  page,
  request,
}) => {
  const id = await newPlan(request, unique('Patch'))
  await openInRackA03(page, id, 'edge-17')
  await page.locator('[data-endpoint-id="edge-17:p4"]').click()
  await popover(page).getByRole('button', { name: 'Choose far end…' }).click()
  await expect(farName(page)).toHaveText('PANEL-A')
  const label = patching(page).getByRole('textbox', { name: 'Label' })
  await expect(label).toHaveValue('')

  await label.fill('C-101')
  await farJack(page, 'panel-a:4:f').click()
  await madeCount(page, 1)
  // The next label is offered, focused and selected: typing would replace it.
  await expect(label).toHaveValue('C-102')
  await expect(label).toBeFocused()
  expect(
    await label.evaluate((el: HTMLInputElement) => [
      el.selectionStart,
      el.selectionEnd,
    ]),
  ).toEqual([0, 5])
  // Enter in the field makes the cable, as Connect does.
  await page.keyboard.press('Enter')
  await madeCount(page, 2)
  await expect(label).toHaveValue('C-103')

  await label.fill('')
  await page.keyboard.press('Enter')
  await madeCount(page, 3)
  await expect(label).toHaveValue('')

  const links = (await getPlan(request, id)).links as {
    a: string
    b: string
    label?: string
  }[]
  const labelOf = (n: number) =>
    links.find((l) => [l.a, l.b].includes(`panel-a:${n}:f`))?.label ?? ''
  expect([4, 5, 6].map(labelOf)).toEqual(['C-101', 'C-102', ''])
  await shot(page, 'labels')
})

test('PT-14 the Label field in a range: C-201 counts up across the cables, a label with no number goes on the first cable only', async ({
  page,
  request,
}) => {
  const { id } = await openPatching(page, request, {
    equipment: 'edge-17',
    endpoint: 'edge-17:p4',
    mode: 'range',
  })
  await useRange(page, 3)
  await chooseFar(page, {
    site: 'Main Campus',
    node: 'Building A',
    rack: 'Rack A03',
    equipment: 'PANEL-A',
  })
  const label = patching(page).getByRole('textbox', { name: 'Label' })
  const connect = patching(page).getByRole('button', { name: /^Connect 3$/ })

  // A label that ends in a number: C-201, C-202, C-203; the field offers C-204.
  await farJack(page, 'panel-a:4:f').click()
  await expect(pairs(page)).toHaveCount(3)
  await label.fill('C-201')
  await connect.click()
  await madeCount(page, 3)
  await expect(label).toHaveValue('C-204')

  // A label with no number: on the first cable only; the field empties.
  await farJack(page, 'panel-a:7:f').click()
  await expect(pairs(page)).toHaveCount(3)
  await label.fill('Uplink')
  await connect.click()
  await madeCount(page, 6)
  await expect(label).toHaveValue('')

  const links = (await getPlan(request, id)).links as {
    a: string
    b: string
    label?: string
  }[]
  const labelOf = (n: number) =>
    links.find((l) => [l.a, l.b].includes(`panel-a:${n}:f`))?.label ?? ''
  expect([4, 5, 6, 7, 8, 9].map(labelOf)).toEqual([
    'C-201',
    'C-202',
    'C-203',
    'Uplink',
    '',
    '',
  ])
  // Each cable joins the near and far jacks of its pair.
  expect(await cablesOf(request, id)).toEqual(
    [4, 5, 6, 7, 8, 9].map((n) => `edge-17:p${n} ↔ panel-a:${n}:f`).sort(),
  )
  await shot(page, 'range-labels')
})

test('PT-07 rear to rear between two panels: the far side starts on Rear; the popover then offers it as a recent target', async ({
  page,
  request,
}) => {
  const id = await newPlan(request, unique('Patch'))
  await openInRackA03(page, id, 'panel-a')
  await page
    .getByRole('group', { name: 'Side' })
    .getByRole('button', { name: 'Rear' })
    .click()
  await page.locator('[data-endpoint-id="panel-a:4:r"]').click()
  await popover(page).getByRole('button', { name: 'Choose far end…' }).click()
  await chooseFar(page, {
    site: 'Main Campus',
    node: 'North Sub-main',
    rack: 'Rack SM01',
    equipment: 'HDF-01',
  })
  // A rear jack starts the far panel on its rear.
  await expect(
    toHalf(page)
      .getByRole('group', { name: 'Side' })
      .getByRole('button', { name: 'Rear' }),
  ).toHaveAttribute('aria-pressed', 'true')
  await farJack(page, 'hdf-01:sp-1A:1:r').click()
  await madeCount(page, 1)
  expect(await cablesOf(request, id)).toEqual([
    'hdf-01:sp-1A:1:r ↔ panel-a:4:r',
  ])
  await patching(page).getByRole('button', { name: 'Done' }).click()

  // The next free rear jack: the popover offers HDF-01 · Rear in one click.
  await page.locator('[data-endpoint-id="panel-a:5:r"]').click()
  await popover(page).getByRole('button', { name: 'HDF-01 · Rear' }).click()
  await expect(patching(page)).toBeVisible()
  // 1A/1 rear is now cabled and 1A/2 rear carries cable-a06: the next free one is 1A/3.
  await expect(farJack(page, 'hdf-01:sp-1A:3:r')).toHaveAttribute(
    'data-tone',
    'next',
  )
  await shot(page, 'recent')
  await page.keyboard.press('Escape')
  await expect(patching(page)).toHaveCount(0)
})

/** HDF-01 rear 2B/1 to HDF-02 rear 1C/1, a range of 6 previewed; the screen is open. */
async function hdfToHdf(page: Page, request: Parameters<typeof newPlan>[0]) {
  const { id } = await openPatching(page, request, {
    equipment: 'hdf-01',
    endpoint: 'hdf-01:sp-2B:1:r',
    mode: 'range',
    rear: true,
  })
  await useRange(page, 6)
  await chooseFar(
    page,
    {
      site: 'Main Campus',
      node: 'Main Distribution',
      rack: 'Rack Core 01',
      equipment: 'HDF-02',
    },
    'Rear',
  )
  await farJack(page, 'hdf-02:sp-1C:1:r').click()
  await expect(pairs(page)).toHaveCount(6)
  return id
}

test('PT-09 Pigtails names HDF jacks by their fibers in patching', async ({
  page,
  request,
}) => {
  await hdfToHdf(page, request)
  const list = patching(page).getByTestId('range-pairs')
  // The chips on the connection bar say the pending pair; the preview rows each pair.
  const chips = patching(page).getByTestId('patching-next')
  await expect(pairs(page).nth(0)).toContainText('2B/1 rear⇢1C/1 rear')
  await expect(chips).toContainText('HDF-01 · 2B/1–2B/6 rear (6)')
  await expect(chips).toContainText('HDF-02 · 1C/1 → 1C/6 rear')
  const numbers = patching(page).getByRole('group', { name: 'Numbers' })
  await expect(numbers).toHaveCount(1)
  await numbers.getByRole('button', { name: 'Pigtails' }).click()
  await expect(pairs(page).nth(0)).toContainText('2B/1,2 rear⇢1C/1,2 rear')
  await expect(pairs(page).nth(1)).toContainText('2B/3,4 rear⇢1C/3,4 rear')
  await expect(list).not.toContainText('2B/1 rear')
  await expect(chips).toContainText('HDF-01 · 2B/1,2–2B/11,12 rear (6)')
  await numbers.getByRole('button', { name: 'Pairs' }).click()
  await expect(pairs(page).nth(1)).toContainText('2B/2 rear⇢1C/2 rear')
  await expect(chips).toContainText('HDF-01 · 2B/1–2B/6 rear (6)')
})

test('PT-01 patching fills the window and names the plan', async ({
  page,
  request,
}) => {
  await page.setViewportSize({ width: 1536, height: 864 })
  const id = await hdfToHdf(page, request)
  const box = (await patching(page).boundingBox())!
  for (const [got, want] of [
    [box.x, 0],
    [box.y, 0],
    [box.width, 1536],
    [box.height, 864],
  ])
    expect(Math.abs(got - want)).toBeLessThanOrEqual(1)
  const text = await patching(page).innerText()
  expect(text).toContain('in plan')
  expect(text).toContain((await getPlan(request, id)).name)
  // The side panel is gone (D66 R1): Made here is a table under the faces.
  await expect(
    patching(page).getByRole('complementary', { name: 'Pairs and made here' }),
  ).toHaveCount(0)
  await expect(patching(page).getByTestId('patching-made')).toBeVisible()
})

for (const size of [
  { width: 1536, height: 864 },
  { width: 1280, height: 720 },
]) {
  test(`PT-02 Connect, Undo last and Done are on the connection bar and reachable at ${size.width}×${size.height}`, async ({
    page,
    request,
  }) => {
    await page.setViewportSize(size)
    await hdfToHdf(page, request)
    const ys: number[] = []
    for (const name of [/^Connect 6$/, /^Undo last$/, /^Done$/]) {
      const button = patching(page).getByRole('button', { name })
      await expect(button).toBeVisible()
      const on = await button.evaluate((el) => {
        const r = el.getBoundingClientRect()
        const top = document.elementFromPoint(
          r.left + r.width / 2,
          r.top + r.height / 2,
        )
        return !!top && el.contains(top)
      })
      expect(on, `${name} is covered`).toBe(true)
      const r = (await button.boundingBox())!
      ys.push(r.y + r.height / 2)
    }
    expect(Math.max(...ys) - Math.min(...ys)).toBeLessThanOrEqual(2)
  })
}

test('PT-08 both HDFs fit their columns without scrolling sideways', async ({
  page,
  request,
}) => {
  await page.setViewportSize({ width: 1536, height: 864 })
  await hdfToHdf(page, request)
  await page.screenshot({
    path: 'test-results/workbench-1b/patching-hdf-range.png',
  })
  for (const name of ['From', 'To']) {
    const fit = await patching(page)
      .getByRole('region', { name })
      .evaluate((pane) => {
        const hdf = pane.querySelector<HTMLElement>('.hdf-grid')!
        const bodies = [...pane.querySelectorAll<HTMLElement>('*')].filter(
          (e) => e.contains(hdf) && e.scrollWidth > 0,
        )
        return {
          hdf: !!hdf,
          wide: bodies.filter((e) => e.scrollWidth > e.clientWidth + 1).length,
        }
      })
    expect(fit, name).toEqual({ hdf: true, wide: 0 })
  }
})

test('PT-03 each face scrolls in its own pane and the page does not', async ({
  page,
  request,
}) => {
  // HDF-01 is too short to overflow a pane: the From side is the 32-row HDF-BIG.
  await page.setViewportSize({ width: 1536, height: 864 })
  const id = await planWith32RowHdf(request)
  await page.goto(`/?plan=${id}`)
  await fitted(page)
  await openRackInPhysical(page, 'Main Campus', 'North Sub-main', 'Rack SM01')
  await page
    .locator('.rack-block[data-kind="hdf"]', { hasText: 'HDF-BIG' })
    .dblclick()
  await page.locator('.face-cell.hdf-jack:not(:disabled)').first().click()
  await page.getByRole('button', { name: 'Connect a range…' }).click()
  await expect(patching(page)).toBeVisible()
  const metrics = await patching(page)
    .getByRole('region', { name: 'From' })
    .evaluate((pane) => {
      const body = [...pane.querySelectorAll<HTMLElement>('*')].find(
        (e) =>
          getComputedStyle(e).overflowY === 'auto' &&
          e.querySelector('.hdf-scroll'),
      )
      const hdf = pane.querySelector<HTMLElement>('.hdf-scroll')!
      const root = pane.closest<HTMLElement>('[data-testid="patching"]')!
      return {
        hasBody: !!body,
        body: body ? body.scrollHeight > body.clientHeight + 1 : false,
        hdf: hdf.scrollHeight > hdf.clientHeight + 1,
        root: root.scrollHeight > root.clientHeight + 1,
        page: document.documentElement.scrollHeight > window.innerHeight + 1,
      }
    })
  expect(metrics).toEqual({
    hasBody: true,
    body: true,
    hdf: false,
    root: false,
    page: false,
  })
})

const changeFar = (page: Page) =>
  toHalf(page).getByRole('button', { name: 'Change far end' })
const farGroup = (page: Page) =>
  toHalf(page).getByRole('group', { name: 'Far end' })

test('PT-04 the far end is one button; the picker opens from it and closes on a choice', async ({
  page,
  request,
}) => {
  await page.setViewportSize({ width: 1536, height: 864 })
  await openPatching(page, request, {
    equipment: 'hdf-01',
    endpoint: 'hdf-01:sp-2B:1:r',
    mode: 'range',
    rear: true,
  })
  // A far default exists: the button names it and the picker is closed.
  await expect(farGroup(page)).toHaveCount(0)
  await expect(changeFar(page)).toBeVisible()
  await expect(changeFar(page)).toContainText('free')
  await fs_shot(page, 'far-closed')

  await changeFar(page).click()
  await expect(farGroup(page)).toBeVisible()
  await fs_shot(page, 'far-open')
  const shadow = await farGroup(page).evaluate(
    (el) => getComputedStyle(el.closest('.patching-far-popover')!).boxShadow,
  )
  expect(shadow).not.toBe('none')

  // The button toggles it.
  await changeFar(page).click()
  await expect(farGroup(page)).toHaveCount(0)
  await expect(changeFar(page)).toBeFocused()

  // A choice closes it, the head shows the new name, focus returns.
  await changeFar(page).click()
  await chooseFar(page, {
    site: 'Main Campus',
    node: 'Main Distribution',
    rack: 'Rack Core 01',
    equipment: 'HDF-02',
  })
  await expect(farGroup(page)).toHaveCount(0)
  await expect(farName(page)).toHaveText('HDF-02')
  await expect(changeFar(page)).toBeFocused()

  // Escape closes only the picker.
  await changeFar(page).click()
  await expect(farGroup(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(farGroup(page)).toHaveCount(0)
  await expect(patching(page)).toBeVisible()
  await expect(changeFar(page)).toBeFocused()

  // A click outside closes it.
  await changeFar(page).click()
  await expect(farGroup(page)).toBeVisible()
  await patching(page).getByRole('heading', { name: 'Patching' }).click()
  await expect(farGroup(page)).toHaveCount(0)
  await expect(patching(page)).toBeVisible()
})

test('PT-11 the far-end picker finds equipment as you type: grouped by place, arrows and Enter choose, Escape clears first', async ({
  page,
  request,
}) => {
  const id = await newPlan(request, unique('Find far'))
  // Twenty switches in one room: more matches than the list shows without scrolling.
  const room = await addRoom(request, id, 'Many')
  for (let n = 1; n <= 20; n++)
    await addSwitch(request, id, room.rackId, `FIND-${n}`, n)
  await openInRackA03(page, id, 'edge-17')
  await page.locator('[data-endpoint-id="edge-17:p4"]').click()
  await popover(page).getByRole('button', { name: 'Choose far end…' }).click()
  await expect(farName(page)).toHaveText('PANEL-A')

  // Opened from the button, the picker starts in its find box, the selects under it.
  await changeFar(page).click()
  const find = toHalf(page).getByRole('combobox', { name: 'Find equipment' })
  await expect(find).toBeFocused()
  await expect(find).toHaveAttribute('placeholder', 'Find equipment…')
  await expect(farGroup(page)).toBeVisible()

  // Words match name, rack or node, case and spacing ignored; the match sits under its place.
  await find.fill('CORE 01  hdf')
  const list = toHalf(page).getByRole('listbox', { name: 'Equipment found' })
  await expect(list.getByRole('option')).toHaveCount(1)
  await expect(
    list.getByRole('group', {
      name: 'Main Campus › Main Distribution › Rack Core 01',
    }),
  ).toContainText('HDF-02')
  await expect(farGroup(page)).toHaveCount(0)

  // Escape clears the box first: the selects are back and the picker stays open.
  await page.keyboard.press('Escape')
  await expect(find).toHaveValue('')
  await expect(farGroup(page)).toBeVisible()

  // Arrow keys move, Enter chooses: the picker closes and focus returns to the button.
  await find.fill('hdf')
  await expect(list.getByRole('option')).toHaveCount(2)
  await expect(list.getByRole('option').first()).toHaveAttribute(
    'aria-selected',
    'true',
  )
  await page.keyboard.press('ArrowDown')
  const second = list.getByRole('option').nth(1)
  await expect(second).toHaveAttribute('aria-selected', 'true')
  const chosen = (await second.textContent())!.split(' · ')[0].trim()
  await page.keyboard.press('Enter')
  await expect(farName(page)).toHaveText(chosen)
  await expect(farGroup(page)).toHaveCount(0)
  await expect(changeFar(page)).toBeFocused()
  // Enter chose; it did not connect anything.
  await madeCount(page, 0)

  // The active match stays in sight: ArrowUp wraps to the last of twenty, scrolled into the list's view.
  await changeFar(page).click()
  await expect(find).toBeFocused()
  await find.fill('many')
  await expect(list.getByRole('option')).toHaveCount(20)
  await page.keyboard.press('ArrowUp')
  const last = list.getByRole('option').last()
  await expect(last).toHaveAttribute('aria-selected', 'true')
  await expect
    .poll(() =>
      last.evaluate((el) => {
        const box = el.closest('.far-find-results')!
        const a = el.getBoundingClientRect()
        const b = box.getBoundingClientRect()
        return (
          box.scrollTop > 0 && a.top >= b.top - 1 && a.bottom <= b.bottom + 1
        )
      }),
    )
    .toBe(true)
  await page.keyboard.press('Escape')
  await expect(find).toHaveValue('')

  // With the box empty, Escape closes the picker as before; the screen stays.
  await page.keyboard.press('Escape')
  await expect(farGroup(page)).toHaveCount(0)
  await expect(patching(page)).toBeVisible()
})

for (const size of [
  { width: 1536, height: 864 },
  { width: 1280, height: 720 },
]) {
  test(`PT-05 a long Hebrew far name is cut in the To head and keeps the far-end button and Front/Rear in the column at ${size.width}×${size.height}`, async ({
    page,
    request,
  }) => {
    await page.setViewportSize(size)
    // Long enough to be cut in the To head at both sizes.
    const hebrew =
      'לוח-ניתוב-ראשי-בניין-שתים-עשרה-קומה-שלישית-אגף-מזרחי-חדר-תקשורת-ראשי'
    const { id } = await openPatching(page, request, {
      equipment: 'hdf-01',
      endpoint: 'hdf-01:sp-2B:1:r',
      mode: 'range',
      rear: true,
    })
    await command(request, id, {
      type: 'add_equipment',
      equipment: {
        name: hebrew,
        kind: 'panel',
        role: 'passive',
        rackId: 'rack-a03',
        unit: 10,
        height: 1,
        portCount: 12,
      },
    })
    await page.goto(`/?plan=${id}`)
    await fitted(page)
    await openRackInPhysical(page, 'Main Campus', 'North Sub-main', 'Rack SM01')
    await page.locator('.rack-block[data-equipment-id="hdf-01"]').dblclick()
    await page.getByRole('button', { name: 'Rear', exact: true }).click()
    await page.locator('[data-endpoint-id="hdf-01:sp-2B:1:r"]').click()
    await page.getByRole('button', { name: 'Connect a range…' }).click()
    await expect(patching(page)).toBeVisible()
    await changeFar(page).click()
    await chooseFar(page, {
      site: 'Main Campus',
      node: 'Building A',
      rack: 'Rack A03',
      equipment: hebrew,
    })
    await expect(farName(page)).toHaveText(hebrew)
    await expect(farName(page)).toHaveAttribute('title', hebrew)
    const m = await farName(page).evaluate((name) => {
      const pane = name.closest<HTMLElement>('section')!
      const side = pane.querySelector<HTMLElement>('.side-switch')!
      const button = pane.querySelector<HTMLElement>('.patching-far')!
      return {
        nameCut: name.scrollWidth > name.clientWidth,
        nameDirection: getComputedStyle(name).direction,
        nameRight: name.getBoundingClientRect().right,
        buttonLeft: button.getBoundingClientRect().left,
        buttonRight: button.getBoundingClientRect().right,
        sideLeft: side.getBoundingClientRect().left,
        sideRight: side.getBoundingClientRect().right,
        paneRight: pane.getBoundingClientRect().right,
      }
    })
    // The name is cut, in its own direction, so a Hebrew name keeps its start.
    expect(m.nameCut).toBe(true)
    expect(m.nameDirection).toBe('rtl')
    expect(m.nameRight).toBeLessThanOrEqual(m.buttonLeft + 1)
    expect(m.buttonRight).toBeLessThanOrEqual(m.sideLeft + 1)
    expect(m.sideRight).toBeLessThanOrEqual(m.paneRight)
    if (size.width === 1536) await fs_shot(page, 'far-hebrew')
  })
}

test('PT-05b (defect 1) at 1280×720 the From and To heads say the name and only the rack, the whole place in the tooltip', async ({
  page,
  request,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await openPatching(page, request, {
    equipment: 'edge-17',
    endpoint: 'edge-17:p4',
    mode: 'range',
  })
  await chooseFar(page, {
    site: 'Main Campus',
    node: 'Building A',
    rack: 'Rack A03',
    equipment: 'PANEL-A',
  })
  await expect(farName(page)).toHaveText('PANEL-A')
  const cut = await farName(page).evaluate((e) => e.scrollWidth > e.clientWidth)
  expect(cut).toBe(false)
  for (const half of [fromHalf(page), toHalf(page)]) {
    const rack = half.locator('.patching-col-head .rk')
    await expect(rack).toHaveText('Rack A03')
    await expect(rack).toHaveAttribute(
      'title',
      'Main Campus › Building A › Rack A03',
    )
    // One line: the head's place never wraps.
    const lines = await rack.evaluate(
      (e) =>
        e.getBoundingClientRect().height /
        parseFloat(getComputedStyle(e).lineHeight),
    )
    expect(lines).toBeLessThan(1.5)
  }
})

test('D48-02 Pigtails names a panel jack by its fibers in patching', async ({
  page,
  request,
}) => {
  const id = await newPlan(request, unique('Patch'))
  await openInRackA03(page, id, 'edge-17')
  await page.locator('[data-endpoint-id="edge-17:p4"]').click()
  await popover(page).getByRole('button', { name: 'Choose far end…' }).click()
  await expect(patching(page)).toBeVisible()
  const numbers = patching(page).getByRole('group', { name: 'Numbers' })
  await numbers.getByRole('button', { name: 'Pigtails' }).click()
  await farJack(page, 'panel-a:4:f').click()
  await madeCount(page, 1)
  const made = patching(page).getByTestId('patching-made').locator('tr.made')
  await expect(made.first()).toContainText('7,8 · Front')
  await expect(patching(page).getByTestId('patching-next')).toContainText(
    'PANEL-A · 9,10 · Front',
  )
  await numbers.getByRole('button', { name: 'Pairs' }).click()
  await expect(made.first()).toContainText('4 · Front')
})

test('PT-10 (defect 2) at 1280×720 a 48-port switch to a 96-position HDF: both faces fitted, no jack under 18px, whole or visibly scrolling, nothing covered', async ({
  page,
  request,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  const label = unique('PT10')
  const id = await newPlan(request, label)
  const room = await addRoom(request, id, label)
  const sw = await addSwitch(request, id, room.rackId, `${label} SW48`, 20, 48)
  await command(request, id, {
    type: 'add_hdf',
    hdf: {
      name: `${label} HDF96`,
      rackId: room.rackId,
      unit: 10,
      height: 3,
      rows: 4,
    },
  })
  await page.goto(`/?plan=${id}`)
  await fitted(page)
  await openRackInPhysical(
    page,
    `${label} Site`,
    `${label} Hall`,
    `${label} R1`,
  )
  await page.locator(`.rack-block[data-equipment-id="${sw}"]`).dblclick()
  await page.locator(`[data-endpoint-id="${sw}:p1"]`).click()
  await page.getByRole('button', { name: 'Connect…' }).click()
  const popover = page.getByTestId('connect-popover')
  if (await popover.isVisible())
    await popover.getByRole('button', { name: 'Choose far end…' }).click()
  await expect(patching(page)).toBeVisible()
  // The far end starts on the HDF, the passive equipment in the same node.
  await expect(farName(page)).toContainText('HDF96')

  for (const half of [fromHalf(page), toHalf(page)]) {
    await expect(half.locator('.faceplate[data-fit]')).toHaveCount(1)
    const m = await half.locator('.patching-body').evaluate((body) => ({
      smallest: Math.min(
        ...[...body.querySelectorAll<HTMLElement>('.face-cell.jack')].map(
          (e) => e.getBoundingClientRect().width,
        ),
      ),
      whole: body.scrollWidth <= body.clientWidth + 1,
      cue: body.hasAttribute('data-more'),
    }))
    expect(m.smallest).toBeGreaterThanOrEqual(17.5)
    // Whole, or visibly scrolling: the fade marks the cut edge.
    expect(m.whole || m.cue).toBe(true)
  }

  // The last From port and an HDF column-D jack are reachable and not covered.
  for (const jack of [
    fromHalf(page).locator(`[data-endpoint-id="${sw}:p48"]`),
    toHalf(page)
      .locator('[data-testid="face-block"][data-block="1D"] .face-cell')
      .first(),
  ]) {
    await jack.scrollIntoViewIfNeeded()
    const on = await jack.evaluate((el) => {
      const r = el.getBoundingClientRect()
      const top = document.elementFromPoint(
        r.left + r.width / 2,
        r.top + r.height / 2,
      )
      return !!top && el.contains(top)
    })
    expect(on).toBe(true)
  }
  await page.screenshot({ path: 'test-results/pt-10-1280.png' })
})
