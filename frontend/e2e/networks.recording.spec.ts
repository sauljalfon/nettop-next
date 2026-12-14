// Records a plan (an installed router), which makes every other draft stale, so
// it runs in the "recording" project, after all other specs. It builds its own
// drafts on the revision it finds and only touches what it made itself.
import { expect, test, type APIRequestContext } from './fixtures'
import { chooseMore, fitted, openEquipmentPage } from './helpers'
import { addRoom, command, getPlan, newPlan, record, unique } from './plan-api'

/** The networks of one equipment in a topology response: its own, then its extras. */
async function networksOf(
  request: APIRequestContext,
  url: string,
  equipmentId: string,
) {
  const s = await (await request.get(url)).json()
  const own = s.equipment.find((e: { id: string }) => e.id === equipmentId)
    .networkId as string
  const extras = (s.equipmentNetworks ?? [])
    .filter((x: { equipmentId: string }) => x.equipmentId === equipmentId)
    .map((x: { networkId: string }) => x.networkId as string)
  return [own, ...extras].sort()
}

test('NETR-01 Networks… on an installed router: Changes lists "Changed networks:", the tree of Network C has it at the top, and Undo puts it back on A and B', async ({
  page,
  request,
}) => {
  // Network C stays: the recorded router uses it once this spec has run.
  const netC = `Network C ${unique('NETR')}`
  const made = await request.post('/api/networks', { data: { name: netC } })
  expect(made.status()).toBe(201)
  const netCId = (await made.json()).id as string

  // An installed router on Networks A and B, in a room of its own.
  const label = unique('RTR')
  const name = `RTR-${label.split(' ')[1]}`
  const setup = await newPlan(request, `Router ${label}`)
  const room = await addRoom(request, setup, label)
  const added = await command(request, setup, {
    type: 'add_equipment',
    equipment: {
      name,
      kind: 'switch',
      deviceType: 'router',
      networkIds: ['net-a', 'net-b'],
      rackId: room.rackId,
      unit: 1,
      height: 1,
      portCount: 4,
    },
  })
  const routerId = added.equipment.find(
    (e: { name: string }) => e.name === name,
  ).id as string
  await record(request, setup, 'An installed router for Networks…')
  expect(
    await networksOf(request, '/api/topology?context=installed', routerId),
  ).toEqual(['net-a', 'net-b'])

  const id = await newPlan(request, unique('Networks'))
  try {
    await page.goto(`/?plan=${id}`)
    await fitted(page)
    await openEquipmentPage(page, name)
    await chooseMore(page, 'Networks…')
    const form = page.getByRole('form', { name: `Networks of ${name}` })
    await expect(form).toBeVisible()
    const ticks = form.getByRole('group', {
      name: 'Networks (at least one, all equal)',
    })
    await ticks.getByLabel('Network B').uncheck()
    await ticks.getByLabel(netC).check()
    await form.getByRole('button', { name: 'Change networks' }).click()
    await expect(form).toHaveCount(0)

    const plan = await getPlan(request, id)
    expect(plan.networkChanges).toEqual([
      { equipmentId: routerId, networkIds: ['net-a', netCId] },
    ])

    // Changes: one line under Details changed.
    await page.getByRole('button', { name: /^Changes/ }).click()
    const drawer = page.getByRole('complementary', { name: 'Changes & plans' })
    await expect(drawer).toBeVisible()
    const line = drawer.locator(
      `[data-testid="change-line"][data-key="set_networks:${routerId}"]`,
    )
    await expect(line).toHaveText(
      new RegExp(`^Changed networks: ${name}, Network A, ${netC}`),
    )
    await expect(
      drawer
        .locator('[data-testid="change-group"][data-group="Details changed"]')
        .locator(`[data-key="set_networks:${routerId}"]`),
    ).toHaveCount(1)

    // The tree of Network C has the router at the top.
    await page.getByRole('button', { name: 'Conceptual', exact: true }).click()
    await page
      .getByRole('combobox', { name: 'Show network' })
      .selectOption({ label: netC })
    const root = page.locator('[data-view="hierarchy"]')
    await expect(root).toHaveAttribute('data-network', netCId)
    await expect(page.locator(`[data-card-key="${routerId}"]`)).toContainText(
      name,
    )

    // Undo the change: the line goes, and the router is back on A and B.
    if (!(await drawer.count()))
      await page.getByRole('button', { name: /^Changes/ }).click()
    await drawer
      .getByRole('button', {
        name: `Undo: Changed networks: ${name}, Network A, ${netC}`,
      })
      .click()
    await expect(line).toHaveCount(0)
    expect((await getPlan(request, id)).networkChanges ?? []).toEqual([])
    expect(
      await networksOf(
        request,
        `/api/topology?context=planned&planId=${id}`,
        routerId,
      ),
    ).toEqual(['net-a', 'net-b'])
  } finally {
    await request.delete(`/api/plans/${id}`)
  }
})
