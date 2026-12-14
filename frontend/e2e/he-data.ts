// M5d 4c, the UI research: data shaped like the owner's, fictional. One site,
// one node and three racks with long Hebrew names (40+ characters), a 48-port
// switch, a 24-port switch, a 96-position HDF and a 24-port panel, cabled
// switch › panel › HDF › AGG-15 so the tree, the patching screen and the lists
// have content. Built in a plan through the API and recorded, in the lane's own
// schema; nothing in the acceptance fixture changes. Built once per lane: a
// second call finds it on Installed and returns the same IDs.
import { expect, type APIRequestContext } from '@playwright/test'
import { command, newPlan, record } from './plan-api'

export const HE = {
  site: 'קריית-המחקר-הצפונית-מתחם-המעבדות-והמשרדים-החדש',
  node: 'בניין-ההנדסה-קומת-מרתף-חדר-תקשורת-מרכזי-מספר-שתיים',
  racks: [
    'ארון-תקשורת-ראשי-שורה-ראשונה-מול-הכניסה-המזרחית',
    'ארון-תקשורת-משני-שורה-שנייה-ליד-לוח-החשמל-הראשי',
    'ארון-תקשורת-שלישי-שורה-שלישית-בפינה-הצפונית-מערבית',
  ],
  switch48: 'מתג-גישה-ארבעים-ושמונה-פורטים-קומת-מרתף-ארון-ראשון',
  switch24: 'מתג-גישה-עשרים-וארבעה-פורטים-ארון-משני-שורה-שנייה',
  hdf96: 'מסד-סיבים-ראשי-תשעים-ושש-נקודות-חיבור-לבניין-הסמוך',
  panel: 'לוח-ניתוב-נחושת-עשרים-וארבע-נקודות-ארון-ראשי-עליון',
} as const

export interface HebrewSite {
  site: string
  node: string
  rack: string
  switch48: string
  hdf96: string
  panel: string
  rack2: string
  switch24: string
}

interface Snapshot {
  sites: { id: string; name: string }[]
  nodes: { id: string; name: string }[]
  racks: { id: string; name: string }[]
  equipment: { id: string; name: string }[]
  endpoints: {
    id: string
    equipmentId: string
    label: string
    position?: number
    side?: string
  }[]
}

const byName = <T extends { id: string; name: string }>(
  list: T[],
  name: string,
) => list.find((x) => x.name === name)?.id

function found(s: Snapshot): HebrewSite | undefined {
  const ids = {
    site: byName(s.sites, HE.site),
    node: byName(s.nodes, HE.node),
    rack: byName(s.racks, HE.racks[0]),
    rack2: byName(s.racks, HE.racks[1]),
    switch48: byName(s.equipment, HE.switch48),
    switch24: byName(s.equipment, HE.switch24),
    hdf96: byName(s.equipment, HE.hdf96),
    panel: byName(s.equipment, HE.panel),
  }
  return Object.values(ids).every(Boolean) ? (ids as HebrewSite) : undefined
}

/**
 * The Hebrew-shaped site on Installed: built and recorded on the first call,
 * found on the next ones. Returns its IDs.
 */
export async function buildHebrewSite(
  request: APIRequestContext,
): Promise<HebrewSite> {
  const installed = (await (
    await request.get('/api/topology?context=installed')
  ).json()) as Snapshot
  const already = found(installed)
  if (already) return already

  const plan = await newPlan(request, 'תכנית-בדיקה-מבנה-ארוך-לצילומי-המסכים')
  const site = (
    await command(request, plan, { type: 'add_site', site: { name: HE.site } })
  ).sites.at(-1).id as string
  const node = (
    await command(request, plan, {
      type: 'add_node',
      node: { siteId: site, name: HE.node },
    })
  ).nodes.at(-1).id as string
  const racks: string[] = []
  for (const [i, name] of HE.racks.entries())
    racks.push(
      (
        await command(request, plan, {
          type: 'add_rack',
          rack: { nodeId: node, name, units: i === 0 ? 42 : 24 },
        })
      ).racks.at(-1).id as string,
    )
  const add = async (equipment: Record<string, unknown>) =>
    (
      await command(request, plan, { type: 'add_equipment', equipment })
    ).equipment.find((e: { name: string }) => e.name === equipment.name)
      .id as string
  const switch48 = await add({
    name: HE.switch48,
    kind: 'switch',
    role: 'access',
    networkId: 'net-a',
    rackId: racks[0],
    unit: 40,
    height: 1,
    portCount: 48,
  })
  const panel = await add({
    name: HE.panel,
    kind: 'panel',
    role: 'passive',
    rackId: racks[0],
    unit: 41,
    height: 1,
    portCount: 24,
  })
  const switch24 = await add({
    name: HE.switch24,
    kind: 'switch',
    role: 'access',
    networkId: 'net-a',
    rackId: racks[1],
    unit: 20,
    height: 1,
    portCount: 24,
  })
  const withHdf = await command(request, plan, {
    type: 'add_hdf',
    hdf: { name: HE.hdf96, rackId: racks[0], unit: 34, height: 3, rows: 4 },
  })
  const hdf96 = withHdf.equipment.find(
    (e: { name: string }) => e.name === HE.hdf96,
  ).id as string
  const endpoints = withHdf.endpoints as Snapshot['endpoints']
  const switchPort = (id: string, n: number) => `${id}:p${n}`
  const panelSide = (n: number, side: 'front' | 'rear') => {
    const e = endpoints.find(
      (p) => p.equipmentId === panel && p.position === n && p.side === side,
    )
    expect(e, `${HE.panel} ${n} ${side}`).toBeTruthy()
    return e!.id
  }
  // HDF positions by their label: "1A/1 front".
  const hdfAt = (label: string) => {
    const e = endpoints.find(
      (p) => p.equipmentId === hdf96 && p.label === label,
    )
    expect(e, `${HE.hdf96} ${label}`).toBeTruthy()
    return e!.id
  }
  const cable = (a: string, b: string) =>
    command(request, plan, { type: 'add_cable', cable: { a, b } })

  // The 48-port switch's first 12 ports through the panel to the HDF's rear
  // (1A/1–6, 1B/1–6); 1A/1's front goes on to AGG-15 port 1, a way up.
  const hdfRear = [
    ...[1, 2, 3, 4, 5, 6].map((n) => `1A/${n}`),
    ...[1, 2, 3, 4, 5, 6].map((n) => `1B/${n}`),
  ]
  for (let n = 1; n <= 12; n++) {
    await cable(switchPort(switch48, n), panelSide(n, 'front'))
    await cable(panelSide(n, 'rear'), hdfAt(`${hdfRear[n - 1]} rear`))
  }
  await cable(hdfAt('1A/1 front'), 'agg-15:p1')
  // The 24-port switch in the second rack: panel 13 › HDF 1C/1 › AGG-15 port 2.
  await cable(switchPort(switch24, 1), panelSide(13, 'front'))
  await cable(panelSide(13, 'rear'), hdfAt('1C/1 rear'))
  await cable(hdfAt('1C/1 front'), 'agg-15:p2')

  await record(
    request,
    plan,
    'The Hebrew-shaped site for the 4c pictures',
    'בודק-צילומים',
  )
  return {
    site,
    node,
    rack: racks[0],
    rack2: racks[1],
    switch48,
    switch24,
    hdf96,
    panel,
  }
}
