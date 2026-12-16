import { expect, test } from './fixtures'
import {
  addActiveDevices,
  chooseMore,
  findAggBb,
  fitted,
  openEquipmentPage,
  openRackInPhysical,
  selectEquipment,
  traceRoutes,
} from './helpers'
import { addBox, boxAdd, libraryEntry, openLibrary } from './add-box'
import { createModel, modelInput } from './models-api'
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
    'SRV-09',
    'SRV-04',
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
  // EDGE-22 is on Network B; the helper's SRV-04 takes its port 2, so port 3 is
  // free; RTR-01's second port is free.
  await command(request, id, {
    type: 'add_cable',
    cable: { a: 'edge-22:p3', b: `${added.router}:p2` },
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
  // Defect 5: the name comes first and keeps a width; the tag gives way, inside the card.
  const box = (await rtr.boundingBox())!
  const name = (await rtr.locator('.hcard-name').boundingBox())!
  const tag = (await rtr.locator('.hcard-tag').boundingBox())!
  expect(name.width).toBeGreaterThan(20)
  expect(name.x).toBeLessThan(tag.x)
  expect(tag.x + tag.width).toBeLessThanOrEqual(box.x + box.width)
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
  // R5: on its own page the label strip says the type and count, its right the side.
  await expect(
    plate.locator('.plate-name .plate-piece').last(),
  ).toHaveAttribute('data-name', /· 1 converter$/)
  await expect(plate.locator('.plate-meta')).toHaveAttribute(
    'data-meta',
    'Front · copper',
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
    'Rear · fiber',
  )
})

test('AD-06 add a router in Networks A and B and a server on a free half through the add box; both are in Changes and in the rack', async ({
  page,
  request,
}) => {
  const isr = await createModel(request, {
    ...modelInput(unique('ISR')),
    deviceType: 'router',
  })
  const r250 = await createModel(request, {
    ...modelInput(unique('R250'), 'Dell'),
    deviceType: 'server',
  })
  const id = await newPlan(request, unique('Add devices'))
  await page.goto(`/?plan=${id}`)
  await fitted(page)
  await openRackInPhysical(page, 'Main Campus', 'Building A', 'Rack A03')

  // The router: pick the model, click a free unit, tick both networks.
  await openLibrary(page)
  await expect(libraryEntry(page, isr.name)).toContainText('Router')
  await libraryEntry(page, isr.name).click()
  await page.getByTestId('rack-slot-rack-a03-6').click()
  const box = addBox(page)
  await expect(box).toBeVisible()
  const networks = box.getByRole('group', {
    name: 'Networks (at least one, all equal)',
  })
  await networks.getByLabel('Network A').uncheck()
  await boxAdd(page).click()
  await expect(box.getByRole('alert')).toContainText(
    'Tick at least one network.',
  )
  await networks.getByLabel('Network A').check()
  await networks.getByLabel('Network B').check()
  await box.getByLabel('Name').fill('RTR-02')
  await boxAdd(page).click()
  await expect(box).toHaveCount(0)

  // A server on the left half of U5 with Half width, then one on the free right half.
  await openLibrary(page)
  await libraryEntry(page, r250.name).click()
  await page.getByTestId('rack-slot-rack-a03-5').click()
  await expect(box).toBeVisible()
  await box.getByRole('button', { name: 'Half width' }).click()
  await expect(box.getByRole('button', { name: 'Left' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await box.getByLabel('Name').fill('SRV-10')
  await boxAdd(page).click()
  await expect(box).toHaveCount(0)

  await page.getByTestId('rack-half-rack-a03-5-right').click()
  await expect(box).toBeVisible()
  await expect(box.getByRole('button', { name: 'Half width' })).toBeDisabled()
  await expect(box.getByTestId('add-box-half-hint')).toHaveText(
    'The other half holds SRV-10.',
  )
  // The pick was used by the first box, so this one asks what to add.
  await box.getByLabel('What to add').selectOption(`model:${r250.id}`)
  await box.getByLabel('Name').fill('SRV-11')
  await boxAdd(page).click()
  await expect(box).toHaveCount(0)

  // Nothing picked: a Lancast on the left of U4 first, then let the pick go.
  await openLibrary(page)
  await libraryEntry(page, 'Lancast').click()
  await page.getByTestId('rack-slot-rack-a03-4').click()
  await box.getByRole('button', { name: 'Half width' }).click()
  await box.getByLabel('Name').fill('LC-10')
  await boxAdd(page).click()
  await expect(box).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('pick-note')).toHaveCount(0)

  // A click on the free right half now lets the box ask what to add.
  await page.getByTestId('rack-half-rack-a03-4-right').click()
  await expect(box).toBeVisible()
  await box.getByLabel('What to add').selectOption(`model:${r250.id}`)
  await box.getByLabel('Name').fill('SRV-12')
  await boxAdd(page).click()
  await expect(box).toHaveCount(0)

  const plan = await getPlan(request, id)
  const by = (name: string) =>
    plan.equipment.find((e: { name: string }) => e.name === name)
  expect(by('RTR-02')).toMatchObject({ deviceType: 'router', unit: 6 })
  expect(plan.equipmentNetworks).toEqual([
    { equipmentId: by('RTR-02').id, networkId: 'net-b' },
  ])
  expect(by('SRV-10')).toMatchObject({
    deviceType: 'server',
    unit: 5,
    half: 'left',
  })
  expect(by('SRV-11')).toMatchObject({
    deviceType: 'server',
    unit: 5,
    half: 'right',
  })
  expect(by('SRV-12')).toMatchObject({
    deviceType: 'server',
    unit: 4,
    half: 'right',
  })
  expect(by('LC-10')).toMatchObject({ unit: 4, half: 'left' })

  const unit5 = page.getByTestId('rack-slot-rack-a03-5')
  await expect(unit5).toHaveAttribute('data-shared', 'true')
  await expect(unit5.locator('.rack-block')).toHaveCount(2)
  await expect(page.locator('.rack-block', { hasText: 'RTR-02' })).toBeVisible()

  await page.getByRole('button', { name: /^Changes/ }).click()
  const lines = page.getByTestId('change-line')
  await expect(lines.filter({ hasText: 'RTR-02' })).toHaveCount(1)
  await expect(lines.filter({ hasText: 'SRV-10' })).toHaveCount(1)
  await expect(lines.filter({ hasText: 'SRV-11' })).toHaveCount(1)
  await expect(lines.filter({ hasText: 'SRV-12' })).toHaveCount(1)
  await expect(
    page.getByTestId('rack-slot-rack-a03-4').locator('.rack-block'),
  ).toHaveCount(2)
})

// Find AGG / BB from SRV-01 needs the backend's reached_device (2b Part 2, Task 2).
test('AD-07 a server’s way up names its switch; Show on map selects that switch; Find AGG / BB stops there and opens its trace', async ({
  page,
  request,
}) => {
  const id = await newPlan(request, unique('Active'))
  await addActiveDevices(request, id)
  await page.goto(`/?plan=${id}`)
  await fitted(page)

  // The card: the switch port it is cabled to, then that switch's way up.
  // Explore chooses SRV-01 itself (its card), and selects nothing on the tree.
  await selectEquipment(page, 'SRV-01')
  await expect(page.locator('.dock-head h2')).toHaveText('SRV-01')
  await expect(
    page.locator('[data-card-switch="edge-17"][data-selected="true"]'),
  ).toHaveCount(0)
  const way = page.getByTestId('inspector-way-up')
  await expect(way).toContainText(/Connected to EDGE-17 port \d+/)
  await expect(way).toContainText("then EDGE-17's way up: ")

  // Show on map selects EDGE-17 (a server is on no tree).
  await page.getByRole('button', { name: 'Show on map: SRV-01' }).click()
  await expect(page.locator('[data-view="hierarchy"]')).toBeVisible()
  await expect(page.locator('[data-card-switch="edge-17"]')).toHaveAttribute(
    'data-selected',
    'true',
  )

  // An uncabled server stays where it is and says why in the status line.
  await selectEquipment(page, 'SRV-09')
  await expect(page.getByTestId('inspector-way-up')).toHaveText(
    'Not cabled: a Problem in the Inventory',
  )
  await page.getByRole('button', { name: 'Show on map: SRV-09' }).click()
  await expect(page.locator('.status-line')).toContainText(
    "SRV-09 is not cabled, so it is on no network's tree.",
  )
  // Its card stays (the owner's call 4).
  await expect(page.locator('.dock-head h2')).toHaveText('SRV-09')
  await expect(page.getByTestId('inspector-card')).toBeVisible()

  // Find AGG / BB from SRV-01 stops at EDGE-17, then opens EDGE-17's own trace.
  await findAggBb(page, 'SRV-01')
  const list = page.getByTestId('trace-list')
  await expect(list.getByTestId('trace-reached')).toContainText(
    /Reaches EDGE-17 port \d+ \(a switch\)\. A server stops at the first active device\./,
  )
  await list.getByRole('button', { name: "Open EDGE-17's trace" }).click()
  await expect(traceRoutes(page).filter({ hasText: 'AGG-03' })).not.toHaveCount(
    0,
  )
  await expect(list.getByTestId('trace-reached')).toHaveCount(0)
})

test('AD-08 Networks… on RTR-01: untick Network B, tick Network C, Change networks; the tree of Network C has RTR-01 at the top', async ({
  page,
  request,
}) => {
  const netC = `Network C ${unique('AD08')}`
  const made = await request.post('/api/networks', { data: { name: netC } })
  expect(made.status()).toBe(201)
  const netCId = (await made.json()).id as string
  const id = await newPlan(request, unique('Active'))
  try {
    const added = await addActiveDevices(request, id)
    await page.goto(`/?plan=${id}`)
    await fitted(page)
    await openEquipmentPage(page, 'RTR-01')
    await chooseMore(page, 'Networks…')

    const form = page.getByRole('form', { name: 'Networks of RTR-01' })
    await expect(form).toBeVisible()
    await expect(form).toContainText(
      "Router RTR-01 is on the tree of each network ticked, at the top. It keeps the router's ports and cables, and goes into this plan's Changes.",
    )
    await expect(form).toContainText(
      'To make it another kind of device, delete it and add it again.',
    )
    const ticks = form.getByRole('group', {
      name: 'Networks (at least one, all equal)',
    })
    const save = form.getByRole('button', { name: 'Change networks' })
    // Unchanged ticks: nothing to save.
    await expect(ticks.getByLabel('Network A')).toBeChecked()
    await expect(ticks.getByLabel('Network B')).toBeChecked()
    await expect(save).toBeDisabled()
    // Nothing ticked: the error, and nothing to save.
    await ticks.getByLabel('Network A').uncheck()
    await ticks.getByLabel('Network B').uncheck()
    await expect(form.getByRole('alert')).toContainText(
      'Tick at least one network.',
    )
    await expect(save).toBeDisabled()
    await ticks.getByLabel('Network A').check()
    await ticks.getByLabel(netC).check()
    await save.click()
    await expect(form).toHaveCount(0)

    // RTR-01 is added by this draft, so its addition carries the networks
    // (no networkChanges entry, so no "Changed networks:" line).
    const plan = await getPlan(request, id)
    expect(
      plan.equipment.find((e: { id: string }) => e.id === added.router),
    ).toMatchObject({ networkId: 'net-a' })
    expect(plan.equipmentNetworks).toEqual([
      { equipmentId: added.router, networkId: netCId },
    ])
    expect(plan.networkChanges ?? []).toEqual([])

    // The tree of Network C has RTR-01 at the top.
    await page.getByRole('button', { name: 'Conceptual', exact: true }).click()
    await page
      .getByRole('combobox', { name: 'Show network' })
      .selectOption({ label: netC })
    const root = page.locator('[data-view="hierarchy"]')
    await expect(root).toHaveAttribute('data-network', netCId)
    await expect(
      page.locator(`[data-card-key="${added.router}"]`),
    ).toContainText('RTR-01')
  } finally {
    // Network C can be removed only once no draft uses it.
    await request.delete(`/api/plans/${id}`)
    await request.delete(`/api/networks/${netCId}`)
  }
})

test('AD-09 SRV-09 dragged onto U10’s free right half lands beside SRV-04; SRV-02 moves onto U9’s left half through Move to another rack… with Half width', async ({
  page,
  request,
}) => {
  const id = await newPlan(request, unique('Active'))
  const added = await addActiveDevices(request, id)
  await page.goto(`/?plan=${id}`)
  await fitted(page)
  await openRackInPhysical(page, 'Main Campus', 'Building A', 'Rack A03')
  const block = (equipmentId: string) =>
    page.locator(`.rack-block[data-equipment-id="${equipmentId}"]`)

  // A 2U device over a free half (M5d part 5): its full-width footprint U10–11 is red, U10 taken
  // by SRV-04; let go there, nothing is sent and nothing moves.
  await block('ups-a03').hover()
  await page.mouse.down()
  const freeHalf = (await page
    .getByTestId('rack-half-rack-a03-10-right')
    .boundingBox())!
  await page.mouse.move(
    freeHalf.x + freeHalf.width / 2,
    freeHalf.y + freeHalf.height / 2,
    { steps: 10 },
  )
  const footprint = page.getByTestId('drop-footprint')
  await expect(footprint).toHaveAttribute('data-fits', 'false')
  await expect(footprint).toHaveAttribute('data-units', '10 11')
  await expect(page.getByTestId('drop-footprint-why')).toHaveText(
    'U10 is taken by SRV-04',
  )
  await page.mouse.up()
  await expect(footprint).toHaveCount(0)
  await expect(
    page
      .getByRole('alert')
      .filter({ hasText: 'only a 1U device can be on half a unit' }),
  ).toHaveCount(0)
  expect((await getPlan(request, id)).placements ?? []).toEqual([])
  await expect(block('ups-a03')).toHaveAttribute('data-unit', '1')

  // The drag: SRV-09 (full width at U9) onto U10's free right half.
  await block(added.srv09).dragTo(
    page.getByTestId('rack-half-rack-a03-10-right'),
  )
  const unit10 = page.getByTestId('rack-slot-rack-a03-10')
  await expect(unit10).toHaveAttribute('data-shared', 'true')
  await expect(
    unit10.locator(`.rack-block[data-equipment-id="${added.srv04}"]`),
  ).toHaveAttribute('data-half', 'left')
  await expect(
    unit10.locator(`.rack-block[data-equipment-id="${added.srv09}"]`),
  ).toHaveAttribute('data-half', 'right')
  await expect(page.getByTestId('rack-slot-rack-a03-9')).toHaveClass(/\bfree\b/)
  // Added by this draft: the move changes its addition (no placement entry).
  await expect
    .poll(async () =>
      (await getPlan(request, id)).equipment.find(
        (e: { id: string }) => e.id === added.srv09,
      ),
    )
    .toMatchObject({ rackId: 'rack-a03', unit: 10, half: 'right' })

  // The form: SRV-02 (full width at U6) onto U9's left half.
  await openEquipmentPage(page, 'SRV-02')
  await chooseMore(page, 'Move to another rack…')
  const box = page.getByTestId('move-equipment')
  await expect(box).toContainText(
    'Now: Main Campus › Building A › Rack A03 · U6. It keeps its cables.',
  )
  await expect(box).toContainText('Full width: only free units are listed.')
  await expect(box.getByLabel('Unit', { exact: true })).toBeVisible()
  const halfWidth = box.getByRole('button', { name: 'Half width' })
  await expect(halfWidth).toHaveAttribute('aria-pressed', 'false')
  await halfWidth.click()
  await expect(halfWidth).toHaveAttribute('aria-pressed', 'true')
  await expect(box).toContainText('Only free halves are listed.')
  await expect(box.getByLabel('Unit', { exact: true })).toHaveCount(0)
  const to = box.getByLabel('To', { exact: true })
  // U9 is wholly free now, U10 holds SRV-04 and SRV-09.
  await expect(to.locator('option', { hasText: 'U10' })).toHaveCount(0)
  await to.selectOption({ label: 'U9 left half' })
  await box.getByRole('button', { name: 'Move', exact: true }).click()
  await expect(box).toHaveCount(0)
  // Added by this draft: the move changes its addition (no placement entry).
  await expect
    .poll(async () =>
      (await getPlan(request, id)).equipment.find(
        (e: { id: string }) => e.id === added.srv02,
      ),
    )
    .toMatchObject({ rackId: 'rack-a03', unit: 9, half: 'left' })

  // The rack: SRV-02 on U9's left half, and the heading counts the free right half as half a unit.
  await openRackInPhysical(page, 'Main Campus', 'Building A', 'Rack A03')
  const unit9 = page.getByTestId('rack-slot-rack-a03-9')
  await expect(unit9).toHaveAttribute('data-shared', 'true')
  await expect(
    unit9.locator(`.rack-block[data-equipment-id="${added.srv02}"]`),
  ).toHaveAttribute('data-half', 'left')
  await expect(page.getByTestId('rack-half-rack-a03-9-right')).toBeVisible()
  // R6: the facts strip, used then free.
  await expect(page.getByTestId('rack-fill').locator('dd').nth(1)).toHaveText(
    '10.5U',
  )
  await expect(page.getByTestId('rack-fill').locator('dd').nth(2)).toHaveText(
    '1.5U',
  )
})

test('AD-11 Problems lists SRV-09 not cabled and SRV-04 in another network; deleting EDGE-17 names SRV-01; What it is is edited', async ({
  page,
  request,
}) => {
  const id = await newPlan(request, unique('Active'))
  await addActiveDevices(request, id)
  await page.goto(`/?plan=${id}`)
  await fitted(page)
  const inventory = async () => {
    await page
      .getByRole('group', { name: 'View' })
      .getByRole('button', { name: 'Inventory', exact: true })
      .click()
    await expect(page.locator('[data-inventory-list]')).toBeVisible()
  }
  const chooseList = async (name: string, list: string) => {
    await page
      .getByRole('navigation', { name: 'Inventory lists' })
      .getByRole('button', { name: new RegExp(`^${name}`) })
      .click()
    await expect(page.locator('[data-inventory-list]')).toHaveAttribute(
      'data-inventory-list',
      list,
    )
  }
  const table = page.getByRole('table')
  const row = (name: string) =>
    table.getByRole('row', { name: new RegExp(`(^|\\s)${name}(\\s|$)`) })

  // Problems: SRV-09 has no cable; SRV-04 is cabled into EDGE-22 (Network B).
  await inventory()
  await chooseList('Problems', 'problems')
  // Each server also has the "no serial number" row: narrow by the problem.
  const notCabled = (name: string) =>
    table
      .getByRole('row')
      .filter({ hasText: 'Not cabled' })
      .filter({ hasText: name })
  await expect(notCabled('SRV-09')).toHaveCount(1)
  await expect(notCabled('SRV-09')).toContainText('Server SRV-09')
  const cabledInto = table
    .getByRole('row')
    .filter({ hasText: 'Cabled into' })
    .filter({ hasText: 'SRV-04' })
  await expect(cabledInto).toHaveCount(1)
  await expect(cabledInto).toContainText(
    'Cabled into EDGE-22, a Network B switch; SRV-04 is in Network A',
  )
  await expect(
    table
      .getByRole('row')
      .filter({ hasText: /Not cabled|Cabled into/ })
      .filter({ hasText: 'SRV-01' }),
  ).toHaveCount(0)

  // Deleting EDGE-17 leaves SRV-01 (cabled only to it) with no way up.
  await openEquipmentPage(page, 'EDGE-17')
  await chooseMore(page, 'Delete…')
  const confirm = page.getByRole('group', { name: 'Confirm delete' })
  await expect(confirm.getByTestId('cut-off-devices')).toHaveText(
    'Leaves 1 device with no way up: Server SRV-01.',
  )
  await page.keyboard.press('Escape')
  await expect(confirm).toHaveCount(0)

  // What it is of WLC-01 (an Other device), saved in the plan.
  await openEquipmentPage(page, 'WLC-01')
  const form = page.getByTestId('details-form')
  await page
    .getByTestId('equipment-bar')
    .getByRole('button', { name: 'Edit details' })
    .click()
  const what = form.getByLabel('What it is')
  await expect(what).toHaveValue('Wireless controller')
  await what.fill(' ')
  await form.getByRole('button', { name: 'Save in plan' }).click()
  await expect(form.getByRole('alert')).toContainText('What it is is required.')
  await what.fill('Access point controller')
  await form.getByRole('button', { name: 'Save in plan' }).click()
  await expect(form).toHaveCount(0)

  await inventory()
  await chooseList('Equipment', 'equipment')
  await expect(row('WLC-01')).toContainText('Access point controller')
})

test('AD-10 Duplicate… on SRV-04 ×1 puts SRV-05 on U10’s free right half; Changes reads it as a Server with its half', async ({
  page,
  request,
}) => {
  const id = await newPlan(request, unique('Active'))
  await addActiveDevices(request, id)
  await page.goto(`/?plan=${id}`)
  await fitted(page)
  await openRackInPhysical(page, 'Main Campus', 'Building A', 'Rack A03')
  await page.locator('.rack-block', { hasText: 'SRV-04' }).dblclick()
  await page.getByRole('button', { name: 'More actions' }).click()
  await page.getByRole('menuitem', { name: 'Duplicate…' }).click()
  const dup = page.getByRole('group', { name: 'Duplicate', exact: true })
  await expect(dup.getByLabel('Count')).toHaveValue('1')
  await expect(dup.getByLabel('Name of copy 1')).toHaveValue('SRV-05')
  // A server keeps its one network, which can still be changed.
  await expect(dup.getByLabel('Network', { exact: true })).toHaveValue('net-a')
  await expect(dup.getByTestId('copy-preview').locator('li')).toHaveText([
    /✓\s*1\s+· Rack A03 U10 right · Network A/,
  ])
  await dup.getByRole('button', { name: 'Duplicate 1' }).click()
  await expect(dup).toHaveCount(0)

  const plan = await getPlan(request, id)
  expect(
    plan.equipment.find((e: { name: string }) => e.name === 'SRV-05'),
  ).toMatchObject({
    deviceType: 'server',
    networkId: 'net-a',
    rackId: 'rack-a03',
    unit: 10,
    half: 'right',
  })
  await page.goto(`/?plan=${id}`)
  await fitted(page)
  await openRackInPhysical(page, 'Main Campus', 'Building A', 'Rack A03')
  await expect(
    page.getByTestId('rack-slot-rack-a03-10').locator('.rack-block'),
  ).toHaveCount(2)
  await page.getByRole('button', { name: /^Changes/ }).click()
  const line = page.getByTestId('change-line').filter({ hasText: 'SRV-05' })
  await expect(line).toHaveCount(1)
  await expect(line).toContainText(
    /SRV-05\s*·\s*Server\s*·\s*Rack A03 U10 right/,
  )
})

test('AD-12 a server’s suggested name skips the name a router took: after router EDGE-18 the box says EDGE-19', async ({
  page,
  request,
}) => {
  const r250 = await createModel(request, {
    ...modelInput(unique('R250'), 'Dell'),
    deviceType: 'server',
  })
  const id = await newPlan(request, unique('Names'))
  // A router (a backbone device) named after Building A's access switches.
  await command(request, id, {
    type: 'add_equipment',
    equipment: {
      rackId: 'rack-a03',
      height: 1,
      name: 'EDGE-18',
      kind: 'switch',
      deviceType: 'router',
      networkIds: ['net-a'],
      unit: 3,
      portCount: 4,
    },
  })
  await page.goto(`/?plan=${id}`)
  await fitted(page)
  await openRackInPhysical(page, 'Main Campus', 'Building A', 'Rack A03')
  await openLibrary(page)
  await libraryEntry(page, r250.name).click()
  await page.getByTestId('rack-slot-rack-a03-6').click()
  const box = addBox(page)
  await expect(box).toBeVisible()
  // EDGE-17 is the node's last access name; EDGE-18 is the router's.
  await expect(box.getByLabel('Name')).toHaveValue('EDGE-19')
})
