import {
  lazy,
  Suspense,
  type ComponentType,
  type LazyExoticComponent,
} from 'react'
import ViewBoundary from '../features/frame/ViewBoundary'

/**
 * One shared load (a prefetch and the view use the same one). A failure is tried
 * once more at once; if that fails too, it is forgotten, so the next use asks again.
 */
export function retryOnce<T>(load: () => Promise<T>): () => Promise<T> {
  let pending: Promise<T> | undefined
  return () =>
    (pending ??= load()
      .catch(() => load())
      .catch((e: unknown) => {
        pending = undefined
        throw e
      }))
}

export interface RetryableLazy<P> {
  current(): LazyExoticComponent<ComponentType<P>>
  /** After the boundary caught: if the import failed, the next mount imports again. */
  failed(): void
}

/** `React.lazy` keeps a rejection for good; this makes a new one after a failed import. */
export function retryableLazy<P>(
  load: () => Promise<{ default: ComponentType<P> }>,
): RetryableLazy<P> {
  let rejected = false
  const make = () =>
    lazy(() =>
      load().catch((e: unknown) => {
        rejected = true
        throw e
      }),
    )
  let component = make()
  return {
    current: () => component,
    failed: () => {
      if (!rejected) return
      rejected = false
      component = make()
    },
  }
}

/**
 * A view loaded on first use: while its code loads, an empty box of the view's size
 * holds the layout; if it fails, that view alone says so (ViewBoundary).
 */
export function LazyView<P extends object>({
  view,
  shell,
  props,
}: {
  view: RetryableLazy<P>
  shell: string
  props: P
}) {
  const View = view.current() as ComponentType<P>
  return (
    <ViewBoundary shell={shell} onError={view.failed}>
      <Suspense fallback={<div className={shell} aria-busy="true" />}>
        <View {...props} />
      </Suspense>
    </ViewBoundary>
  )
}
