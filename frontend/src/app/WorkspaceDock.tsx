import type { ReactNode } from 'react'
import type { Equipment, Snapshot } from '../shared/types'
import type { Lazy } from '../shared/lazy'
import Name from '../shared/ui/Name'
import { DockBody } from '../features/frame/DockView'
import { DETAILS_EMPTY, useDock } from '../features/frame/dock'
import Explorer from '../features/explore/Explorer'
import type { SearchItems } from '../features/explore/portSearch'
import HistoryTab from '../features/details/HistoryTab'
import type { SnapshotIndex } from '../features/map/snapshotIndex'
import type { MapView } from '../features/map/MapControls'
import type { PhysicalLocation } from '../features/physical/location'
import type { locationTree } from '../features/patching/patching'
import LibraryItems from '../features/planning/LibraryItems'
import SettingsPanel from '../features/settings/SettingsPanel'

/** The Workspace's dock panels: Add, Explore, an equipment's History, its Details, Settings. */
export default function WorkspaceDock({
  snapshot,
  index,
  installed,
  view,
  current,
  tree,
  searchItems,
  selected,
  equipment,
  canEdit,
  editWhy,
  details,
  onOpenRack,
  onOpenPlace,
  onOpenModels,
  onChoose,
  onChooseHit,
}: {
  snapshot: Snapshot
  index: SnapshotIndex
  installed: Snapshot
  /** The view under any full page. */
  view: MapView
  /** Where Physical is. */
  current: PhysicalLocation
  tree: ReturnType<typeof locationTree>
  searchItems: Lazy<SearchItems>
  selected: string
  equipment: Equipment | undefined
  canEdit: boolean
  /** M7 T6: why this account cannot change the open draft. */
  editWhy?: string
  /** The equipment's card and the errors under it. */
  details: ReactNode
  onOpenRack: (id: string) => void
  onOpenPlace: (target: { siteId?: string; nodeId?: string }) => void
  onOpenModels: (startNew?: boolean) => void
  onChoose: (id: string) => void
  onChooseHit: (endpointId: string) => void
}) {
  const dock = useDock()
  return (
    <>
      <DockBody tab="add">
        <LibraryItems
          canEdit={canEdit}
          why={editWhy}
          tree={tree}
          near={{ siteId: current.siteId, nodeId: current.nodeId }}
          rackShown={
            view === 'physical' && current.level === 'rack'
              ? current.rackId
              : undefined
          }
          onOpenRack={onOpenRack}
          onOpenModels={onOpenModels}
        />
      </DockBody>
      <DockBody tab="explore">
        <Explorer
          snapshot={snapshot}
          index={index}
          searchItems={searchItems}
          selected={selected}
          onChoose={onChoose}
          onChooseHit={onChooseHit}
          onOpenRack={onOpenRack}
          onOpenPlace={onOpenPlace}
          canEdit={canEdit}
        />
      </DockBody>
      <DockBody tab="history">
        {dock.historyFor && (
          <>
            <p className="muted">
              History of{' '}
              <Name
                text={
                  index.equipment.get(dock.historyFor)?.name ?? dock.historyFor
                }
              />
            </p>
            <HistoryTab
              key={dock.historyFor}
              equipmentId={dock.historyFor}
              endpoints={installed.endpoints}
            />
          </>
        )}
      </DockBody>
      {dock.details !== 'node' && (
        <DockBody
          tab="details"
          title={equipment ? <Name text={equipment.name} /> : undefined}
          subtitle={equipment ? undefined : DETAILS_EMPTY}
        >
          {details}
        </DockBody>
      )}
      <DockBody tab="settings">
        <SettingsPanel />
      </DockBody>
    </>
  )
}
