// Static asset guard for /assets/*.
//
// The Worker config uses SPA fallback, so a missing file answers with
// index.html and status 200. For a deleted hashed bundle that means the
// browser (or a service worker) receives HTML where it expects JavaScript,
// and the page stays blank. Under /assets/ the SPA fallback is never wanted,
// so any HTML answer there becomes a real 404.

export type AssetFetcher = { fetch(request: Request): Promise<Response> }

export async function serveAsset(request: Request, assets: AssetFetcher | undefined): Promise<Response> {
  if (!assets) return new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } })
  const response = await assets.fetch(request)
  const type = response.headers.get('content-type') ?? ''
  if (response.status === 200 && /text\/html/i.test(type)) {
    return new Response('Not found', {
      status: 404,
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
    })
  }
  return response
}
