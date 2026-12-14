import { expect, it } from 'vitest'
import { environmentLabel } from './environmentLabel'

// PR-05: DEV and TEST are labeled, each in its own color; prod and the time
// before the answer arrives show nothing.
it('PR-05 labels dev and test, and nothing for prod, while loading or an unknown value', () => {
  expect(environmentLabel('dev')).toEqual({ text: 'DEV', tone: 'dev' })
  expect(environmentLabel('test')).toEqual({ text: 'TEST', tone: 'test' })
  expect(environmentLabel('prod')).toBeUndefined()
  expect(environmentLabel(undefined)).toBeUndefined()
  expect(environmentLabel('staging')).toBeUndefined()
})

it('M7 the status line’s server part: the environment, and HTTPS, self-signed when the API says so', async () => {
  const { serverText } = await import('./environmentLabel')
  expect(serverText(undefined)).toBeUndefined()
  expect(serverText({ environment: 'test' })).toBe('TEST')
  expect(serverText({ environment: 'prod' })).toBe('Production')
  expect(serverText({ environment: 'test', tls: 'self-signed' })).toBe(
    'TEST · HTTPS, self-signed',
  )
  expect(serverText({ environment: 'test', tls: 'acme' })).toBe('TEST')
})
