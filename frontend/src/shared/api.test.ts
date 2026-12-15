import { afterEach, expect, it, vi } from 'vitest'
import { QueryClient } from '@tanstack/react-query'
import {
  getHealth,
  getSnapshot,
  trace,
  sendPlanCommand,
  recordPlan,
  rebasePlan,
  removeChange,
  checkPlan,
  sendBatch,
  recordedPlansFor,
  APIError,
  createNetwork,
  createSwitchModel,
  deleteSwitchModel,
  deletePlan,
  switchModels,
  updateSwitchModel,
  fixInstalled,
  fixInstalledMany,
  getChangeLog,
  getSiteLayout,
  updateNetwork,
  networkUsage,
  deleteNetwork,
  resetSiteLayout,
  saveNodePosition,
} from './api'
import * as client from './api'

afterEach(() => vi.unstubAllGlobals())

it('pins planned reads and traces to an explicit plan and topology revision', async () => {
  const fetchMock = vi
    .fn()
    .mockResolvedValue({ ok: true, json: async () => ({}) })
  vi.stubGlobal('fetch', fetchMock)
  await getSnapshot('planned', undefined, 'plan-123')
  expect(fetchMock.mock.calls[0][0]).toBe(
    '/api/topology?context=planned&planId=plan-123',
  )
  await trace(
    'planned',
    { mode: 'distribution', device: 'edge-01' },
    'plan-123',
    'base/plan-123@2',
  )
  expect(fetchMock.mock.calls[1][0]).toContain(
    'expectedRevision=base%2Fplan-123%402',
  )
})

it('exposes conflicts without retrying or changing the expected revision', async () => {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: false,
    status: 409,
    json: async () => ({ error: 'Draft changed' }),
  })
  vi.stubGlobal('fetch', fetchMock)
  const command = {
    type: 'add_cable' as const,
    expectedRevision: '2',
    cable: { a: 'a', b: 'b' },
  }
  await expect(sendPlanCommand('p', command)).rejects.toMatchObject({
    status: 409,
    message: 'Draft changed',
  })
  expect(fetchMock).toHaveBeenCalledTimes(1)
  expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual(command)
  expect(new APIError(409, 'conflict')).toBeInstanceOf(Error)
})

it('sends add_hdf with rows and rack height as independent fields', async () => {
  const fetchMock = vi
    .fn()
    .mockResolvedValue({ ok: true, json: async () => ({ subpanels: [] }) })
  vi.stubGlobal('fetch', fetchMock)
  const command = {
    type: 'add_hdf' as const,
    expectedRevision: '1',
    hdf: { name: 'HDF-NEW', rackId: 'rack-03', unit: 3, height: 3, rows: 4 },
  }
  const plan = await sendPlanCommand('p', command)
  expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual(command)
  expect(plan.subpanels).toEqual([])
})

it('PHY-14 client: reads a site layout and saves one node position by IDs', async () => {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ siteId: 's/1', positions: [] }),
  })
  vi.stubGlobal('fetch', fetchMock)
  await getSiteLayout('s/1')
  expect(fetchMock.mock.calls[0][0]).toBe('/api/sites/s%2F1/layout')
  await saveNodePosition('s/1', 'n 2', { x: 1.5, y: -2 })
  const [url, init] = fetchMock.mock.calls[1]
  expect(url).toBe('/api/sites/s%2F1/layout/nodes/n%202')
  expect(init.method).toBe('PUT')
  expect(JSON.parse(init.body)).toEqual({ x: 1.5, y: -2 })
})

it('PHY-17 client: reset sends DELETE and surfaces the server error', async () => {
  const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 204 })
  vi.stubGlobal('fetch', fetchMock)
  await resetSiteLayout('site-1')
  expect(fetchMock.mock.calls[0][0]).toBe('/api/sites/site-1/layout')
  expect(fetchMock.mock.calls[0][1].method).toBe('DELETE')
  fetchMock.mockResolvedValue({
    ok: false,
    status: 404,
    json: async () => ({ error: 'Site not found' }),
  })
  await expect(resetSiteLayout('gone')).rejects.toMatchObject({
    status: 404,
    message: 'Site not found',
  })
})

it('HI-11 client: has no map-layout calls (the hierarchy is computed, never saved)', () => {
  expect(
    Object.keys(client).filter((k) => /MapLayout|MapPosition/.test(k)),
  ).toEqual([])
  expect(client).not.toHaveProperty('getMapLayout')
  expect(client).not.toHaveProperty('saveMapPosition')
  expect(client).not.toHaveProperty('resetMapLayout')
})

it('NET-01/02/03 client: creates and renames networks and keeps the status on errors', async () => {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ id: 'network-x', name: 'C' }),
  })
  vi.stubGlobal('fetch', fetchMock)
  await createNetwork('C')
  expect(fetchMock.mock.calls[0][0]).toBe('/api/networks')
  expect(fetchMock.mock.calls[0][1].method).toBe('POST')
  expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ name: 'C' })
  await updateNetwork('net/a', { name: 'Campus' })
  expect(fetchMock.mock.calls[1][0]).toBe('/api/networks/net%2Fa')
  expect(fetchMock.mock.calls[1][1].method).toBe('PATCH')
  expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({
    name: 'Campus',
  })
  await updateNetwork('net-a', { color: '#abcdef' })
  expect(JSON.parse(fetchMock.mock.calls[2][1].body)).toEqual({
    color: '#abcdef',
  })
  await createNetwork('D', '#abcdef')
  expect(fetchMock.mock.calls[3][0]).toBe('/api/networks')
  expect(fetchMock.mock.calls[3][1].method).toBe('POST')
  expect(JSON.parse(fetchMock.mock.calls[3][1].body)).toEqual({
    name: 'D',
    color: '#abcdef',
  })
  fetchMock.mockResolvedValue({
    ok: false,
    status: 409,
    json: async () => ({ error: 'duplicate name' }),
  })
  await expect(createNetwork('Network A')).rejects.toMatchObject({
    status: 409,
    message: 'duplicate name',
  })
})

it('ED-06 client: sends the new container and delete commands unchanged', async () => {
  const fetchMock = vi
    .fn()
    .mockResolvedValue({ ok: true, json: async () => ({ id: 'p' }) })
  vi.stubGlobal('fetch', fetchMock)
  const commands = [
    {
      type: 'add_site' as const,
      expectedRevision: '1',
      site: { name: 'Annex' },
    },
    {
      type: 'add_rack' as const,
      expectedRevision: '2',
      rack: { nodeId: 'n', name: 'R1', units: 24 },
    },
    {
      type: 'disconnect_cable' as const,
      expectedRevision: '3',
      target: { id: 'cable-a03' },
    },
  ]
  for (const c of commands) await sendPlanCommand('p', c)
  expect(fetchMock.mock.calls.map((call) => JSON.parse(call[1].body))).toEqual(
    commands,
  )
})

it('RC-01 client: records a plan with the expected revision and a note only (M7: Recorded by is the account)', async () => {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ plan: { id: 'p/1' }, installedRevision: 'rec-2' }),
  })
  vi.stubGlobal('fetch', fetchMock)
  const result = await recordPlan('p/1', '3', 'Installed on site')
  expect(fetchMock.mock.calls[0][0]).toBe('/api/plans/p%2F1/record')
  expect(fetchMock.mock.calls[0][1].method).toBe('POST')
  expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
    expectedRevision: '3',
    note: 'Installed on site',
  })
  expect(result.installedRevision).toBe('rec-2')
})

it('M7 client: the approval steps post their bodies with the header, and answer the plan', async () => {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ id: 'p/1', allowed: { withdraw: true } }),
  })
  vi.stubGlobal('fetch', fetchMock)
  const plan = await client.requestApproval('p/1', '3', 'Please look')
  await client.requestApproval('p/1', '3')
  await client.withdrawRequest('p/1')
  await client.sendBack('p/1', 'Label the ports')
  await client.takeOver('p/1')
  expect(plan.allowed?.withdraw).toBe(true)
  const calls = fetchMock.mock.calls.map(([url, init]) => [
    url,
    init.method,
    init.headers['X-Net-Top'],
    JSON.parse(init.body),
  ])
  expect(calls).toEqual([
    [
      '/api/plans/p%2F1/request',
      'POST',
      '1',
      { expectedRevision: '3', note: 'Please look' },
    ],
    ['/api/plans/p%2F1/request', 'POST', '1', { expectedRevision: '3' }],
    ['/api/plans/p%2F1/withdraw', 'POST', '1', {}],
    ['/api/plans/p%2F1/send-back', 'POST', '1', { note: 'Label the ports' }],
    ['/api/plans/p%2F1/take-over', 'POST', '1', {}],
  ])
})

it('RC-02 client: a stale record is an APIError with the server message', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue({
      ok: false,
      status: 409,
      json: async () => ({
        error: 'Installed changed since this draft; update the draft first',
      }),
    }),
  )
  await expect(recordPlan('p', '1', 'x')).rejects.toMatchObject({
    status: 409,
    message: 'Installed changed since this draft; update the draft first',
  })
})

it('RB-01 client: updates a draft with the expected revision only', async () => {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ id: 'p', revision: '2' }),
  })
  vi.stubGlobal('fetch', fetchMock)
  await rebasePlan('p', '1')
  expect(fetchMock.mock.calls[0][0]).toBe('/api/plans/p/rebase')
  expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
    expectedRevision: '1',
  })
})

it('RB-02 client: a conflicting update carries the conflict list on the error', async () => {
  const conflicts = [
    { change: 'place_equipment:panel-a', reason: 'unknown equipment panel-a' },
  ]
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue({
      ok: false,
      status: 409,
      json: async () => ({ error: '1 change(s) conflict', conflicts }),
    }),
  )
  const error = await rebasePlan('p', '1').catch((e) => e)
  expect(error).toBeInstanceOf(APIError)
  expect(error.status).toBe(409)
  expect(error.conflicts).toEqual(conflicts)
})

it('ED-12 client: remove_change goes to the commands endpoint and returns the removed keys', async () => {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({
      plan: { id: 'p', revision: '2' },
      removed: ['add_equipment:edge-18', 'add_cable:planned-cable-18'],
    }),
  })
  vi.stubGlobal('fetch', fetchMock)
  const result = await removeChange('p', '1', 'add_equipment:edge-18')
  expect(fetchMock.mock.calls[0][0]).toBe('/api/plans/p/commands')
  expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
    type: 'remove_change',
    expectedRevision: '1',
    change: { key: 'add_equipment:edge-18' },
  })
  expect(result.removed).toEqual([
    'add_equipment:edge-18',
    'add_cable:planned-cable-18',
  ])
})

it('ED-12 client: an unknown key is a 404 APIError', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue({
      ok: false,
      status: 404,
      json: async () => ({ error: 'this draft has no change "x:y"' }),
    }),
  )
  await expect(removeChange('p', '1', 'x:y')).rejects.toMatchObject({
    status: 404,
  })
})

it('RC-06 client: check posts nothing and returns stale and the conflicts', async () => {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({
      stale: true,
      conflicts: [{ change: 'place_equipment:panel-a', reason: 'unknown' }],
    }),
  })
  vi.stubGlobal('fetch', fetchMock)
  const result = await checkPlan('p/1')
  expect(fetchMock.mock.calls[0][0]).toBe('/api/plans/p%2F1/check')
  expect(fetchMock.mock.calls[0][1].method).toBe('POST')
  expect(fetchMock.mock.calls[0][1].body).toBeUndefined()
  expect(result.stale).toBe(true)
  expect(result.conflicts[0].change).toBe('place_equipment:panel-a')
})

it('RC-08 client: lists recorded plans for an object by its ID', async () => {
  const fetchMock = vi
    .fn()
    .mockResolvedValue({ ok: true, json: async () => [{ id: 'expansion' }] })
  vi.stubGlobal('fetch', fetchMock)
  const plans = await recordedPlansFor('edge/18')
  expect(fetchMock.mock.calls[0][0]).toBe('/api/plans?objectId=edge%2F18')
  expect(plans).toHaveLength(1)
})

it('BK-01 client: a batch goes to the commands endpoint with one revision and returns the IDs', async () => {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({
      plan: { id: 'p', revision: '4' },
      ids: ['cable-1', '', 'site-2'],
    }),
  })
  vi.stubGlobal('fetch', fetchMock)
  const result = await sendBatch('p/1', '3', [
    { type: 'add_cable', cable: { a: 'a:p1', b: 'b:p1' } },
    { type: 'delete_equipment', target: { id: 'panel-a' } },
    { type: 'add_site', site: { name: 'Depot' } },
  ])
  expect(fetchMock.mock.calls[0][0]).toBe('/api/plans/p%2F1/commands')
  expect(fetchMock.mock.calls[0][1].method).toBe('POST')
  expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
    type: 'batch',
    expectedRevision: '3',
    batch: {
      commands: [
        { type: 'add_cable', cable: { a: 'a:p1', b: 'b:p1' } },
        { type: 'delete_equipment', target: { id: 'panel-a' } },
        { type: 'add_site', site: { name: 'Depot' } },
      ],
    },
  })
  expect(result.ids).toEqual(['cable-1', '', 'site-2'])
})

it('BK-01 client: a failing command is a 422 APIError that names its position', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue({
      ok: false,
      status: 422,
      json: async () => ({
        error:
          'invalid plan command: command 7 (add_cable): HDF-02 · 2B/3 rear is already cabled (cable-a04)',
      }),
    }),
  )
  await expect(
    sendBatch('p', '1', [{ type: 'add_site', site: { name: 'X' } }]),
  ).rejects.toMatchObject({
    status: 422,
    message: expect.stringContaining('command 7 (add_cable)'),
  })
})

it('reads the health answer, with the environment the API reports', async () => {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({
      status: 'ok',
      storage: 'postgresql',
      environment: 'test',
    }),
  })
  vi.stubGlobal('fetch', fetchMock)
  expect(await getHealth()).toEqual({
    status: 'ok',
    storage: 'postgresql',
    environment: 'test',
  })
  expect(fetchMock.mock.calls[0][0]).toBe('/api/health')
})

it('FX client: a direct fix PATCHes the plural path with only name, details and note', async () => {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ changes: [{ id: 1, field: 'name' }] }),
  })
  vi.stubGlobal('fetch', fetchMock)
  const answer = await fixInstalled('endpoint', 'sw/1:p1', {
    name: 'Gi1/0/9',
    details: { state: 'faulty' },
    note: 'relabelled',
  })
  const [url, init] = fetchMock.mock.calls[0]
  expect(url).toBe('/api/installed/endpoints/sw%2F1%3Ap1')
  expect(init.method).toBe('PATCH')
  expect(JSON.parse(init.body)).toEqual({
    name: 'Gi1/0/9',
    details: { state: 'faulty' },
    note: 'relabelled',
  })
  expect(answer.changes).toHaveLength(1)
})

it('FX client: many direct fixes POST one request with the kinds as plural paths and the note', async () => {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ changes: [{ id: 1, field: 'model' }] }),
  })
  vi.stubGlobal('fetch', fetchMock)
  const answer = await fixInstalledMany(
    [
      { kind: 'equipment', id: 'sw/1', details: { model: 'C9300' } },
      { kind: 'link', id: 'cable-1', details: { status: 'inactive' } },
    ],
    'model audit',
  )
  const [url, init] = fetchMock.mock.calls[0]
  expect(url).toBe('/api/installed/fixes')
  expect(init.method).toBe('POST')
  expect(JSON.parse(init.body)).toEqual({
    fixes: [
      { kind: 'equipment', id: 'sw/1', details: { model: 'C9300' } },
      { kind: 'links', id: 'cable-1', details: { status: 'inactive' } },
    ],
    note: 'model audit',
  })
  expect(answer.changes).toHaveLength(1)
  await fixInstalledMany([{ kind: 'rack', id: 'r' }])
  expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({
    fixes: [{ kind: 'racks', id: 'r' }],
  })
})

it('FX client: history asks for one object by kind and ID', async () => {
  const fetchMock = vi
    .fn()
    .mockResolvedValue({ ok: true, json: async () => [] })
  vi.stubGlobal('fetch', fetchMock)
  await getChangeLog('rack', 'rack a03')
  expect(fetchMock.mock.calls[0][0]).toBe(
    '/api/change-log?entityKind=rack&entityId=rack%20a03',
  )
})

it('M5d client: history can ask for an equipment with its ports', async () => {
  const fetchMock = vi
    .fn()
    .mockResolvedValue({ ok: true, json: async () => [] })
  vi.stubGlobal('fetch', fetchMock)
  await getChangeLog('equipment', 'sw 1', undefined, { withPorts: true })
  expect(fetchMock.mock.calls[0][0]).toBe(
    '/api/change-log?entityKind=equipment&entityId=sw%201&withPorts=true',
  )
})

it('D51 client: lists, creates, updates and deletes device models', async () => {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    json: async () => [],
  })
  vi.stubGlobal('fetch', fetchMock)
  const input = {
    name: 'C9300-48P',
    manufacturer: 'Cisco',
    height: 1,
    portGroups: [{ count: 48, names: 'Gi1/0/{n}', start: 1 }],
  }
  await switchModels()
  expect(fetchMock.mock.calls[0][0]).toBe('/api/switch-models')
  await createSwitchModel(input)
  expect(fetchMock.mock.calls[1][0]).toBe('/api/switch-models')
  expect(fetchMock.mock.calls[1][1].method).toBe('POST')
  expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual(input)
  await updateSwitchModel('model/a', input)
  expect(fetchMock.mock.calls[2][0]).toBe('/api/switch-models/model%2Fa')
  expect(fetchMock.mock.calls[2][1].method).toBe('PUT')
  expect(JSON.parse(fetchMock.mock.calls[2][1].body)).toEqual(input)
  fetchMock.mockResolvedValue({ ok: true, status: 204 })
  await deleteSwitchModel('model/a')
  expect(fetchMock.mock.calls[3][0]).toBe('/api/switch-models/model%2Fa')
  expect(fetchMock.mock.calls[3][1].method).toBe('DELETE')
  fetchMock.mockResolvedValue({
    ok: false,
    status: 409,
    json: async () => ({ error: 'duplicate name' }),
  })
  await expect(createSwitchModel(input)).rejects.toMatchObject({
    status: 409,
    message: 'duplicate name',
  })
})

it('deletePlan sends DELETE and raises the server message', async () => {
  const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 204 })
  vi.stubGlobal('fetch', fetchMock)
  await deletePlan('plan/a')
  expect(fetchMock.mock.calls[0][0]).toBe('/api/plans/plan%2Fa')
  expect(fetchMock.mock.calls[0][1].method).toBe('DELETE')
  fetchMock.mockResolvedValue({
    ok: false,
    status: 409,
    json: async () => ({
      error: 'A recorded plan is history and is never deleted',
    }),
  })
  await expect(deletePlan('plan/a')).rejects.toMatchObject({
    status: 409,
    message: 'A recorded plan is history and is never deleted',
  })
})

it('C1 client: networkUsage and deleteNetwork use their URLs and methods, and a 409 carries the usage', async () => {
  const usage = {
    installed: 12,
    drafts: [{ planId: 'p1', name: 'Expansion', switches: 2 }],
  }
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce({ ok: true, json: async () => usage })
    .mockResolvedValueOnce({ ok: true, status: 204 })
  vi.stubGlobal('fetch', fetchMock)
  expect(await networkUsage('net/b')).toEqual(usage)
  expect(fetchMock.mock.calls[0][0]).toBe('/api/networks/net%2Fb/usage')
  expect(fetchMock.mock.calls[0][1]?.method).toBeUndefined()
  await deleteNetwork('net/b')
  expect(fetchMock.mock.calls[1][0]).toBe('/api/networks/net%2Fb')
  expect(fetchMock.mock.calls[1][1].method).toBe('DELETE')
  fetchMock.mockResolvedValueOnce({
    ok: false,
    status: 409,
    json: async () => ({
      error:
        'Network B is used by 12 switches and by 2 switches in the draft Expansion',
      usage,
    }),
  })
  const error = await deleteNetwork('net-b').catch((e) => e)
  expect(error).toBeInstanceOf(APIError)
  expect(error.status).toBe(409)
  expect(error.usage).toEqual(usage)
  expect(error.message).toContain('is used by 12 switches')
  fetchMock.mockResolvedValueOnce({
    ok: false,
    status: 404,
    json: async () => ({ error: 'Network not found' }),
  })
  const gone = await deleteNetwork('net-x').catch((e) => e)
  expect(gone.status).toBe(404)
  expect(gone.usage).toBeUndefined()
})

it('sends X-Net-Top: 1 on every call, reads and deletes too (the API refuses a change without it)', async () => {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    json: async () => ({}),
  })
  vi.stubGlobal('fetch', fetchMock)
  await getHealth()
  await createNetwork('C')
  await deletePlan('p')
  await deleteNetwork('n')
  await deleteSwitchModel('m')
  await resetSiteLayout('s')
  await client.saveNodeRackLayout('n', [])
  expect(fetchMock).toHaveBeenCalledTimes(7)
  for (const [, init] of fetchMock.mock.calls)
    expect(init.headers['X-Net-Top']).toBe('1')
  expect(fetchMock.mock.calls[1][1].headers['Content-Type']).toBe(
    'application/json',
  )
})

it('C2 client: reads and replaces a node rack layout by ID, then refreshes the read', async () => {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ nodeId: 'n/1', places: [] }),
  })
  vi.stubGlobal('fetch', fetchMock)
  await expect(client.getNodeRackLayout('n/1')).resolves.toEqual({
    nodeId: 'n/1',
    places: [],
  })
  expect(fetchMock.mock.calls[0][0]).toBe('/api/nodes/n%2F1/rack-layout')
  fetchMock.mockResolvedValue({ ok: true, status: 204 })
  const places = [{ rackId: 'rack-1', row: 1, col: 5 }]
  await client.saveNodeRackLayout('n/1', places)
  const [url, init] = fetchMock.mock.calls[1]
  expect(url).toBe('/api/nodes/n%2F1/rack-layout')
  expect(init.method).toBe('PUT')
  expect(JSON.parse(init.body)).toEqual({ nodeId: 'n/1', places })
  fetchMock.mockResolvedValue({
    ok: false,
    status: 422,
    json: async () => ({ error: 'two racks in row 1, column 5' }),
  })
  await expect(client.saveNodeRackLayout('n/1', places)).rejects.toMatchObject({
    status: 422,
    message: 'two racks in row 1, column 5',
  })

  const queries = new QueryClient()
  queries.setQueryData(client.nodeRackLayoutKey('n/1'), { places: [] })
  queries.setQueryData(client.nodeRackLayoutKey('n/2'), { places: [] })
  await client.rackLayoutSaved(queries, 'n/1')
  expect(
    queries.getQueryState(client.nodeRackLayoutKey('n/1'))?.isInvalidated,
  ).toBe(true)
  expect(
    queries.getQueryState(client.nodeRackLayoutKey('n/2'))?.isInvalidated,
  ).toBe(false)
})

it('M7: APIError keeps the server’s error, code and fields, from request and from the 204 calls', async () => {
  const refusal = {
    error:
      "Pat Planner's draft waits for approval. Only Pat Planner can change it now.",
    code: 'draft_waiting',
    fields: { owner: 'Pat Planner' },
  }
  const fetchMock = vi
    .fn()
    .mockResolvedValue({ ok: false, status: 403, json: async () => refusal })
  vi.stubGlobal('fetch', fetchMock)
  for (const call of [
    () => sendPlanCommand('p', { type: 'add_site' } as never),
    () => deletePlan('p'),
  ]) {
    const error = await call().catch((e) => e)
    expect(error).toBeInstanceOf(APIError)
    expect(error.status).toBe(403)
    expect(error.message).toBe(refusal.error)
    expect(error.code).toBe('draft_waiting')
    expect(error.fields).toEqual({ owner: 'Pat Planner' })
  }
})

it('M7: every refusal reaches the listener once (the session decides what a 401 or a 403 means)', async () => {
  const seen: client.APIError[] = []
  const stop = client.setRefusalListener((e) => seen.push(e))
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
      json: async () => ({ error: 'Sign in to go on.', code: 'signed_out' }),
    }),
  )
  await getHealth().catch(() => {})
  await deleteNetwork('n').catch(() => {})
  stop()
  await getHealth().catch(() => {})
  expect(seen.map((e) => [e.status, e.code])).toEqual([
    [401, 'signed_out'],
    [401, 'signed_out'],
  ])
})

it('M7: the session calls, and the background header on timer-driven reads', async () => {
  const session = {
    user: {
      id: 'u1',
      username: 'pat',
      displayName: 'Pat Planner',
      role: 'planner',
      mustChangePassword: false,
    },
    settings: {},
    can: ['plan', 'fix'],
  }
  const fetchMock = vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    json: async () => session,
  })
  vi.stubGlobal('fetch', fetchMock)
  await expect(client.signIn('pat', 'secret')).resolves.toEqual(session)
  let [url, init] = fetchMock.mock.calls[0]
  expect(url).toBe('/api/session')
  expect(init.method).toBe('POST')
  expect(JSON.parse(init.body)).toEqual({ username: 'pat', password: 'secret' })
  await client.getSession(true)
  ;[url, init] = fetchMock.mock.calls[1]
  expect(url).toBe('/api/session')
  expect(init.headers['X-Net-Top-Background']).toBe('1')
  await client.getSession()
  expect(fetchMock.mock.calls[2][1].headers['X-Net-Top-Background']).toBe(
    undefined,
  )
  await checkPlan('p', true)
  expect(fetchMock.mock.calls[3][1].headers['X-Net-Top-Background']).toBe('1')
  fetchMock.mockResolvedValue({ ok: true, status: 204 })
  await client.signOut()
  expect(fetchMock.mock.calls[4][1].method).toBe('DELETE')
  await client.changePassword('a new password!', 'the old one')
  ;[url, init] = fetchMock.mock.calls[5]
  expect(url).toBe('/api/session/password')
  expect(init.method).toBe('PUT')
  expect(JSON.parse(init.body)).toEqual({
    password: 'a new password!',
    current: 'the old one',
  })
  await client.changePassword('a new password!')
  expect(JSON.parse(fetchMock.mock.calls[6][1].body)).toEqual({
    password: 'a new password!',
  })
  fetchMock.mockResolvedValue({
    ok: true,
    status: 200,
    json: async () => ({ theme: 'dark' }),
  })
  await expect(client.saveSettings({ theme: 'dark' })).resolves.toEqual({
    theme: 'dark',
  })
  ;[url, init] = fetchMock.mock.calls[7]
  expect(url).toBe('/api/session/settings')
  expect(init.method).toBe('PUT')
  for (const [, i] of fetchMock.mock.calls)
    expect(i.headers['X-Net-Top']).toBe('1')
})

it('M7: a refusal of a request sent before the latest sign-in is marked stale', async () => {
  const seen: boolean[] = []
  const stop = client.setRefusalListener((_, stale) => seen.push(stale))
  let answer: (v: unknown) => void = () => {}
  vi.stubGlobal(
    'fetch',
    vi.fn(
      () =>
        new Promise((resolve) => {
          answer = resolve
        }),
    ),
  )
  const old = getHealth().catch(() => {})
  client.newEpoch()
  answer({ ok: false, status: 401, json: async () => ({ code: 'signed_out' }) })
  await old
  const fresh = getHealth().catch(() => {})
  answer({ ok: false, status: 401, json: async () => ({ code: 'signed_out' }) })
  await fresh
  stop()
  expect(seen).toEqual([true, false])
})

it('M7 Task 8: the users and audit calls, each with its method, body and the header', async () => {
  const fetchMock = vi
    .fn()
    .mockResolvedValue({ ok: true, status: 200, json: async () => ({}) })
  vi.stubGlobal('fetch', fetchMock)
  await client.getUsers()
  await client.createUser({
    username: 'noa.l',
    displayName: 'Noa Levi',
    role: 'viewer',
    password: 'twelve chars',
  })
  await client.updateUser('u/1', { role: 'planner' })
  await client.resetUserPassword('u/1', 'twelve chars')
  await client.getAudit(new URLSearchParams({ kind: 'fix', limit: '100' }))
  const calls = fetchMock.mock.calls.map(([url, init]) => ({
    url,
    method: init?.method ?? 'GET',
    body: init?.body,
    header: init?.headers?.['X-Net-Top'],
  }))
  expect(calls).toEqual([
    { url: '/api/users', method: 'GET', body: undefined, header: '1' },
    {
      url: '/api/users',
      method: 'POST',
      body: JSON.stringify({
        username: 'noa.l',
        displayName: 'Noa Levi',
        role: 'viewer',
        password: 'twelve chars',
      }),
      header: '1',
    },
    {
      url: '/api/users/u%2F1',
      method: 'PATCH',
      body: JSON.stringify({ role: 'planner' }),
      header: '1',
    },
    {
      url: '/api/users/u%2F1/password',
      method: 'POST',
      body: JSON.stringify({ password: 'twelve chars' }),
      header: '1',
    },
    {
      url: '/api/audit?kind=fix&limit=100',
      method: 'GET',
      body: undefined,
      header: '1',
    },
  ])
})

it('M7 Task 7: the plans refresh for Requested drafts is a background read', async () => {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    json: async () => [],
  })
  vi.stubGlobal('fetch', fetchMock)
  await client.getPlans(undefined, true)
  expect(fetchMock.mock.calls[0][0]).toBe('/api/plans')
  expect(fetchMock.mock.calls[0][1].headers['X-Net-Top-Background']).toBe('1')
  await client.getPlans()
  expect(fetchMock.mock.calls[1][1].headers['X-Net-Top-Background']).toBe(
    undefined,
  )
})

it('M7 Task 7: a refusal also reaches every hook (the plans refetch), and the hook stops', async () => {
  const seen: (string | undefined)[] = []
  const stop = client.addRefusalHook((e) => seen.push(e.code))
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue({
      ok: false,
      status: 403,
      json: async () => ({ error: 'x', code: 'draft_waiting' }),
    }),
  )
  await deleteNetwork('n').catch(() => {})
  stop()
  await deleteNetwork('n').catch(() => {})
  expect(seen).toEqual(['draft_waiting'])
})
