import type { MenuItem } from './MoreMenu'
import { READ_ONLY_HINT } from '../planning/readOnlyHint'

export interface EquipmentMenuInput {
  isSwitch: boolean
  /** Installed is shown (Set model… is a direct fix there). */
  installed: boolean
  /** A current draft this account may change is open. */
  canEdit: boolean
  /** The equipment has a face (Print sheet, Duplicate…, Show on map). */
  face: boolean
  /** The equipment takes the Networks… form. */
  networksForm: boolean
  /** M7 T6: why the open draft cannot be changed by this account; its items stay, off. */
  editWhy?: string
  /** M7 T6: why this account cannot fix Installed (Set model…). */
  fixWhy?: string
  on: Record<
    | 'history'
    | 'setModel'
    | 'networks'
    | 'move'
    | 'print'
    | 'duplicate'
    | 'showOnMap'
    | 'delete',
    () => void
  >
}

/**
 * The equipment page's ⋯ menu. A draft's items show only where a draft could
 * take them; when this account may not change the draft (`editWhy`, M7), they
 * stay, off, with the reason as their hint.
 */
export function equipmentMenu(m: EquipmentMenuInput): MenuItem[] {
  const planItem = m.canEdit || !!m.editWhy
  const off = (fallback?: string) =>
    m.editWhy
      ? { disabled: true, hint: m.editWhy }
      : !m.canEdit && fallback
        ? { disabled: true, hint: fallback }
        : {}
  return [
    { label: 'History', onSelect: m.on.history },
    ...(m.isSwitch
      ? [
          {
            label: 'Set model…',
            onSelect: m.on.setModel,
            ...(!m.installed
              ? { disabled: true, hint: 'Set model in Installed' }
              : m.fixWhy
                ? { disabled: true, hint: m.fixWhy }
                : {}),
          },
        ]
      : []),
    ...(planItem && m.networksForm
      ? [{ label: 'Networks…', onSelect: m.on.networks, ...off() }]
      : []),
    {
      label: 'Move to another rack…',
      onSelect: m.on.move,
      ...off(READ_ONLY_HINT),
    },
    ...(m.face ? [{ label: 'Print sheet', onSelect: m.on.print }] : []),
    ...(planItem && m.face
      ? [{ label: 'Duplicate…', onSelect: m.on.duplicate, ...off() }]
      : []),
    ...(m.face ? [{ label: 'Show on map', onSelect: m.on.showOnMap }] : []),
    ...(planItem
      ? [{ label: 'Delete…', danger: true, onSelect: m.on.delete, ...off() }]
      : []),
  ]
}
