import { expect, test, type Page } from './fixtures'
import { fitted, openRackInPhysical } from './helpers'
import { planWith32RowHdf } from './plan-api'

// M5d part 4a, Task 5: the equipment page and its face (D61).
const root = (page: Page) => page.locator('.physical-explorer')
const jack = (page: Page, id: string) =>
  page.locator(`[data-testid="face-endpoint"][data-endpoint-id="${id}"]`)
const peers = (page: Page) => page.getByTestId('peer-actions')
/** The head's facts strip (R5), where the details line's counts went. */
const details = (page: Page) => page.getByTestId('equipment-facts')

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

/** The fitted plate's jack size and band count, once two reads 300ms apart agree. */
async function settledFit(page: Page) {
  const plate = page.locator('.faceplate[data-fit]')
  await expect(plate).toHaveCount(1)
  const read = () =>
    plate.evaluate(
      (p) => `${p.getAttribute('data-fit')}|${p.style.getPropertyValue('--j')}`,
    )
  let last = ''
  await expect
    .poll(
      async () => {
        const a = await read()
        await page.waitForTimeout(300)
        const b = await read()
        const same = a === b && /px$/.test(b)
        last = b
        return same
      },
      { timeout: 10_000 },
    )
    .toBe(true)
  return last
}

test('PS-12 a 32-row HDF in Pigtails at 1280×720: its jacks are under 26px and show only the first fiber at the normal text size, the pair in the tooltip and the name; no jack’s text overflows it', async ({
  page,
  request,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  const id = await planWith32RowHdf(request)
  await page.goto(`/?plan=${id}`)
  await fitted(page)
  await openRackInPhysical(page, 'Main Campus', 'North Sub-main', 'Rack SM01')
  await page
    .locator('.rack-block[data-kind="hdf"]', { hasText: 'HDF-BIG' })
    .dblclick()
  await expect(root(page)).toHaveAttribute('data-physical-level', 'equipment')
  await page
    .getByRole('group', { name: 'Numbers' })
    .getByRole('button', { name: 'Pigtails' })
    .click()
  await settledFit(page)
  const m = await page.locator('.faceplate[data-fit]').evaluate((p) => {
    const jacks = [
      ...p.querySelectorAll<HTMLElement>('[data-testid="face-endpoint"]'),
    ]
    const overflowing = jacks.filter((j) => {
      const box = j.getBoundingClientRect()
      const range = document.createRange()
      range.selectNodeContents(j)
      const text = [...range.getClientRects()].filter((r) => r.width > 0)
      return text.some(
        (r) =>
          r.left < box.left - 0.5 ||
          r.right > box.right + 0.5 ||
          r.top < box.top - 0.5 ||
          r.bottom > box.bottom + 0.5,
      )
    })
    // Every jack: its first fiber only, the pair in its tooltip and its name.
    const wrong = jacks.filter((j) => {
      const n = Number(j.getAttribute('data-position'))
      const pair = `${2 * n - 1},${2 * n}`
      return (
        (j.textContent ?? '').trim() !== String(2 * n - 1) ||
        !(j.getAttribute('title') ?? '').includes(`fiber pair ${pair}`) ||
        !(j.getAttribute('aria-label') ?? '').includes(`pigtails ${pair}`)
      )
    })
    return {
      count: jacks.length,
      overflowing: overflowing.length,
      wrong: wrong.length,
      widest: Math.max(...jacks.map((j) => j.getBoundingClientRect().width)),
      // The normal fitted jack text: never under the theme's 11px.
      font: Number.parseFloat(getComputedStyle(jacks[0]).fontSize),
    }
  })
  expect(m.count).toBeGreaterThan(0)
  expect(m.widest).toBeLessThan(26)
  expect(m.wrong).toBe(0)
  expect(m.font).toBeGreaterThanOrEqual(11)
  expect(m.overflowing).toBe(0)
  await page.screenshot({
    path: 'test-results/face-polish/hdf-32-pigtails.png',
  })
})

test('PS-13 Go to peer opens the far jack and moves the focus to it', async ({
  page,
}) => {
  await page.goto('/')
  await fitted(page)
  await openHdf01(page)
  await page
    .getByRole('group', { name: 'Side' })
    .getByRole('button', { name: 'Front' })
    .click()
  await jack(page, 'hdf-01:sp-3C:5:f').click()
  // The verb is visible text, and the button's name starts with it (Phys-12).
  const goToPeer = peers(page).getByRole('button', { name: /^Go to peer: / })
  await expect(goToPeer.getByTestId('peer-verb')).toHaveText('Go to peer')
  await expect(
    peers(page)
      .getByRole('button', { name: /^Switch to rear: / })
      .getByTestId('peer-verb'),
  ).toHaveText('Switch to rear')
  await goToPeer.click()
  await expect(root(page)).toHaveAttribute(
    'data-location',
    /equipment:hdf-02\/endpoint:hdf-02:sp-2B:3:f\/front$/,
  )
  await expect(jack(page, 'hdf-02:sp-2B:3:f')).toBeFocused()
})

test('PS-13b Go to peer from another equipment page lands the focus on a low row of a 4-row HDF, after its fit has settled', async ({
  page,
}) => {
  await page.goto('/')
  await fitted(page)
  // HDF-02 1D/2 front's peer is HDF-01 1A/2 front: row 1 of HDF-01's four.
  await openEquipment(
    page,
    'Main Campus',
    'Main Distribution',
    'Rack Core 01',
    'hdf-02',
  )
  await page
    .getByRole('group', { name: 'Side' })
    .getByRole('button', { name: 'Front' })
    .click()
  await jack(page, 'hdf-02:sp-1D:2:f').click()
  await peers(page)
    .getByRole('button', { name: /^Go to peer: / })
    .click()
  await expect(root(page)).toHaveAttribute(
    'data-location',
    /equipment:hdf-01\/endpoint:hdf-01:sp-1A:2:f\/front$/,
  )
  await settledFit(page)
  await expect(jack(page, 'hdf-01:sp-1A:2:f')).toBeFocused()
})

test('PS-14 ‹ › are named with the neighbour; Connects to counts devices and cables; the facts count the free jacks of the side shown', async ({
  page,
}) => {
  await page.goto('/')
  await fitted(page)
  await openEdge17(page)
  // Rack A03 top to bottom: CM-A03, PANEL-A, EDGE-17, UPS-A03.
  await expect(
    page.getByRole('button', {
      name: 'Previous in this rack: PANEL-A',
      exact: true,
    }),
  ).toBeVisible()
  await expect(
    page.getByRole('button', {
      name: 'Next in this rack: UPS-A03',
      exact: true,
    }),
  ).toBeVisible()
  await expect(page.getByTestId('connects-head')).toContainText(
    '1 device · 3 cables',
  )
  // A switch has one face: no side in its free count.
  await expect(
    details(page).locator('.fact', { hasText: /^\s*free\s*\d+\s*$/ }),
  ).toHaveCount(1)
  await expect(details(page)).not.toContainText('free on the')

  await openHdf01(page)
  await expect(page.getByTestId('connects-head')).toContainText(
    '3 devices · 8 cables',
  )
  const side = page.getByRole('group', { name: 'Side' })
  await side.getByRole('button', { name: 'Front' }).click()
  await expect(details(page)).toContainText(/free on the front\s*\d+/)
  await side.getByRole('button', { name: 'Rear' }).click()
  await expect(details(page)).toContainText(/free on the rear\s*\d+/)
})
