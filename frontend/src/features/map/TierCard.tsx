import { Handle, Position, type NodeProps } from '@xyflow/react'
import { memo, useContext } from 'react'
import Chip from '../../shared/ui/Chip'
import Icon from '../../shared/ui/Icon'
import Name from '../../shared/ui/Name'
import { OPENER } from '../planning/useInlineDialog'
import { HierarchyActions } from './hierarchyActions'
import { emphasisMarks, type HierarchyTierNode } from './hierarchyFlow'

/**
 * A point on a card's left or right edge, hidden: lines end on it, and only the
 * canvas connects. `top` puts it on the first row of a card that may grow.
 */
export const HierarchyHandle = ({
  side,
  top,
}: {
  side: 'left' | 'right'
  top?: number
}) => (
  <Handle
    id={side}
    type={side === 'left' ? 'target' : 'source'}
    position={side === 'left' ? Position.Left : Position.Right}
    className="hierarchy-handle"
    style={top === undefined ? undefined : { top }}
    isConnectable={false}
  />
)

const ROLE = { backbone: 'BB', aggregation: 'AGG' } as Record<string, string>

/**
 * A top (a BB, or the Top AGG): its name and role on one row, the place as its
 * title. A router or firewall says its type instead of a role chip ("Router ·
 * +1 network"), after the name, cut before the name is. The whole card is one button that opens the drawer.
 */
export default memo(function TierCard({ data }: NodeProps<HierarchyTierNode>) {
  const { onEquipment } = useContext(HierarchyActions)
  const place = [data.siteName, data.nodeName].filter(Boolean).join(' / ')
  return (
    <>
      <HierarchyHandle side="right" />
      <button
        type="button"
        className={`hcard hcard-tier top${data.proposed ? ' proposed' : ''}${data.onRoute ? ' on-route' : ''}${data.hot ? ' hot' : ''}`}
        data-card-key={data.id}
        data-on-route={data.onRoute}
        data-proposed={data.proposed}
        data-hot={data.hot}
        {...emphasisMarks(data.emphasis, data.selected)}
        title={place || undefined}
        {...{ [OPENER]: data.id }}
        onClick={() => onEquipment(data.id)}
      >
        <Icon
          name={
            data.role === 'backbone'
              ? 'bb'
              : data.role === 'aggregation'
                ? 'agg'
                : 'switch'
          }
          className="hcard-icon"
        />
        <strong className="hcard-name">
          <Name variant="chip" text={data.name} />
        </strong>
        {data.tag ? (
          // Defect 5: the name first, cut; the type and its networks in the room left.
          <span className="hcard-tag" title={data.tag}>
            {data.tag}
          </span>
        ) : (
          ROLE[data.role] && <Chip kind="role">{ROLE[data.role]}</Chip>
        )}
      </button>
    </>
  )
})
