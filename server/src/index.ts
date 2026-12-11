// Worker entry. fetch serves Hono. scheduled runs reminder delivery.
// Do not add any other named export. workerd rejects a non-handler named
// export on the entry module ("Incorrect type for map entry").

import app from './app.ts'
import type { AuthBindings } from './auth.ts'
import { serveAsset, type AssetFetcher } from './assets.ts'
import { runScheduledReminders } from './reminders.ts'

type ScheduledController = { scheduledTime: number; cron: string }
type WorkerEnv = AuthBindings & { ASSETS?: AssetFetcher }
type FetchContext = Parameters<typeof app.fetch>[2]

export default {
  fetch(request: Request, env: WorkerEnv, ctx: FetchContext): Promise<Response> | Response {
    // run_worker_first sends /assets/* here so a missing hashed file is a 404, not index.html.
    if (new URL(request.url).pathname.startsWith('/assets/')) return serveAsset(request, env.ASSETS)
    return app.fetch(request, env, ctx)
  },
  scheduled(controller: ScheduledController, env: AuthBindings, ctx: { waitUntil(promise: Promise<unknown>): void }): void {
    const when = Number.isFinite(controller.scheduledTime) ? new Date(controller.scheduledTime) : new Date()
    ctx.waitUntil(runScheduledReminders(env, when))
  },
}
