import { describe, expect, it } from 'vitest'
import type { Equipment } from '../../shared/types'
import {
  draggedEquipment,
  draggedItem,
  dropFootprint,
  type Dragged,
} from './dropFootprint'

// A 10U rack: a UPS at U1–2, EDGE-04 at U8, SRV-04 on U10's left half; U3–7 and U9 free.
const eq = (
  id: string,
  name: string,
  unit: number,
  height = 1,
  half?: 'left' | 'right',
  kind: Equipment['kind'] = 'switch',
) =>
  ({
    id,
    name,
    rackId: 'r1',
    unit,
    height,
    kind,
    ...(half ? { half } : {}),
  }) as Equipment
const equipment = [
  eq('ups', 'UPS-A03', 1, 2, undefined, 'rack_item'),
  eq('edge', 'EDGE-04', 8),
  eq('srv04', 'SRV-04', 10, 1, 'left'),
  eq('other', 'ELSEWHERE', 5, 1),
].map((e) => (e.id === 'other' ? { ...e, rackId: 'r2' } : e))

const at = (
  unit: number,
  dragged: Dragged,
  zone: 'left' | 'whole' | 'right' = 'whole',
  onHalf = false,
) =>
  dropFootprint({
    equipment,
    rackId: 'r1',
    rackUnits: 10,
    unit,
    zone,
    onHalf,
    dragged,
  })

const twoU: Dragged = { height: 2, canHalf: false } // a library 2U model: stacks down
const oneU: Dragged = { height: 1, canHalf: true }

describe('dropFootprint: the units covered', () => {
  it('a 1U library item covers the unit, full width, and fits on a free unit', () => {
    expect(at(5, oneU)).toEqual({ units: [5], fits: true })
  })
  it('a 2U library item stacks down from the unit (the box’s top)', () => {
    expect(at(6, twoU)).toEqual({ units: [5, 6], fits: true })
  })
  it('a moved 2U device goes up from the unit (its lowest)', () => {
    const ups = draggedEquipment(equipment[0])
    expect(at(3, ups)).toEqual({ units: [3, 4], fits: true })
  })
  it('a moved device may cover its own units', () => {
    const ups = draggedEquipment(equipment[0])
    expect(at(2, ups).fits).toBe(true)
  })
  it('a half device covers one half, the side the drop zone gives', () => {
    const half = draggedEquipment(equipment[2])
    expect(at(9, half, 'right')).toEqual({
      units: [9],
      half: 'right',
      fits: true,
    })
    expect(at(9, half, 'left')).toEqual({
      units: [9],
      half: 'left',
      fits: true,
    })
  })
  it('a 1U device dropped on the free half of a shared unit covers that half', () => {
    expect(at(10, oneU, 'right', true)).toEqual({
      units: [10],
      half: 'right',
      fits: true,
    })
  })
  it('an HDF from the library covers the height its box opens at (the largest that fits, D51)', () => {
    const hdf = draggedItem({ type: 'hdf' }, { hdfHeight: 4 })
    expect(hdf).toMatchObject({ height: 4, canHalf: false, shrinks: true })
    // U5 has U4 and U3 free below it, then the UPS: 3U.
    expect(at(5, hdf)).toEqual({ units: [3, 4, 5], fits: true })
  })
  it('a moved HDF covers its own height', () => {
    const hdf = draggedEquipment(eq('h', 'HDF-01', 3, 4, undefined, 'hdf'))
    expect(hdf).toMatchObject({ height: 4, canHalf: false })
    expect(hdf.shrinks).toBeUndefined()
  })
})

describe('dropFootprint: the reasons, names as pieces', () => {
  it('a taken unit names what takes it', () => {
    expect(at(9, twoU)).toEqual({
      units: [8, 9],
      fits: false,
      why: [{ text: 'U8 is taken by ' }, { name: 'EDGE-04' }],
    })
  })
  it('a full-width item on the free half of a shared unit: the unit is taken by the half device', () => {
    expect(at(10, twoU, 'right', true)).toEqual({
      units: [9, 10],
      fits: false,
      why: [{ text: 'U10 is taken by ' }, { name: 'SRV-04' }],
    })
  })
  it('the top of the rack: says the units it runs past', () => {
    const ups = draggedEquipment(equipment[0])
    // The taken unit comes first.
    expect(at(9, { ...ups, height: 3 })).toEqual({
      units: [9, 10],
      fits: false,
      why: [{ text: 'U10 is taken by ' }, { name: 'SRV-04' }],
    })
    const tall: Dragged = { height: 3, canHalf: false, equipmentId: 'x' }
    expect(
      dropFootprint({
        equipment: [],
        rackId: 'r1',
        rackUnits: 10,
        unit: 9,
        zone: 'whole',
        dragged: tall,
      }),
    ).toEqual({
      units: [9, 10],
      fits: false,
      why: [
        { text: 'Needs 3U, only 2U free here: 1U past the top of the rack' },
      ],
    })
  })
  it('the bottom of the rack', () => {
    expect(
      dropFootprint({
        equipment: [],
        rackId: 'r1',
        rackUnits: 10,
        unit: 1,
        zone: 'whole',
        dragged: twoU,
      }),
    ).toEqual({
      units: [1],
      fits: false,
      why: [
        { text: 'Needs 2U, only 1U free here: 1U past the bottom of the rack' },
      ],
    })
  })
})

describe('draggedItem', () => {
  it('a model its height, a rack item its default, a panel 1U', () => {
    expect(
      draggedItem({ type: 'model', modelId: 'm' }, { modelHeight: 2 }),
    ).toEqual({ height: 2, canHalf: false })
    expect(draggedItem({ type: 'model', modelId: 'm' }, {})).toEqual({
      height: 1,
      canHalf: true,
    })
    expect(draggedItem({ type: 'rack_item', itemType: 'ups' }, {})).toEqual({
      height: 2,
      canHalf: false,
    })
    expect(draggedItem({ type: 'panel' }, {})).toEqual({
      height: 1,
      canHalf: true,
    })
  })
})
