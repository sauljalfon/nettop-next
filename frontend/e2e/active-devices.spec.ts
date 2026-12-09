import { expect, test } from './fixtures'
import { addActiveDevices, fitted, openRackInPhysical } from './helpers'
import { getPlan, newPlan, unique } from './plan-api'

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
