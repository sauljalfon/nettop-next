import { describe, expect, it } from 'vitest'
import { equipmentMenu, type EquipmentMenuInput } from './equipmentMenu'

const noop = () => {}
const base: EquipmentMenuInput = {
  isSwitch: true,
  installed: false,
  canEdit: true,
  face: true,
  networksForm: true,
  on: {
    history: noop,
    setModel: noop,
    networks: noop,
    move: noop,
    print: noop,
    duplicate: noop,
    showOnMap: noop,
    delete: noop,
  },
}
const labels = (input: EquipmentMenuInput) =>
  equipmentMenu(input).map((i) =>
    i.disabled ? `${i.label} (${i.hint})` : i.label,
  )

describe('equipmentMenu (the equipment page’s ⋯)', () => {
  it('in a draft one may change: every item on', () => {
    expect(labels(base)).toEqual([
      'History',
      'Set model… (Set model in Installed)',
      'Networks…',
      'Move to another rack…',
      'Print sheet',
      'Duplicate…',
      'Show on map',
      'Delete…',
    ])
  })
  it('on Installed for a Planner: the plan items as before (Move off, the rest absent)', () => {
    expect(labels({ ...base, installed: true, canEdit: false })).toEqual([
      'History',
      'Set model…',
      'Move to another rack… (Installed is read-only. Changes are made in a draft.)',
      'Print sheet',
      'Show on map',
    ])
  })
  it('M7 T6: a Viewer on Installed: Set model… off with the reason', () => {
    const why = 'Viewers can look and trace; ask an Admin for Planner access.'
    expect(
      labels({ ...base, installed: true, canEdit: false, fixWhy: why }),
    ).toContain(`Set model… (${why})`)
  })
  it('M7 T6: a draft this account may not change: the edits stay, off with the reason', () => {
    const why =
      "Pat Planner's draft waits for approval. Only Pat Planner can change it now."
    expect(labels({ ...base, canEdit: false, editWhy: why })).toEqual([
      'History',
      'Set model… (Set model in Installed)',
      `Networks… (${why})`,
      `Move to another rack… (${why})`,
      'Print sheet',
      `Duplicate… (${why})`,
      'Show on map',
      `Delete… (${why})`,
    ])
  })
})
