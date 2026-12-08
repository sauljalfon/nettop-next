import { expect, test, type Page } from './fixtures'
import {
  addRoom,
  addSwitch,
  command,
  newPlan,
  record,
  unique,
} from './plan-api'

const explorer = (page: Page) => page.locator('.physical-explorer')
const status = (page: Page) => page.locator('footer.status-line')

test('AD-09 a link to a recorded plan opens Installed with a message, and one Back leaves to the entry before', async ({
  page,
  request,
}) => {
  const id = await newPlan(request, unique('Done'))
  const room = await addRoom(request, id, unique('Room'))
  await addSwitch(request, id, room.rackId, unique('SW'), 1)
  await record(request, id)
  await page.goto('/')
  await page.goto(`/?plan=${id}`)
  await expect(
    page.getByRole('button', { name: 'Installed', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true')
  await expect(status(page)).toContainText('That plan is not an open draft.')
  await expect(page).not.toHaveURL(/plan=/)
  // One Back leaves for the entry before (another page load): no loop back into the link.
  await page.goBack()
  await expect(status(page)).not.toContainText('not an open draft')
  await page.waitForTimeout(500)
  await expect(page).not.toHaveURL(/plan=/)
  await expect(status(page)).not.toContainText('not an open draft')
})

test('AD-10 a link to equipment that was deleted opens its rack and says so', async ({
  page,
  request,
}) => {
  const first = await newPlan(request, unique('Add'))
  const room = await addRoom(request, first, unique('Room'))
  const eq = await addSwitch(request, first, room.rackId, unique('SW'), 1)
  await record(request, first)
  const second = await newPlan(request, unique('Remove'))
  await command(request, second, {
    type: 'delete_equipment',
    target: { id: eq },
  })
  await record(request, second)
  await page.goto(`/?view=physical&eq=${eq}&rack=${room.rackId}`)
  await expect(explorer(page)).toHaveAttribute('data-physical-level', 'rack')
  await expect(explorer(page)).toHaveAttribute(
    'data-location',
    new RegExp(`rack:${room.rackId}`),
  )
  await expect(status(page)).toContainText('is not in Installed')
})
