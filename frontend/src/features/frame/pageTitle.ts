import { piecesText, type TextPiece } from '../../shared/textPieces'

export type TitleView =
  | 'Map'
  | 'Physical'
  | 'Inventory'
  | 'Trace'
  | 'Device models'
  | 'Review'
  | 'Requested drafts'
  | 'Users'
  | 'Audit'

/** The browser tab's title: plain text, names through `piecesText`. */
export function pageTitle({
  place,
  view,
  planName,
  env,
}: {
  place?: readonly TextPiece[]
  view: TitleView
  planName?: string
  env?: 'DEV' | 'TEST'
}): string {
  const parts: string[] = []
  const where = place ? piecesText(place) : ''
  if (where) parts.push(where)
  parts.push(view)
  if (planName) parts.push(`Plan “${planName}”`)
  return `${env ? `${env} · ` : ''}${parts.join(' · ')} — Net-Top`
}

interface Named {
  id: string
  name: string
}

/** The name of the place Physical shows (its deepest object); none at Sites or when it is gone. */
export function placeName(
  snapshot: {
    sites: readonly Named[]
    nodes: readonly Named[]
    racks: readonly Named[]
    equipment: readonly Named[]
  },
  location: {
    level: 'sites' | 'site' | 'node' | 'rack' | 'equipment'
    siteId?: string
    nodeId?: string
    rackId?: string
    equipmentId?: string
  },
): TextPiece[] | undefined {
  const find = (list: readonly Named[], id?: string) =>
    id ? list.find((x) => x.id === id) : undefined
  const found =
    location.level === 'equipment'
      ? find(snapshot.equipment, location.equipmentId)
      : location.level === 'rack'
        ? find(snapshot.racks, location.rackId)
        : location.level === 'node'
          ? find(snapshot.nodes, location.nodeId)
          : location.level === 'site'
            ? find(snapshot.sites, location.siteId)
            : undefined
  return found ? [{ name: found.name }] : undefined
}
