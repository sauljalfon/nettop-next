import { lazy, Suspense } from 'react'
import { prerender } from 'react-dom/static'
import { describe, expect, it, vi } from 'vitest'
import { retryableLazy, retryOnce } from './lazyView'

const ok = { default: ({ text }: { text: string }) => <p>{text}</p> }
type Load = () => Promise<typeof ok>

/** Renders on the server until everything has loaded; errors land in `errors`. */
async function html(node: React.ReactNode) {
  const errors: unknown[] = []
  const { prelude } = await prerender(node, {
    onError: (e) => void errors.push(e),
  })
  return { html: await new Response(prelude).text(), errors }
}

describe('retryOnce', () => {
  it('asks twice before failing, then forgets so the next use asks again', async () => {
    const load = vi.fn<Load>().mockRejectedValue(new Error('chunk'))
    const get = retryOnce(load)
    await expect(get()).rejects.toThrow('chunk')
    expect(load).toHaveBeenCalledTimes(2)
    load.mockResolvedValue(ok)
    await expect(get()).resolves.toBe(ok)
    expect(load).toHaveBeenCalledTimes(3)
  })
  it('shares one load between a prefetch and the view', async () => {
    const load = vi.fn<Load>().mockResolvedValue(ok)
    const get = retryOnce(load)
    await Promise.all([get(), get()])
    await get()
    expect(load).toHaveBeenCalledTimes(1)
  })
  it('gets through a single failure', async () => {
    const load = vi
      .fn<Load>()
      .mockRejectedValueOnce(new Error('blip'))
      .mockResolvedValue(ok)
    await expect(retryOnce(load)()).resolves.toBe(ok)
  })
})

describe('retryableLazy', () => {
  it('a failed import throws when drawn, and is asked again after failed()', async () => {
    const load = vi.fn<Load>().mockRejectedValue(new Error('chunk'))
    const view = retryableLazy(retryOnce(load))
    const First = view.current()
    const first = await html(
      <Suspense fallback={<i>wait</i>}>
        <First text="x" />
      </Suspense>,
    )
    expect(first.html).toContain('<i>wait</i>')
    expect(first.errors).toEqual([new Error('chunk')])
    view.failed()
    load.mockResolvedValue(ok)
    const Second = view.current()
    expect(Second).not.toBe(First)
    const second = await html(
      <Suspense fallback={<i>wait</i>}>
        <Second text="drawn" />
      </Suspense>,
    )
    expect(second.html).toContain('<p>drawn</p>')
    expect(second.errors).toEqual([])
  })
  it('keeps a loaded view after a render error (failed() changes nothing)', async () => {
    const view = retryableLazy(retryOnce(() => Promise.resolve(ok)))
    const First = view.current()
    await html(<First text="x" />)
    view.failed()
    expect(view.current()).toBe(First)
  })
  it('is a React lazy component', () => {
    expect(retryableLazy(() => Promise.resolve(ok)).current().$$typeof).toBe(
      lazy(() => Promise.resolve(ok)).$$typeof,
    )
  })
})
