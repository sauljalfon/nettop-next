import { describe, expect, it } from 'vitest'
import { piecesText } from '../../shared/textPieces'
import {
  disabledReason,
  DELETE_INSTALLED,
  reasonOf,
  whyLine,
} from './disabledReason'
import type { CommandContext } from './model'

/** Why a batch command is off, in words (D64 call 6, the demo's Delete sentence). */
const installed: CommandContext = {
  list: 'equipment',
  installed: true,
  canEdit: false,
}
const plan: CommandContext = {
  list: 'equipment',
  installed: false,
  canEdit: true,
}
const recorded: CommandContext = {
  list: 'equipment',
  installed: false,
  canEdit: false,
}
const row = (proposed = false) => ({ proposed })
const sel = (rows: { proposed: boolean }[], listed = rows.length + 10) => ({
  rows,
  listed,
})
const text = (r: ReturnType<typeof disabledReason>) =>
  r === null ? null : piecesText(r)
const many = (n: number) => Array.from({ length: n }, () => row())

describe('Delete', () => {
  it("in Installed it is the demo's sentence", () => {
    expect(DELETE_INSTALLED).toBe(
      "Delete is off: the selection holds installed equipment, and Installed is read-only. Open the plan's rows instead.",
    )
    expect(
      text(disabledReason('deleteMany', sel([row(), row()]), installed)),
    ).toBe(DELETE_INSTALLED)
  })

  it('in Installed with nothing selected it says Installed is read-only', () => {
    expect(text(disabledReason('deleteMany', sel([]), installed))).toBe(
      'Delete is off: Installed is read-only. Open a plan to delete equipment.',
    )
  })

  it('in a plan: nothing selected, a proposed row, over 500, or none', () => {
    expect(text(disabledReason('deleteMany', sel([]), plan))).toBe(
      'Delete is off: select the equipment to delete.',
    )
    expect(
      text(disabledReason('deleteMany', sel([row(), row(true)]), plan)),
    ).toBe(
      'Delete is off: the selection holds equipment this plan adds. Use Changes to undo a proposed item.',
    )
    expect(text(disabledReason('deleteMany', sel(many(501)), plan))).toBe(
      'Delete is off: 501 rows are selected, and a batch is up to 500. Narrow the selection.',
    )
    expect(disabledReason('deleteMany', sel([row(), row()]), plan)).toBeNull()
  })

  it('in a plan that cannot be changed', () => {
    expect(text(disabledReason('deleteMany', sel([row()]), recorded))).toBe(
      "Delete is off: this plan can't be changed. Open a current draft.",
    )
  })
})

describe('Edit details', () => {
  it('nothing selected, over 500, installed rows in a plan, a plan that cannot change', () => {
    expect(text(disabledReason('edit', sel([]), installed))).toBe(
      'Edit details is off: select the rows to edit.',
    )
    expect(text(disabledReason('edit', sel(many(501)), installed))).toBe(
      'Edit details is off: 501 rows are selected, and a batch is up to 500. Narrow the selection.',
    )
    expect(text(disabledReason('edit', sel([row(true), row()]), plan))).toBe(
      'Edit details is off: the selection holds installed rows. In a plan only what it adds is edited; installed details are fixed on Installed.',
    )
    expect(text(disabledReason('edit', sel([row(true)]), recorded))).toBe(
      "Edit details is off: this plan can't be changed. Open a current draft.",
    )
    expect(disabledReason('edit', sel([row(true)]), plan)).toBeNull()
    expect(disabledReason('edit', sel([row(), row()]), installed)).toBeNull()
  })

  it("in a plan that can't change, says so before asking for a selection", () => {
    expect(text(disabledReason('edit', sel([]), recorded))).toBe(
      "Edit details is off: this plan can't be changed. Open a current draft.",
    )
  })
})

describe('Set model', () => {
  it('in a plan, nothing selected, over 500', () => {
    expect(text(disabledReason('setModel', sel([row()]), plan))).toBe(
      'Set model is off: a model is set on Installed, as a direct fix. Switch to Installed.',
    )
    expect(text(disabledReason('setModel', sel([]), installed))).toBe(
      'Set model is off: select the switches to set.',
    )
    expect(text(disabledReason('setModel', sel(many(501)), installed))).toBe(
      'Set model is off: 501 rows are selected, and a batch is up to 500. Narrow the selection.',
    )
    expect(disabledReason('setModel', sel([row()]), installed)).toBeNull()
  })
})

describe('Print labels', () => {
  it('is off only when nothing is selected or listed', () => {
    const cables: CommandContext = { ...installed, list: 'cables' }
    const work: CommandContext = { ...plan, list: 'work' }
    expect(text(disabledReason('labels', sel([], 0), cables))).toBe(
      'Print labels is off: no cable is listed. Change the filters.',
    )
    expect(text(disabledReason('labels', sel([], 0), work))).toBe(
      'Print labels is off: no line is listed. Change the filters.',
    )
    expect(disabledReason('labels', sel([], 4), cables)).toBeNull()
    expect(disabledReason('labels', sel([row()], 0), cables)).toBeNull()
  })
})

describe('Disconnect', () => {
  const ports: CommandContext = { ...plan, list: 'ports' }
  const cabled = (cableId?: string) => ({ proposed: false, cableId })
  it('nothing selected, no cable in the selection, over 500 cables', () => {
    expect(text(disabledReason('disconnectMany', sel([]), ports))).toBe(
      'Disconnect is off: select the rows with a cable to disconnect.',
    )
    expect(
      text(disabledReason('disconnectMany', sel([cabled(), cabled()]), ports)),
    ).toBe(
      'Disconnect is off: no selected row has a cable. Select rows with a cable.',
    )
    const lots = Array.from({ length: 501 }, (_, i) => cabled(`c${i}`))
    expect(text(disabledReason('disconnectMany', sel(lots), ports))).toBe(
      'Disconnect is off: 501 cables are selected, and a batch is up to 500. Narrow the selection.',
    )
    expect(
      disabledReason('disconnectMany', sel([cabled('c1'), cabled()]), ports),
    ).toBeNull()
  })
})

describe('which reasons the selection itself causes', () => {
  const by = (...a: Parameters<typeof reasonOf>) => reasonOf(...a)?.bySelection
  it('the selection: installed rows on Delete or Edit, proposed rows, over 500, no cable', () => {
    expect(by('deleteMany', sel([row()]), installed)).toBe(true)
    expect(by('deleteMany', sel([row(true), row()]), plan)).toBe(true)
    expect(by('deleteMany', sel(many(501)), plan)).toBe(true)
    expect(by('edit', sel([row(), row(true)]), plan)).toBe(true)
    expect(by('edit', sel(many(501)), installed)).toBe(true)
    expect(by('setModel', sel(many(501)), installed)).toBe(true)
    expect(
      by('disconnectMany', sel([{ proposed: false }]), {
        ...plan,
        list: 'ports',
      }),
    ).toBe(true)
  })

  it('the page: Set model in a plan, a plan that cannot change, nothing selected', () => {
    expect(by('setModel', sel([row()]), plan)).toBe(false)
    expect(by('deleteMany', sel([row()]), recorded)).toBe(false)
    expect(by('edit', sel([row(true)]), recorded)).toBe(false)
    expect(by('edit', sel([]), installed)).toBe(false)
    expect(by('labels', sel([], 0), { ...plan, list: 'cables' })).toBe(false)
  })
})

describe('the line under the batch bar', () => {
  const setModel = {
    id: 'setModel',
    reason: [{ text: 'Set model is off: …' }],
  }
  const del = {
    id: 'deleteMany',
    reason: [{ text: 'Delete is off: …' }],
    bySelection: true,
  }
  const edit = { id: 'edit' }
  it('shows the command hovered or focused, whatever its reason', () => {
    expect(whyLine([edit, setModel, del], 'setModel')).toBe(setModel)
  })
  it('by default only a reason the selection causes, never one the page always has', () => {
    expect(whyLine([edit, setModel, del], undefined)).toBe(del)
    expect(whyLine([edit, setModel], undefined)).toBeUndefined()
    // A pointed command that is on falls back to the default.
    expect(whyLine([edit, setModel], 'edit')).toBeUndefined()
  })
})

it('every reason is plain words: no stored key, no name joined into it', () => {
  for (const cmd of [
    'edit',
    'setModel',
    'deleteMany',
    'labels',
    'disconnectMany',
  ] as const)
    for (const ctx of [installed, plan, recorded]) {
      const r = disabledReason(cmd, sel([], 0), ctx)
      if (r) for (const p of r) expect('text' in p).toBe(true)
    }
})
