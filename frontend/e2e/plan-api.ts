import { expect, type APIRequestContext } from '@playwright/test'
import { APP_HEADERS } from './fixtures'

/** Draft setup straight through the API, on whatever installed revision the server has now. */
export async function installedRevision(request: APIRequestContext) {
  return (await (await request.get('/api/topology?context=installed')).json())
    .revision as string
}

export async function newPlan(request: APIRequestContext, name: string) {
  const response = await request.post('/api/plans', {
    headers: APP_HEADERS,
    data: { name, expectedBaseRevision: await installedRevision(request) },
  })
  expect(response.status()).toBe(201)
  return (await response.json()).id as string
}

export const getPlan = async (request: APIRequestContext, id: string) =>
  (await request.get(`/api/plans/${id}`)).json()

/** Sends one command with the draft's current revision; returns the saved plan. */
export async function command(
  request: APIRequestContext,
  planId: string,
  body: Record<string, unknown>,
) {
  const plan = await getPlan(request, planId)
  const response = await request.post(`/api/plans/${planId}/commands`, {
    headers: APP_HEADERS,
    data: { ...body, expectedRevision: plan.revision },
  })
  expect(response.status(), await response.text()).toBe(200)
  const saved = await response.json()
  return saved.plan ?? saved
}

export async function record(
  request: APIRequestContext,
  planId: string,
  note = 'Recorded through the API',
) {
  // Recorded by is the signed-in account (M7): no name is sent.
  const plan = await getPlan(request, planId)
  const response = await request.post(`/api/plans/${planId}/record`, {
    headers: APP_HEADERS,
    data: { expectedRevision: plan.revision, note },
  })
  expect(response.status(), await response.text()).toBe(200)
  return response.json()
}

/** A name no other spec uses. */
export const unique = (word: string) =>
  `${word} ${Math.random().toString(36).slice(2, 7).toUpperCase()}`

/** A site, node and 24U rack that only this draft knows; returns their IDs. */
export async function addRoom(
  request: APIRequestContext,
  planId: string,
  label: string,
) {
  const site = (
    await command(request, planId, {
      type: 'add_site',
      site: { name: `${label} Site` },
    })
  ).sites.at(-1)
  const node = (
    await command(request, planId, {
      type: 'add_node',
      node: { siteId: site.id, name: `${label} Hall` },
    })
  ).nodes.at(-1)
  const rack = (
    await command(request, planId, {
      type: 'add_rack',
      rack: { nodeId: node.id, name: `${label} R1`, units: 24 },
    })
  ).racks.at(-1)
  return {
    siteId: site.id as string,
    nodeId: node.id as string,
    rackId: rack.id as string,
  }
}

export async function addSwitch(
  request: APIRequestContext,
  planId: string,
  rackId: string,
  name: string,
  unit: number,
  portCount = 4,
) {
  const plan = await command(request, planId, {
    type: 'add_equipment',
    equipment: {
      name,
      kind: 'switch',
      role: 'access',
      networkId: 'net-a',
      rackId,
      unit,
      height: 1,
      portCount,
    },
  })
  return plan.equipment.find((e: { name: string }) => e.name === name)
    .id as string
}

// Recording specs on one lane share its Installed, in whatever order they run (and
// a retry runs again on what the first try recorded). So a spec that needs a unit
// of a fixture rack never names one: it asks `freeUnit`. The only fixed units are
// those a spec takes by hand in the UI; they are listed here and `freeUnit` never
// returns them.
const TAKEN_BY_HAND: Record<string, number[]> = {
  // RI-13 drags a 2U UPS onto U4–5, moves it to U6–7 and records it there.
  'rack-a03': [4, 5, 6, 7],
}

/**
 * The highest unit of a rack that Installed leaves free for a 1U device. It reads
 * Installed only, not the draft's own equipment, so call it once per draft. A new
 * recording spec should prefer a rack of its own (`addRoom`) unless it needs a
 * fixture rack: Rack A03 has only U10, U9 and U3 left to give.
 */
export async function freeUnit(request: APIRequestContext, rackId: string) {
  const installed = await (
    await request.get('/api/topology?context=installed')
  ).json()
  const rack = installed.racks.find((r: { id: string }) => r.id === rackId)
  expect(rack, `no rack ${rackId} on Installed`).toBeTruthy()
  const taken = new Set(TAKEN_BY_HAND[rackId] ?? [])
  for (const e of installed.equipment as {
    rackId: string
    unit: number
    height: number
  }[])
    if (e.rackId === rackId)
      for (let u = e.unit; u < e.unit + e.height; u++) taken.add(u)
  for (let unit = rack.units as number; unit >= 1; unit--)
    if (!taken.has(unit)) return unit
  throw new Error(
    `no free unit left in ${rackId} (outside TAKEN_BY_HAND in plan-api.ts)`,
  )
}

/**
 * A stale draft: it adds a switch to a rack recorded for it alone, then another
 * draft takes the same unit and is recorded first, so this one no longer fits.
 * Returns the stale draft's ID.
 */
export async function staleDraft(request: APIRequestContext) {
  const label = unique('STALE')
  const setup = await newPlan(request, `${label} room`)
  const room = await addRoom(request, setup, label)
  await record(request, setup)
  const id = await newPlan(request, label)
  await addSwitch(request, id, room.rackId, unique('SW'), 1)
  const other = await newPlan(request, unique('OTHER'))
  await addSwitch(request, other, room.rackId, unique('SW2'), 1)
  await record(request, other)
  return id
}

/** A draft with HDF-BIG (32 rows) in Rack SM01. */
export async function planWith32RowHdf(request: APIRequestContext) {
  const created = await request.post('/api/plans', {
    headers: APP_HEADERS,
    data: { name: 'Big HDF', expectedBaseRevision: 'acceptance-1' },
  })
  const id = (await created.json()).id as string
  const added = await request.post(`/api/plans/${id}/commands`, {
    headers: APP_HEADERS,
    data: {
      type: 'add_hdf',
      expectedRevision: '1',
      hdf: {
        name: 'HDF-BIG',
        rackId: 'rack-sm01',
        unit: 7,
        height: 3,
        rows: 32,
      },
    },
  })
  expect(added.status()).toBe(200)
  return id
}
