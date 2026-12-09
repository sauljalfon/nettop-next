import { expect, test } from './fixtures'
import {
  addActiveDevices,
  findAggBb,
  fitted,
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
