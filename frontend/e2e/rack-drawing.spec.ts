import { expect, test, type Page } from './fixtures'
import {
  addActiveDevices,
  fitted,
  freeUnits9And10,
  openRackInPhysical,
} from './helpers'
import { newPlan, unique } from './plan-api'

// M5d part 4a Task 2, the bigger rack drawing (D61 Q1, Q2; Phys-3, Phys-9).

const level = (page: Page) => page.locator('.physical-explorer')
const cabinet = (page: Page) => page.locator('.rack-cabinet')
const block = (page: Page, id: string) =>
  page.locator(`.rack-block[data-equipment-id="${id}"]`)
const chosen = (page: Page) => page.getByTestId('rack-chosen')

test('PS-02 every block of Rack A03 shows two lines, and the shared unit shows each half’s name over its type', async ({
  page,
  request,
}) => {
  const id = await newPlan(request, unique('Drawing'))
  const added = await addActiveDevices(request, id)
  await freeUnits9And10(request, id, added)
  await page.setViewportSize({ width: 1536, height: 864 })
  await page.goto(`/?plan=${id}`)
  await fitted(page)
  await openRackInPhysical(page, 'Main Campus', 'Building A', 'Rack A03')
  await expect(level(page)).toHaveAttribute('data-physical-level', 'rack')

  const px = Number(await cabinet(page).getAttribute('data-unit-px'))
  expect(px).toBeGreaterThanOrEqual(32)
  expect(px).toBeLessThanOrEqual(40)

  const blocks = cabinet(page).locator('.rack-block')
  expect(await blocks.count()).toBeGreaterThan(6)
  // Each block: its name's tape over a second line, both inside the block.
  const lines = await blocks.evaluateAll((els) =>
    els.map((el) => {
      const b = el.getBoundingClientRect()
      const tape = el.querySelector('.tape')?.getBoundingClientRect()
      const second = el.querySelector('.block-second')
      const s = second?.getBoundingClientRect()
      return {
        id: el.getAttribute('data-equipment-id'),
        text: second?.textContent ?? '',
        below: !!tape && !!s && s.top >= tape.bottom - 1,
        inside:
          !!tape &&
          !!s &&
          tape.top >= b.top - 1 &&
          s.bottom <= b.bottom + 1 &&
          s.height > 0,
      }
    }),
  )
  for (const l of lines) {
    expect(l.text, `${l.id} second line`).not.toBe('')
    expect(l.below, `${l.id} two lines`).toBe(true)
    expect(l.inside, `${l.id} lines inside the block`).toBe(true)
  }

  // The shared unit U5: SRV-01 over Server on the left, WLC-01 over its type on the right.
  const srv = block(page, added.srv01)
  const wlc = block(page, added.wlc01)
  await expect(srv).toHaveAttribute('data-half', 'left')
  await expect(srv.locator('.tape')).toHaveText('SRV-01')
  await expect(srv.locator('.block-second')).toHaveText('Server')
  await expect(wlc).toHaveAttribute('data-half', 'right')
  await expect(wlc.locator('.tape')).toHaveText('WLC-01')
  await expect(wlc.locator('.block-second')).toHaveText('Wireless controller')
  // Beside a chosen unit the rack is 300px; a second line cut short is whole in its tooltip.
  await block(page, added.srv02).click()
  await expect(chosen(page)).toHaveAttribute('data-equipment-id', added.srv02)
  expect(Math.round((await cabinet(page).boundingBox())!.width)).toBe(300)
  await expect(wlc.locator('.block-second')).toHaveAttribute(
    'title',
    'Wireless controller',
  )
  // A full-width block says its size: the Lancast its converters, the router its ports.
  await expect(block(page, added.lc01).locator('.block-second')).toHaveText(
    'Lancast · 1 converter',
  )
  await expect(block(page, added.router).locator('.block-second')).toHaveText(
    'Router · 4 ports',
  )
  // The accessible name is built from the pieces; a router names both networks.
  await expect(block(page, added.router)).toHaveAttribute(
    'aria-label',
    'RTR-01, Router, U3, Network A and Network B, proposed',
  )
})

test('PS-03 at 1280×720 with a unit chosen, the path card is fully visible and the rack scrolls inside its box', async ({
  page,
  request,
}) => {
  // In a draft every free unit is its own row, so Core 01 is taller than its room.
  const id = await newPlan(request, unique('Small window'))
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto(`/?plan=${id}`)
  await fitted(page)
  await openRackInPhysical(
    page,
    'Main Campus',
    'Main Distribution',
    'Rack Core 01',
  )
  await block(page, 'agg-03').click()
  await expect(chosen(page)).toHaveAttribute('data-equipment-id', 'agg-03')
  await chosen(page).locator('[data-endpoint-id="agg-03:p1"]').click()
  const pathCard = page.getByTestId('path-bar')
  await expect(pathCard.getByTestId('path-plate').first()).toBeVisible()

  await expect
    .poll(async () => {
      const card = (await pathCard.boundingBox())!
      return card.y + card.height <= 720 + 1
    })
    .toBe(true)
  // The units never shrink below 32px: the cabinet scrolls, the page does not.
  expect(
    Number(await cabinet(page).getAttribute('data-unit-px')),
  ).toBeGreaterThanOrEqual(32)
  expect(
    await cabinet(page).evaluate((el) => el.scrollHeight > el.clientHeight),
  ).toBe(true)
  const screen = page.locator('.rack-screen')
  expect(
    await screen.evaluate((el) => el.scrollHeight > el.clientHeight + 1),
  ).toBe(false)
  expect(
    await screen.evaluate((el) => el.scrollWidth > el.clientWidth + 1),
  ).toBe(false)
  // The chosen unit is kept in view inside the cabinet.
  const c = (await cabinet(page).boundingBox())!
  const b = (await block(page, 'agg-03').boundingBox())!
  expect(b.y).toBeGreaterThanOrEqual(c.y - 1)
  expect(b.y + b.height).toBeLessThanOrEqual(c.y + c.height + 1)
})

test('PS-03b at 1280×720 the side column is on demand: a jack click opens its card over the face, Connects to opens from its button; Esc closes each and returns the focus; the path card stays in the window (the owner, 2026-12-14)', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/')
  await fitted(page)
  await openRackInPhysical(
    page,
    'Main Campus',
    'Main Distribution',
    'Rack Core 01',
  )
  await block(page, 'agg-03').click()
  await expect(chosen(page)).toHaveAttribute('data-equipment-id', 'agg-03')
  const work = chosen(page).locator('.equipment-work')
  await expect(work).toHaveAttribute('data-side-mode', 'on-demand')
  // Nothing beside or under the face until asked for.
  await expect(chosen(page).getByTestId('work-side')).toHaveCount(0)
  const toggle = chosen(page).getByTestId('connects-toggle')
  await expect(toggle).toHaveText('Connects to · 1 device · 1 cable')
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')

  // A jack click opens its card; the path card stays fully in the window.
  const jack = chosen(page).locator('[data-endpoint-id="agg-03:p1"]')
  await jack.click()
  const card = chosen(page).getByTestId('endpoint-detail')
  await expect(card).toBeVisible()
  const pathCard = page.getByTestId('path-bar')
  await expect(pathCard.getByTestId('path-plate').first()).toBeVisible()
  await expect
    .poll(async () => {
      const b = (await pathCard.boundingBox())!
      return b.y + b.height <= 720 + 1
    })
    .toBe(true)
  // The card lies over the face, never past it toward the path card.
  const over = (await card.boundingBox())!
  const path = (await pathCard.boundingBox())!
  expect(over.y + over.height).toBeLessThanOrEqual(path.y)
  // Esc from inside the card closes it and gives the focus back to the jack,
  // which stays chosen with its path.
  await card.getByRole('button', { name: 'Show on map' }).focus()
  await page.keyboard.press('Escape')
  await expect(card).toHaveCount(0)
  await expect(jack).toBeFocused()
  await expect(jack).toHaveAttribute('data-selected', 'true')
  await expect(pathCard).toBeVisible()
  await expect(chosen(page)).toHaveCount(1)
  // The jack again opens its card; its × closes it the same way.
  await jack.click()
  await expect(card).toBeVisible()
  await card.getByRole('button', { name: 'Close Port details' }).click()
  await expect(card).toHaveCount(0)
  await expect(jack).toBeFocused()

  // Connects to opens from its button, takes the focus, and Esc closes it back to the button.
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  const connects = chosen(page).getByTestId('connects-to')
  await expect(connects).toBeVisible()
  await expect(connects.getByTestId('connects-line')).toHaveCount(1)
  await expect(chosen(page).getByTestId('connects-popover')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(connects).toHaveCount(0)
  await expect(toggle).toBeFocused()
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  // Nothing open: the unit is still chosen until the next Esc.
  await expect(chosen(page)).toHaveCount(1)
})

test('PS-04 Enter on the chosen block opens its page; Enter on another chooses it', async ({
  page,
}) => {
  await page.goto('/')
  await fitted(page)
  await openRackInPhysical(page, 'Main Campus', 'Building A', 'Rack A03')
  // The block is a button named from its pieces.
  const edge = page.getByRole('button', {
    name: 'EDGE-17, Switch, U8, Network A',
    exact: true,
  })
  await expect(edge).toHaveCount(1)
  await edge.click()
  await expect(chosen(page)).toHaveAttribute('data-equipment-id', 'edge-17')
  // Enter on another block chooses it, as a click does.
  await block(page, 'panel-a').focus()
  await page.keyboard.press('Enter')
  await expect(chosen(page)).toHaveAttribute('data-equipment-id', 'panel-a')
  await expect(level(page)).toHaveAttribute('data-physical-level', 'rack')
  // Focus stays on it after Enter chose it: Enter again opens its page.
  await expect(block(page, 'panel-a')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(level(page)).toHaveAttribute('data-physical-level', 'equipment')
  await expect(level(page)).toHaveAttribute(
    'data-selected-equipment',
    'panel-a',
  )
})

test('PS-05 with Network B chosen, a Network A block has no opacity below 1', async ({
  page,
}) => {
  await page.goto('/')
  await fitted(page)
  await page
    .getByRole('combobox', { name: 'Show network' })
    .selectOption({ label: 'Network B' })
  await openRackInPhysical(page, 'Main Campus', 'Building A', 'Rack A03')
  const edge = block(page, 'edge-17')
  await expect(edge).toHaveAttribute('data-muted', 'true')
  const opacities = await edge.evaluate((el) =>
    [el, ...el.querySelectorAll('*')].map((x) => getComputedStyle(x).opacity),
  )
  expect(opacities.filter((o) => Number(o) < 1)).toEqual([])
  // Its name stays at full contrast; the stripe is grey.
  await expect(edge.locator('.tape')).toHaveText('EDGE-17')
  const stripe = await edge.evaluate(
    (el) => getComputedStyle(el, '::before').backgroundColor,
  )
  const grey = await page.evaluate(() => {
    const probe = document.createElement('i')
    probe.style.color = 'var(--steel-5)'
    document.body.append(probe)
    const c = getComputedStyle(probe).color
    probe.remove()
    return c
  })
  expect(stripe).toBe(grey)
})
