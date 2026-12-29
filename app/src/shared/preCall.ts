import { t } from './i18n'

/** automatic: a call that starts is recorded at once, without asking */
export type MeetingReminders = 'off' | 'on-call' | 'before-calendar' | 'automatic'
export const isMeetingReminders = (v: unknown): v is MeetingReminders => v === 'off' || v === 'on-call' || v === 'before-calendar' || v === 'automatic'
export type PreCallState = {
  meetingId: string
  start: number
  earlyStart: boolean
  phase: 'countdown' | 'waiting' | 'cancelled' | 'changed' | 'failed'
}

export const preCallCopy = (title: string) => ({
  title: t('Join your meeting and record'),
  body: t('Join {meeting} now and recording will start automatically when the call begins.', { meeting: title || t('Meeting') }),
  button: t('Join and record'),
})
