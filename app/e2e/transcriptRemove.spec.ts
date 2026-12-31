import { _electron as electron, expect, test } from '@playwright/test'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

test('a right-clicked line is removed after a question, or everything from it to the end', async () => {
  const userData = mkdtempSync(join(tmpdir(), 'yogurt-remove-line-'))
  const app = await electron.launch({ args: ['--mute-audio', join(import.meta.dirname, '../out/main/index.js')], env: { ...process.env, YOGURT_FAKE: '1', YOGURT_USER_DATA: userData } })
  let db: DatabaseSync | undefined
  try {
    const page = await app.firstWindow()
    await expect(page.getByTestId('home')).toBeVisible()
    const id = await app.evaluate(() => (globalThis as any).__fake__.bigMeeting(1)) as string
    db = new DatabaseSync(join(userData, 'yogurt.db'), { timeout: 5000 })
    db.prepare('DELETE FROM segments WHERE meeting_id=?').run(id)
    const add = db.prepare('INSERT INTO segments(meeting_id,track,start_ms,end_ms,text,speaker,hidden) VALUES(?,?,?,?,?,?,0)')
    for (let i = 0; i < 5; i++) add.run(id, i % 2 ? 'me' : 'them', i * 3000, i * 3000 + 1000, `Speech number ${i}`, null)
    await page.evaluate(id => window.yogurt.nav.go(`/note/${id}`), id)
    await page.getByRole('tab', { name: 'Transcript', exact: true }).click()
    const words = page.getByTestId('transcript-text')
    await expect(words).toHaveCount(5)
    await words.nth(3).click({ button: 'right' })
    await expect(page.getByTestId('transcript-line-menu')).toBeVisible()
    if (process.env.REMOVE_SHOTS) await page.screenshot({ path: `${process.env.REMOVE_SHOTS}/menu.png` })
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('transcript-line-menu')).toHaveCount(0)
    await expect(words).toHaveCount(5)
    await words.nth(3).click({ button: 'right' })
    await page.getByTestId('transcript-remove-rest').click()
    await expect(page.getByTestId('transcript-remove-confirm')).toContainText('0:09')
    if (process.env.REMOVE_SHOTS) await page.screenshot({ path: `${process.env.REMOVE_SHOTS}/confirm.png` })
    await page.getByTestId('transcript-remove-yes').click()
    await expect(words).toHaveText(['Speech number 0', 'Speech number 1', 'Speech number 2'])
    await expect(page.getByTestId('transcript-remove-confirm')).toHaveCount(0)
    // the summary may be being written again: a line can go once it is done
    await expect(async () => {
      if (!(await page.getByTestId('transcript-remove-yes').count())) { await words.nth(1).click({ button: 'right' }); await page.getByTestId('transcript-remove-line').click() }
      await page.getByTestId('transcript-remove-yes').click()
      await expect(words).toHaveText(['Speech number 0', 'Speech number 2'], { timeout: 1000 })
    }).toPass({ timeout: 20_000 })
    expect(db.prepare('SELECT count(*) n FROM segments WHERE meeting_id=?').get(id)).toEqual({ n: 2 })
  } finally { db?.close(); await app.close() }
})
