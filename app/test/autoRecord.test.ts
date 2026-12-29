import { afterEach, expect, it, vi } from 'vitest'
import { detectsMeetings, meetingRemindersSetting } from '../src/main/settings'
import { Watcher } from '../src/main/watch'
import type { Meeting } from '../src/main/store'

afterEach(() => vi.unstubAllEnvs())

it('records calls automatically until another choice is made', () => {
  vi.stubEnv('YOGURT_MEETING_REMINDERS', '')
  expect(meetingRemindersSetting({})).toBe('automatic')
  expect(detectsMeetings({})).toBe(true)
  expect(meetingRemindersSetting({ detectMeetingsAutomatically: false })).toBe('off')
  for (const meetingReminders of ['off', 'on-call', 'before-calendar', 'automatic'] as const) expect(meetingRemindersSetting({ meetingReminders })).toBe(meetingReminders)
})

it('a call recorded as it is seen and stopped by hand at once is not recorded again; the next call is', async () => {
  let clock = 1_000_000, micApps = [{ bundleId: 'us.zoom.xos', name: 'zoom.us' }], active: Meeting | null = null, recorded = 0
  const w: Watcher = new Watcher({
    read: async () => ({ micApps, events: [] }), now: () => clock, active: () => active, bindApp: () => undefined,
    offer: () => { recorded++; active = { id: `m${recorded}`, app: 'Zoom' } as Meeting; w.cleared() },
    askStop: () => {}, hide: () => {}, silentMs: () => 0, autoStop: () => {}, autoStopOn: () => true,
  })
  await w.tick()
  expect(recorded).toBe(1)
  active = null; w.cleared()
  for (let i = 0; i < 100; i++) { clock += 3000; await w.tick() }
  expect(recorded).toBe(1)
  micApps = []
  for (let i = 0; i < 50; i++) { clock += 3000; await w.tick() }
  micApps = [{ bundleId: 'us.zoom.xos', name: 'zoom.us' }]
  await w.tick()
  expect(recorded).toBe(2)
})
