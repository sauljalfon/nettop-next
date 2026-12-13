import { expect, test } from './fixtures'
import {
  addActiveDevices,
  findAggBb,
  fitted,
  openEquipmentPage,
  openRackInPhysical,
  traceRoutes,
} from './helpers'
import { command, getPlan, newPlan, unique } from './plan-api'

test('AD-01 the active devices added through the API open in a draft and Rack A03 lists them', async ({
  page,
  request,
}) => {
  const id = await newPlan(request, unique('Active'))
  const added = await addActiveDevices(request, id)
  const plan = await getPlan(request, id)
  expect(plan.equipment.map((e: { name: string }) => e.name)).toEqual([
    'RTR-01',
    'FW-01',
    'SRV-01',
    'WLC-01',
    'SRV-02',
    'LC-01',
  ])
  expect(plan.equipmentNetworks).toEqual([
    { equipmentId: added.router, networkId: 'net-b' },
  ])
  await page.goto(`/?plan=${id}`)
  await fitted(page)
  await openRackInPhysical(page, 'Main Campus', 'Building A', 'Rack A03')
  await expect(page.locator('.rack-block', { hasText: 'RTR-01' })).toBeVisible()
})

test('AD-02 a Network B access switch cabled to RTR-01 (Networks A and B) finds it as a route, not a mismatch', async ({
  page,
  request,
}) => {
  const id = await newPlan(request, unique('Active'))
  const added = await addActiveDevices(request, id)
  // EDGE-22 is on Network B and has a free port 2; RTR-01's second port is free.
  await command(request, id, {
    type: 'add_cable',
    cable: { a: 'edge-22:p2', b: `${added.router}:p2` },
  })
  await page.goto(`/?plan=${id}`)
  await fitted(page)
  await findAggBb(page, 'EDGE-22')

  const list = page.getByTestId('trace-list')
  await expect(traceRoutes(page).filter({ hasText: 'RTR-01' })).toHaveCount(1)
  await expect(list).toContainText('0 mismatches')
  await expect(
    list.locator('[data-testid="trace-item"][data-kind="mismatch"]'),
  ).toHaveCount(0)
})

test('AD-03 the Inventory shows the Type column, and RTR-01 is listed under the Network B filter', async ({
  page,
  request,
}) => {
  const id = await newPlan(request, unique('Active'))
  await addActiveDevices(request, id)
  await page.goto(`/?plan=${id}`)
  await fitted(page)
  await page
    .getByRole('group', { name: 'View' })
    .getByRole('button', { name: 'Inventory', exact: true })
    .click()
  const table = page.getByRole('table')
  await expect(table.getByRole('columnheader', { name: /^Type/ })).toBeVisible()
  await expect(table.getByRole('columnheader', { name: /^Kind/ })).toHaveCount(
    0,
  )
  const rtr = table.getByRole('row', { name: /(^|\s)RTR-01(\s|$)/ })
  await expect(rtr).toContainText('Router')
  await expect(rtr).toContainText('Network B')
  await expect(rtr).toContainText('Network A')
  await expect(
    table.getByRole('row', { name: /(^|\s)SRV-01(\s|$)/ }),
  ).toContainText('Server')
  await expect(
    table.getByRole('row', { name: /(^|\s)LC-01(\s|$)/ }),
  ).toContainText('Lancast')
  // The half device says which half.
  await expect(
    table.getByRole('row', { name: /(^|\s)SRV-01(\s|$)/ }),
  ).toContainText('5 left')

  await page
    .getByRole('combobox', { name: 'Show network' })
    .selectOption({ label: 'Network B' })
  await expect(
    table.getByRole('row', { name: /(^|\s)RTR-01(\s|$)/ }),
  ).toHaveCount(1)
  // A server of Network A only is not in Network B.
  await expect(
    table.getByRole('row', { name: /(^|\s)SRV-01(\s|$)/ }),
  ).toHaveCount(0)
})

test('AD-04 the tree of Network B shows RTR-01 tagged Router, and Building A says 1 server under EDGE-17', async ({
  page,
  request,
}) => {
  const id = await newPlan(request, unique('Active'))
  const added = await addActiveDevices(request, id)
  await page.goto(`/?plan=${id}`)
  await fitted(page)
  const root = page.locator('[data-view="hierarchy"]')
  await expect(root).toHaveAttribute('data-fitted', 'true')

  // Network B: RTR-01 is the top, tagged by its type (it is also on Network A).
  await page
    .getByRole('combobox', { name: 'Show network' })
    .selectOption({ label: 'Network B' })
  await expect(root).toHaveAttribute('data-network', 'net-b')
  const rtr = page.locator(`[data-card-key="${added.router}"]`)
  await expect(rtr).toBeVisible()
  await expect(rtr).toContainText('RTR-01')
  await expect(rtr).toContainText('Router · +1 network')
  await expect(rtr).not.toContainText('BB')
  // Choosing it keeps Network B's tree (it is in A's tree too), and its
  // Details read it as the top of Network B.
  await rtr.click()
  await expect(root).toHaveAttribute('data-network', 'net-b')
  await expect(page.getByTestId('hierarchy-drawer')).toContainText(
    'Top of Network B',
  )

  // Network A: the node that holds Rack A03. SRV-01 is an end device, so it is
  // counted under EDGE-17 and is no box and no peer.
  await page
    .getByRole('combobox', { name: 'Show network' })
    .selectOption({ label: 'Network A' })
  await expect(root).toHaveAttribute('data-network', 'net-a')
  await page.locator('[data-card-key$="|node-building-a"]').click()
  const drawer = page.getByTestId('hierarchy-drawer')
  const behind = drawer.locator('[data-end-devices="edge-17"]')
  await expect(behind).toContainText('1 server')
  await expect(behind).not.toContainText('other device')
  await expect(behind.getByRole('button', { name: 'SRV-01' })).toBeVisible()
  await expect(page.locator(`[data-card-key="${added.srv01}"]`)).toHaveCount(0)
})

test('AD-05 Rack A03 shows SRV-01 and WLC-01 side by side, RTR-01 with a two-colour stripe, and LC-01 with its two sides', async ({
  page,
  request,
}) => {
  const id = await newPlan(request, unique('Active'))
  const added = await addActiveDevices(request, id)
  await page.goto(`/?plan=${id}`)
  await fitted(page)
  await openRackInPhysical(page, 'Main Campus', 'Building A', 'Rack A03')

  // U5 is one unit with two devices, each with its name and its half.
  const unit5 = page.getByTestId('rack-slot-rack-a03-5')
  await expect(unit5).toHaveAttribute('data-shared', 'true')
  const left = unit5.locator(`.rack-block[data-equipment-id="${added.srv01}"]`)
  const right = unit5.locator(`.rack-block[data-equipment-id="${added.wlc01}"]`)
  await expect(left).toContainText('SRV-01')
  await expect(left).toHaveAttribute('data-half', 'left')
  await expect(right).toContainText('WLC-01')
  await expect(right).toHaveAttribute('data-half', 'right')
  const l = (await left.boundingBox())!
  const r = (await right.boundingBox())!
  expect(l.x + l.width).toBeLessThanOrEqual(r.x + 1)
  expect(Math.abs(l.y - r.y)).toBeLessThan(2)

  // RTR-01 is on Networks A and B: a stripe of two colours; FW-01 has one.
  await expect(
    page.locator(`.rack-block[data-equipment-id="${added.router}"]`),
  ).toHaveAttribute('data-stripe-colors', '2')
  await expect(
    page.locator(`.rack-block[data-equipment-id="${added.firewall}"]`),
  ).toHaveAttribute('data-stripe-colors', '1')

  // LC-01 (a Lancast) names its sides by their medium.
  await openEquipmentPage(page, 'LC-01')
  const plate = page.locator('.faceplate[data-kind="panel"]')
  await expect(plate.locator('.plate-meta')).toHaveAttribute(
    'data-meta',
    'Front · copper · 1 converter',
  )
  const sides = page
    .getByTestId('equipment-bar')
    .getByRole('group', { name: 'Side' })
  await expect(
    sides.getByRole('button', { name: 'Front · copper' }),
  ).toHaveAttribute('aria-pressed', 'true')
  await sides.getByRole('button', { name: 'Rear · fiber' }).click()
  await expect(plate.locator('.plate-meta')).toHaveAttribute(
    'data-meta',
    'Rear · fiber · 1 converter',
  )
})
