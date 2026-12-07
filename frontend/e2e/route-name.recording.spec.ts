import { expect, test, type Page } from './fixtures'
import {
  fitted,
  findAggBb,
  leaveTrace,
  openRackInPhysical,
  traceRoutes,
} from './helpers'

// Phys-26: the route's name is the destination's name, whole, even when it reads like the label.
const rename = async (
  request: Parameters<Parameters<typeof test>[2]>[0]['request'],
  name: string,
) => {
  const response = await request.patch('/api/installed/equipment/agg-03', {
    data: { name },
  })
  expect(response.status(), await response.text()).toBe(200)
}

const endpoint = (page: Page, id: string) =>
  page.locator(`[data-testid="face-endpoint"][data-endpoint-id="${id}"]`)

test('Phys-26 a destination named "Route 7" is called Route 7 whole on the route', async ({
  page,
  request,
}) => {
  await rename(request, 'Route 7')
  try {
    await page.goto('/')
    await fitted(page)
    await findAggBb(page)
    await expect(traceRoutes(page)).toHaveCount(3)
    await leaveTrace(page)
    await openRackInPhysical(page, 'Main Campus', 'North Sub-main', 'Rack SM01')
    await page.locator('.rack-block[data-equipment-id="hdf-01"]').dblclick()
    await page
      .getByRole('group', { name: 'Side' })
      .getByRole('button', { name: 'Rear' })
      .click()
    await endpoint(page, 'hdf-01:sp-3C:5:r').click()
    const detail = page.getByTestId('endpoint-detail')
    await expect(detail).toContainText('on route Route 7')
    await expect(detail).not.toContainText('on route 7')
  } finally {
    await rename(request, 'AGG-03')
  }
})
