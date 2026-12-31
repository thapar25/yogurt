import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { t } from '../../../shared/i18n'
import { clock } from '../../../shared/transcript'
import type { RemoveLines } from '../../../shared/types'
import { Trash2 } from './Icons'
import { InlineError } from './InlineError'
import { Modal, ModalClose } from './Modal'
import { toasts } from './TrashToast'

export type RemoveAt = { x: number; y: number; line: Pick<RemoveLines, 'track' | 'startMs'> }

/** A line's menu: remove it, or everything from it to the end, after a question. Its words and their sound go for good. */
export function TranscriptRemove({ id, at, onClose }: { id: string; at: RemoveAt; onClose: () => void }) {
  const menu = useRef<HTMLDivElement>(null)
  const [toEnd, setToEnd] = useState<boolean>()
  const [busy, setBusy] = useState(false), [failed, setFailed] = useState(false)
  const asking = toEnd !== undefined
  useLayoutEffect(() => {
    const el = menu.current
    if (!el) return
    el.style.left = `${Math.max(8, Math.min(at.x, window.innerWidth - el.offsetWidth - 8))}px`
    el.style.top = `${Math.max(8, Math.min(at.y, window.innerHeight - el.offsetHeight - 8))}px`
    el.querySelector<HTMLElement>('button')?.focus({ preventScroll: true })
  }, [at])
  useEffect(() => {
    if (asking) return
    const away = (e: PointerEvent) => { if (!menu.current?.contains(e.target as Node)) onClose() }
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
  }, [asking, onClose])
  const onKeyDown = (e: KeyboardEvent) => {
    const items = [...menu.current!.querySelectorAll<HTMLElement>('button')], i = items.indexOf(document.activeElement as HTMLElement)
    if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); e.stopPropagation(); onClose() }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); items[(i + 1) % items.length]?.focus() }
  }
  const yes = async () => {
    setBusy(true); setFailed(false)
    const result = await window.yogurt.transcript.remove(id, { ...at.line, toEnd: !!toEnd }).catch(() => 'failed' as const)
    setBusy(false)
    if (result === 'busy' || result === 'failed') { setFailed(true); return }
    if (result === 'removed-summary-kept') toasts.add({ title: t('Your summary was edited by hand, so it stays as it is.') })
    onClose()
  }
  if (asking) return <Modal testId="transcript-remove-confirm" role="alertdialog" busy={busy} onCancel={onClose}
    title={toEnd ? t('Remove everything from {time}?', { time: clock(at.line.startMs) }) : t('Remove this line')}
    description={t('The words and their audio are deleted for good, and the summary is written again.')}>
    {failed && <InlineError testId="transcript-remove-failed" className="inline-error-in-dialog"><span>{t("Yogurt couldn't remove this. Try again once the summary is finished.")}</span></InlineError>}
    <div className="modal-actions">
      <button data-testid="transcript-remove-yes" className="modal-button danger" disabled={busy} onClick={() => void yes()}>{t('Remove')}</button>
      <ModalClose data-dialog-cancel className="workspace-button" disabled={busy}>{t('Cancel')}</ModalClose>
    </div>
  </Modal>
  return createPortal(<div ref={menu} data-testid="transcript-line-menu" role="menu" aria-label={t('More')} className="menu-entry meeting-row-menu" onKeyDown={onKeyDown}>
    <button role="menuitem" data-testid="transcript-remove-line" onClick={() => setToEnd(false)}><Trash2 size={15} aria-hidden="true" />{t('Remove this line')}</button>
    <button role="menuitem" data-testid="transcript-remove-rest" onClick={() => setToEnd(true)}><Trash2 size={15} aria-hidden="true" />{t('Remove from here to the end')}</button>
  </div>, document.body)
}
