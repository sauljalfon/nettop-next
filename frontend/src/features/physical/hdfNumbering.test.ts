import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  HDF_NUMBERING_KEY,
  defaultNumbering,
  flipFace,
  numberingFor,
  reloadHdfNumbering,
  setDefaultNumbering,
} from './hdfNumbering'

class MemoryStorage {
  data = new Map<string, string>()
  getItem = (k: string) => this.data.get(k) ?? null
  setItem = (k: string, v: string) => void this.data.set(k, v)
}
let localStorage: MemoryStorage

beforeEach(() => {
  localStorage = new MemoryStorage()
  vi.stubGlobal('localStorage', localStorage)
  reloadHdfNumbering()
})
afterEach(() => {
  vi.unstubAllGlobals()
  reloadHdfNumbering()
})

describe('hdfNumbering', () => {
  it('is pairs by default', () => {
    expect(defaultNumbering()).toBe('pairs')
  })

  it('is set and read back, and remembered', () => {
    setDefaultNumbering('pigtails')
    expect(defaultNumbering()).toBe('pigtails')
    expect(localStorage.getItem(HDF_NUMBERING_KEY)).toBe('pigtails')
  })

  it('reads a stored pigtails on start', () => {
    localStorage.setItem(HDF_NUMBERING_KEY, 'pigtails')
    reloadHdfNumbering()
    expect(defaultNumbering()).toBe('pigtails')
  })

  it('reads an unknown stored value as pairs', () => {
    localStorage.setItem(HDF_NUMBERING_KEY, 'fibers')
    reloadHdfNumbering()
    expect(defaultNumbering()).toBe('pairs')
  })

  it('lasts for the session when storage throws, and nothing throws', () => {
    const blocked = () => {
      throw new Error('blocked')
    }
    vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked })
    expect(() => setDefaultNumbering('pigtails')).not.toThrow()
    expect(defaultNumbering()).toBe('pigtails')
    expect(() => reloadHdfNumbering()).not.toThrow()
    expect(defaultNumbering()).toBe('pairs')
  })

  it("a flip is one equipment's own; the default keeps the others", () => {
    flipFace('HDF-01', 'pigtails')
    expect(numberingFor('HDF-01')).toBe('pigtails')
    expect(numberingFor('HDF-02')).toBe('pairs')
    expect(localStorage.getItem(HDF_NUMBERING_KEY)).toBeNull()
  })

  it('a new default keeps the overrides and changes the rest', () => {
    flipFace('HDF-01', 'pigtails')
    setDefaultNumbering('pigtails')
    flipFace('HDF-03', 'pairs')
    expect(numberingFor('HDF-01')).toBe('pigtails')
    expect(numberingFor('HDF-02')).toBe('pigtails')
    expect(numberingFor('HDF-03')).toBe('pairs')
  })

  it('a flip that equals the default removes the override', () => {
    flipFace('HDF-01', 'pigtails')
    flipFace('HDF-01', 'pairs')
    setDefaultNumbering('pigtails')
    expect(numberingFor('HDF-01')).toBe('pigtails')
  })

  it('a fresh start drops every override', () => {
    flipFace('HDF-01', 'pigtails')
    reloadHdfNumbering()
    expect(numberingFor('HDF-01')).toBe('pairs')
  })
})
