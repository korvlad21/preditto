import type { ParseKeys } from 'i18next'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { CheckCircleIcon, CloseIcon, ErrorIcon, InfoIcon, WarningIcon } from '../Icons/Icons.tsx'
import { ToastContext, type ToastApi, type ToastKind, type ToastOptions } from './useToast.ts'
import './ToastProvider.css'

const VISIBLE_LIMIT = 3
const icons = { success: CheckCircleIcon, error: ErrorIcon, warning: WarningIcon, info: InfoIcon }

interface ToastEntry {
  id: number
  kind: ToastKind
  message: ParseKeys
  values?: ToastOptions['values']
  duration: number
}

function Toast({ entry, dismiss }: { entry: ToastEntry; dismiss: ToastApi['dismiss'] }) {
  const { t } = useTranslation()
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const { id, kind, message, values, duration } = entry
  const Icon = icons[kind]

  useEffect(() => {
    if (hovered || focused || duration === 0) return
    const timer = window.setTimeout(() => dismiss(id), duration)
    return () => window.clearTimeout(timer)
  }, [id, dismiss, duration, hovered, focused])

  return (
    <div
      className={`ui-toast ui-toast--${kind}`}
      onPointerEnter={(event) => { if (event.pointerType === 'mouse') setHovered(true) }}
      onPointerLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
    >
      <Icon />
      <span role={kind === 'error' ? 'alert' : 'status'} aria-atomic="true">
        <span className="visually-hidden">{t(`toast.${kind}`)} </span>
        {t(message, values ?? {})}
      </span>
      <button type="button" aria-label={t('common.close')} onClick={() => dismiss(id)}>
        <CloseIcon />
      </button>
    </div>
  )
}

export default function ToastProvider({ children }: { children: ReactNode }) {
  const [queue, setQueue] = useState<ToastEntry[]>([])
  const nextId = useRef(0)
  const dismiss = useCallback((id: number) => {
    setQueue((items) => items.filter((entry) => entry.id !== id))
  }, [])

  const api = useMemo<ToastApi>(() => {
    function notify(kind: ToastKind) {
      return (message: ParseKeys, { duration, values }: ToastOptions = {}) => {
        const id = ++nextId.current
        const timeout = duration ?? (kind === 'success' || kind === 'info' ? 3000 : 5000)
        const entry = { id, kind, message, values, duration: timeout }
        setQueue((items) => [...items, entry])
        return id
      }
    }
    return {
      success: notify('success'), error: notify('error'),
      warning: notify('warning'), info: notify('info'), dismiss,
    }
  }, [dismiss])

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="toast-stack">
        {queue.slice(0, VISIBLE_LIMIT).map((entry) => (
          <Toast key={entry.id} entry={entry} dismiss={dismiss} />
        ))}
      </div>
    </ToastContext.Provider>
  )
}
