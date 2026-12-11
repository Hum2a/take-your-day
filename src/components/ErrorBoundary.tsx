// Error boundary: if saved data is corrupt (or anything else in the
// tree throws), show a recovery screen instead of a white page. The
// escape hatch clears the local save and reloads — the user loses local
// data, but only by choosing to.
import { Component, type ReactNode } from 'react'

interface Props {
  children: ReactNode
}

interface State {
  error: Error | null
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="phone">
        <main>
          <div className="rankup-card" style={{ marginTop: '2rem' }}>
            <div className="starburst" aria-hidden="true">!</div>
            <p>
              <strong>Something went wrong loading Take Your Day.</strong>
            </p>
            <p className="rankup-sub">
              Your saved data may be damaged. You can clear it and start fresh — or export nothing and try again
              later. (Clearing only affects this device.)
            </p>
            <button
              className="btn-primary btn-block"
              onClick={() => {
                try {
                  localStorage.removeItem('take-your-day:v1')
                } catch {
                  // Ignore.
                }
                window.location.reload()
              }}
            >
              Clear my data and restart
            </button>
            <button className="btn-ghost btn-block" onClick={() => window.location.reload()}>
              Try again
            </button>
          </div>
        </main>
      </div>
    )
  }
}
