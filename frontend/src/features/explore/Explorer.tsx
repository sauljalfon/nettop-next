import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { Building2, MapPin, Search, Server } from 'lucide-react'
import type { Snapshot } from '../../shared/types'
import { dockSession } from '../frame/dock'
import { searchExplore, type SearchItems } from './portSearch'
import { useDebounced, type Lazy } from '../../shared/lazy'
import { filterTree } from './tree'
import type { SnapshotIndex } from '../map/snapshotIndex'
import { searchEquipment } from '../map/search'
import Pieces from '../../shared/ui/Pieces'
import Name from '../../shared/ui/Name'
import { unitText } from '../../shared/equipment'

/** Explore's search text while the details tab has the dock, session-only. */
const exploreSearch = { text: '' }

export default function Explorer({
  snapshot,
  index,
  searchItems,
  selected,
  onChoose,
  onChooseHit,
  onOpenRack,
  onOpenPlace,
  canEdit,
}: {
  snapshot: Snapshot
  index: SnapshotIndex
  /** Ports and cables the search can find; built when the browser is idle. */
  searchItems: Lazy<SearchItems>
  selected: string
  /** Select the equipment on the tree and open the inspector. */
  onChoose: (id: string) => void
  /** A port or cable found by the search: open that endpoint (Physical), or select its equipment and filter the inspector (Conceptual). */
  onChooseHit: (endpointId: string) => void
  onOpenRack: (id: string) => void
  /** A site or node name opens it in Physical, from either view. */
  onOpenPlace: (target: { siteId?: string; nodeId?: string }) => void
  canEdit: boolean
}) {
  const [search, setSearch] = useState(exploreSearch.text)
  // When the tree's node details take the dock the text waits for its return;
  // any other way out of Explore forgets it.
  const typed = useRef(search)
  typed.current = search
  useEffect(
    () => () => {
      const now = dockSession.get()
      exploreSearch.text =
        now.open && now.tab === 'details' && now.details === 'node'
          ? typed.current
          : ''
    },
    [],
  )
  // The lists follow the typing about 150 ms behind it.
  const settled = useDebounced(search)
  const hits = useMemo(
    () =>
      settled.trim()
        ? searchExplore(searchItems.get(), settled)
        : searchExplore(
            { ports: [], cables: [], firstEnd: new Map(), pieces: new Map() },
            '',
          ),
    [searchItems, settled],
  )
  const tree = useMemo(() => filterTree(snapshot, settled), [snapshot, settled])
  const handlers = useRef<TreeHandlers>({
    onChoose,
    onOpenRack,
    onOpenPlace,
  })
  handlers.current = { onChoose, onOpenRack, onOpenPlace }
  return (
    <>
      <label className="search">
        <Search size={17} />
        <input
          aria-label="Find equipment"
          placeholder="Find equipment…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(event) => {
            // Enter chooses the first match: names by prefix first, then the rest.
            if (event.key !== 'Enter') return
            const first = searchEquipment(snapshot.equipment, search)[0]
            if (first) onChoose(first.id)
          }}
        />
      </label>
      {/* With search text, sites, nodes and racks without a match are hidden. */}
      <ExplorerTree
        tree={tree}
        selected={selected}
        canEdit={canEdit}
        handlers={handlers}
      />
      {(
        [
          ['Ports', 'search-port', hits.ports],
          ['Cables', 'search-cable', hits.cables],
        ] as const
      ).map(
        ([title, testId, group]) =>
          group.rows.length > 0 && (
            <section key={title} className="explore-hits">
              <h3 className="explore-heading">{title}</h3>
              {group.rows.map((row) => (
                <button
                  key={row.id}
                  className="search-hit"
                  data-testid={testId}
                  data-id={row.id}
                  onClick={() => onChooseHit(row.openEndpointId)}
                >
                  <span className="dot" />
                  <span>
                    <Pieces pieces={row.pieces} />
                  </span>
                </button>
              ))}
              {group.more > 0 && (
                <p className="muted">{group.more} more · refine the search.</p>
              )}
            </section>
          ),
      )}
      {search.trim() &&
        tree.length === 0 &&
        hits.ports.rows.length === 0 &&
        hits.cables.rows.length === 0 && (
          <p className="muted">No equipment matches.</p>
        )}
    </>
  )
}

interface TreeHandlers {
  onChoose: (id: string) => void
  onOpenRack: (id: string) => void
  onOpenPlace: (target: { siteId?: string; nodeId?: string }) => void
}

/**
 * Explorer's site → node → rack → equipment tree. Typing in the search box
 * re-renders the Explorer, not this: a campus has 1,500 rows. The handlers are
 * read when clicked, so they are never stale.
 */
const ExplorerTree = memo(
  function ExplorerTree({
    tree,
    selected,
    canEdit,
    handlers,
  }: {
    tree: ReturnType<typeof filterTree>
    selected: string
    canEdit: boolean
    handlers: { current: TreeHandlers }
  }) {
    const { onChoose, onOpenRack, onOpenPlace } = {
      onChoose: (id: string) => handlers.current.onChoose(id),
      onOpenRack: (id: string) => handlers.current.onOpenRack(id),
      onOpenPlace: (t: { siteId?: string; nodeId?: string }) =>
        handlers.current.onOpenPlace(t),
    }
    return (
      <>
        {tree.map(({ site, nodes }) => (
          <section key={site.id} className="explorer-site">
            <h3>
              <MapPin size={16} />
              <button
                className="location-name"
                aria-label={`Open ${site.name} in Physical`}
                title="Open in Physical"
                onClick={() => onOpenPlace({ siteId: site.id })}
              >
                <Name text={site.name} />
              </button>
            </h3>
            {nodes.map(({ node, racks }) => (
              <section key={node.id} className="explorer-node">
                <h4>
                  <Building2 size={15} />
                  <button
                    className="location-name"
                    aria-label={`Open ${node.name} in Physical`}
                    title="Open in Physical"
                    onClick={() => onOpenPlace({ nodeId: node.id })}
                  >
                    <Name text={node.name} />
                  </button>
                </h4>
                {racks.map(({ rack, equipment }) => (
                  <section className="tree-rack" key={rack.id}>
                    <button
                      className="rack-link"
                      onClick={() => onOpenRack(rack.id)}
                    >
                      <Server size={15} />
                      <Name text={rack.name} />
                      <small>{rack.units}U ↗</small>
                    </button>
                    {equipment.map((e) => (
                      <button
                        className={`tree-equipment ${selected === e.id ? 'active' : ''}`}
                        draggable={canEdit}
                        onDragStart={(event) => {
                          event.dataTransfer.setData(
                            'application/x-nettop-item',
                            `equipment:${e.id}`,
                          )
                          event.dataTransfer.effectAllowed = 'copyMove'
                        }}
                        key={e.id}
                        onClick={() => onChoose(e.id)}
                      >
                        <span className="dot" />
                        <Name text={e.name} />
                        <small>{unitText(e)}</small>
                      </button>
                    ))}
                  </section>
                ))}
              </section>
            ))}
          </section>
        ))}
      </>
    )
  },
  (a, b) =>
    a.tree === b.tree && a.selected === b.selected && a.canEdit === b.canEdit,
)
