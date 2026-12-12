import { describe, expect, it } from 'vitest'
import { uplinksEnabled } from './useUplinks'

const sw = (role: string, deviceType?: string) =>
  ({ kind: 'switch', role, deviceType }) as never

describe('uplinksEnabled', () => {
  it('asks for an access switch only', () => {
    expect(uplinksEnabled(sw('access'))).toBe(true)
    expect(uplinksEnabled(sw('access', 'switch'))).toBe(true)
    expect(uplinksEnabled(sw('aggregation'))).toBe(false)
    expect(uplinksEnabled(undefined)).toBe(false)
  })
  it('never asks for a server or another end device', () => {
    expect(uplinksEnabled(sw('access', 'server'))).toBe(false)
    expect(uplinksEnabled(sw('access', 'other'))).toBe(false)
  })
})
