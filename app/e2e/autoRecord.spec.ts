import { _electron as electron, expect, test, type ElectronApplication } from '@playwright/test'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const main = join(import.meta.dirname, '../out/main/index.js')
const zoom = { bundleId: 'us.zoom.xos', name: 'zoom.us' }
const fake = <T = unknown>(app: ElectronApplication, fn: string, arg?: unknown) =>
  app.evaluate((_e, [fn, arg]) => (globalThis as unknown as Record<string, Record<string, (a?: unknown) => unknown>>).__fake__[fn as string](arg), [fn, arg] as const) as Promise<T>

test('a call is recorded by itself, with no card and no window over it; joined again after it ends, it gets a new note', async () => {
  const app = await electron.launch({ args: [main], env: { ...process.env, YOGURT_FAKE: '1', YOGURT_FAKE_LLM_MS: '1', YOGURT_MEETING_REMINDERS: 'automatic', YOGURT_USER_DATA: mkdtempSync(join(tmpdir(), 'yogurt-e2e-')) } })
  try {
    const page = await app.firstWindow()
    await expect(page.getByTestId('home')).toBeVisible()
    const before = (await page.evaluate(() => window.yogurt.meetings.cards({ limit: 50 }))).map(m => m.id)
    const added = async () => (await page.evaluate(() => window.yogurt.meetings.cards({ limit: 50 }))).filter(m => !before.includes(m.id))
    const start = Date.now() - 60_000
    const event = { id: 'ev1', title: 'Design review', start, end: start + 30 * 60_000, attendees: [], url: 'https://zoom.us/j/1' }
    const shown = await fake(app, 'main')
    await fake(app, 'signals', { micApps: [zoom], events: [event] })
    await expect.poll(async () => (await added()).map(m => [m.title, m.state])).toEqual([['Design review', 'recording']])
    expect(app.windows().filter(w => w.url().includes('#prompt'))).toHaveLength(0)
    expect(await fake(app, 'main')).toEqual(shown)
    await expect(page.getByTestId('home')).toBeVisible()

    await fake(app, 'silence', 60_000)
    await fake(app, 'signals', { micApps: [], events: [event] })
    await fake(app, 'advance', 5_000)
    await expect.poll(async () => (await added())[0].state).toBe('done')
    const [first] = await added()
    await fake(app, 'advance', 130_000)
    await fake(app, 'signals', { micApps: [zoom], events: [event] })
    await expect.poll(async () => (await added()).length).toBe(2)
    const now = await added()
    expect(now.find(m => m.id === first.id)!.state).toBe('done')
    expect(now.find(m => m.id !== first.id)).toMatchObject({ title: 'Design review', state: 'recording' })
  } finally { await app.close() }
})
