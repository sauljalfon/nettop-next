import { Component, type ErrorInfo, type ReactNode } from 'react'

interface Props {
  /** The view's own outer class, so the message sits where the view would. */
  shell: string
  /** Told after a catch: a view whose code failed to load is asked for again on its next mount. */
  onError?: () => void
  children: ReactNode
}

/**
 * One lazily loaded view (Physical, Inventory, Trace, Device models): if its code
 * cannot load or it fails to draw, that view alone says so and offers Reload. The
 * raw error goes to the console, not the page.
 */
export default class ViewBoundary extends Component<Props, { error?: Error }> {
  state: { error?: Error } = {}

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  componentDidCatch(error: Error, _info?: ErrorInfo) {
    console.error(error)
    this.props.onError?.()
  }

  render() {
    if (this.state.error) return <ViewError shell={this.props.shell} />
    return this.props.children
  }
}

/** The failed view's message, in the workspace's own look. */
export function ViewError({ shell }: { shell: string }) {
  return (
    <div className={shell}>
      <div className="workspace-message" role="alert">
        <h2>Cannot show this view</h2>
        <p>Reload the page to try again.</p>
        <button
          type="button"
          className="btn"
          onClick={() => window.location.reload()}
        >
          Reload
        </button>
      </div>
    </div>
  )
}
