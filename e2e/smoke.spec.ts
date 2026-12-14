import { expect, test, type Page } from '@playwright/test'

// Browser smoke suite (MUD-250). Signed out, local-only state: every test
// gets a fresh browser context, so localStorage starts empty and the
// first-run onboarding shows. The API behind the page is the in-memory
// stub (no DATABASE_URL), exactly as `npm run dev:api` runs locally.

const TABS: { label: string; heading: string }[] = [
  { label: 'Today', heading: "Today's plan" },
  { label: 'Mementos', heading: 'Mementos — requests' },
  { label: 'Stats', heading: 'Social stats' },
  { label: 'Confidants', heading: 'Confidants' },
  { label: 'Calendar', heading: 'Calendar' },
  { label: 'Velvet', heading: 'The Velvet Room' },
  { label: 'Hideout', heading: 'The Hideout' },
]

/** Walk the first-run onboarding and start with a clean board. */
async function onboard(page: Page): Promise<void> {
  await page.goto('/')
  const dialog = page.getByRole('dialog', { name: 'Welcome to Take Your Day' })
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole('heading', { name: 'Your day has three slots' })).toBeVisible()
  // Three tour steps, then the life-stage choice, then sample-or-empty.
  for (let i = 0; i < 4; i++) {
    await dialog.getByRole('button', { name: 'Next' }).click()
  }
  await expect(dialog.getByRole('heading', { name: 'Start with a sample day?' })).toBeVisible()
  await dialog.getByRole('button', { name: 'Start empty' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('heading', { name: "Today's plan" })).toBeVisible()
}

test('first load shows onboarding, then every tab switches', async ({ page }) => {
  await onboard(page)
  await expect(page.getByRole('heading', { name: 'Take Your Day', level: 1 })).toBeVisible()

  const nav = page.getByRole('navigation', { name: 'Sections' })
  for (const tab of TABS) {
    await nav.getByRole('button', { name: tab.label }).click()
    await expect(nav.getByRole('button', { name: tab.label })).toHaveAttribute(
      'aria-current',
      'page',
    )
    await expect(page.getByRole('heading', { name: tab.heading })).toBeVisible()
  }
})

test('add and complete a task, see XP change, state survives reload', async ({ page }) => {
  await onboard(page)

  // Knowledge is the default stat on the quick-add form; a normal task is +1 XP.
  await page.getByPlaceholder('e.g. Go for a run').fill('E2E smoke task')
  await page.getByRole('button', { name: 'Add request' }).click()

  const row = page.locator('.task-row', { hasText: 'E2E smoke task' })
  await expect(row).toBeVisible()
  await row.getByRole('button', { name: 'Complete' }).click()
  await expect(row.getByRole('button', { name: 'Undo' })).toBeVisible()

  const nav = page.getByRole('navigation', { name: 'Sections' })
  await nav.getByRole('button', { name: 'Stats' }).click()
  await expect(page.getByLabel('Knowledge 1 XP')).toBeVisible()

  // Reload: no onboarding again, and the completed task is still there
  // (state persists in localStorage).
  await page.reload()
  await expect(page.getByRole('dialog', { name: 'Welcome to Take Your Day' })).toBeHidden()
  await expect(page.getByRole('heading', { name: "Today's plan" })).toBeVisible()
  const reloadedRow = page.locator('.task-row', { hasText: 'E2E smoke task' })
  await expect(reloadedRow).toBeVisible()
  await expect(reloadedRow.getByRole('button', { name: 'Undo' })).toBeVisible()
})

test('settings opens and closes', async ({ page }) => {
  await onboard(page)
  await page.getByRole('button', { name: 'Settings' }).click()
  const settings = page.getByRole('dialog', { name: 'Settings' })
  await expect(settings).toBeVisible()
  await expect(settings.getByRole('heading', { name: 'Settings' })).toBeVisible()
  await settings.getByRole('button', { name: 'Done' }).click()
  await expect(settings).toBeHidden()
})

test('manifest, service worker and the in-memory API stub respond', async ({ page, request }) => {
  const health = await request.get('/api/health')
  expect(health.ok()).toBe(true)
  const healthBody = (await health.json()) as { ok: boolean; database: string }
  expect(healthBody.ok).toBe(true)
  // No DATABASE_URL in this run: the stub must be what answers.
  expect(healthBody.database).toBe('local-memory-stub')

  const manifest = await request.get('/manifest.webmanifest')
  expect(manifest.ok()).toBe(true)
  const manifestBody = (await manifest.json()) as { name: string; display: string }
  expect(manifestBody.name).toBe('Take Your Day')
  expect(manifestBody.display).toBe('standalone')

  const sw = await request.get('/sw.js')
  expect(sw.ok()).toBe(true)
  expect(await sw.text()).toContain("addEventListener('fetch'")

  // The production build registers the service worker on load.
  await page.goto('/')
  await expect
    .poll(
      () =>
        page.evaluate(async () => {
          const registration = await navigator.serviceWorker.getRegistration()
          return registration?.active?.scriptURL ?? registration?.installing?.scriptURL ?? ''
        }),
      { timeout: 15_000 },
    )
    .toContain('/sw.js')
})
