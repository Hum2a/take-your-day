// Tiny Persona-styled toast stack. Toasts are fire-and-forget feedback
// ("Added to Morning", "+1 Knowledge XP") — they never block, and they
// auto-dismiss. The App owns the list and the timers.
export interface Toast {
  id: string
  message: string
}

export function ToastStack({ toasts }: { toasts: Toast[] }) {
  if (toasts.length === 0) return null
  return (
    <div className="toast-stack" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className="toast">
          <span className="toast-star" aria-hidden="true">★</span>
          {t.message}
        </div>
      ))}
    </div>
  )
}
