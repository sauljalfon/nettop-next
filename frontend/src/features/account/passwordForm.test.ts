import { describe, expect, it } from 'vitest'
import { checkNewPassword, fieldOf } from './passwordForm'

describe('checkNewPassword', () => {
  it('11 characters: short, with the count', () => {
    expect(checkNewPassword('a'.repeat(11), 'a'.repeat(11))).toEqual({
      code: 'password_short',
      field: 'password',
      message: '11 characters. At least 12.',
    })
  })
  it('counts characters, not bytes: 12 Hebrew letters are enough', () => {
    const he = 'אבגדהוזחטיכל'
    expect(checkNewPassword(he, he)).toBeNull()
  })
  it('73 bytes: too long', () => {
    const p = 'a'.repeat(73)
    expect(checkNewPassword(p, p)).toEqual({
      code: 'password_long',
      field: 'password',
      message:
        'That password is too long: at most 72 bytes (fewer characters in Hebrew).',
    })
    expect(checkNewPassword('a'.repeat(72), 'a'.repeat(72))).toBeNull()
    // 37 Hebrew letters are 74 bytes.
    const he = 'א'.repeat(37)
    expect(checkNewPassword(he, he)?.code).toBe('password_long')
  })
  it('two that differ: mismatch, on the repeat', () => {
    expect(checkNewPassword('a long password 1', 'a long password 2')).toEqual({
      code: 'password_mismatch',
      field: 'repeat',
      message: 'The two passwords differ.',
    })
  })
  it('a good pair passes', () => {
    expect(checkNewPassword('twelve chars', 'twelve chars')).toBeNull()
  })
})

describe('fieldOf', () => {
  it('marks the field a server code names', () => {
    expect(fieldOf('password_wrong')).toBe('current')
    expect(fieldOf('password_short')).toBe('password')
    expect(fieldOf('password_long')).toBe('password')
    expect(fieldOf('password_same')).toBe('password')
    expect(fieldOf('locked')).toBeUndefined()
    expect(fieldOf(undefined)).toBeUndefined()
  })
})
