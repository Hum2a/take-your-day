// Tiny Persona-styled toast stack. Toasts are fire-and-forget feedback
// ("Added to Morning", "+1 Knowledge XP") — they never block, and they
// auto-dismiss. A toast can carry one action (e.g. Undo after a delete):
// the action button is the only interactive part of a toast, so the
// stack stays pointer-events: none except on toasts with an action.
// The App owns the list and the timers.
export interface Toast {
  id: string
  message: string
  actionLabel?: string
  onAction?: () => void
}

export function ToastStack({ toasts }: { toasts: Toast[] }) {
  if (toasts.length === 0) return null
  return (
    <div className="toast-stack" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast ${t.actionLabel ? 'has-action' : ''}`}>
          <span className="toast-star" aria-hidden="true">★</span>
          <span className="toast-msg">{t.message}</span>
          {t.actionLabel && t.onAction && (
            <button type="button" className="toast-action" onClick={() => t.onAction?.()}>
              {t.actionLabel}
            </button>
          )}
        </div>
      ))}
    </div>
  )
}
