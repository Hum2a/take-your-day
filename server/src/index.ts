// Worker entry. fetch serves Hono. scheduled runs reminder delivery.
// Do not add any other named export. workerd rejects a non-handler named
// export on the entry module ("Incorrect type for map entry").

import app from './app.ts'
import type { AuthBindings } from './auth.ts'
import { runScheduledReminders } from './reminders.ts'

type ScheduledController = { scheduledTime: number; cron: string }
type FetchContext = Parameters<typeof app.fetch>[2]

export default {
  fetch(request: Request, env: AuthBindings, ctx: FetchContext): Promise<Response> | Response {
    return app.fetch(request, env, ctx)
  },
  scheduled(controller: ScheduledController, env: AuthBindings, ctx: { waitUntil(promise: Promise<unknown>): void }): void {
    const when = Number.isFinite(controller.scheduledTime) ? new Date(controller.scheduledTime) : new Date()
    ctx.waitUntil(runScheduledReminders(env, when))
  },
}
