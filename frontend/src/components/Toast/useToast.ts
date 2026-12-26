import type { ParseKeys } from 'i18next'
import { createContext, useContext } from 'react'

export type ToastKind = 'success' | 'error' | 'warning' | 'info'

export interface ToastOptions {
  duration?: number
  values?: Record<string, string | number>
}

type Notify = (message: ParseKeys, options?: ToastOptions) => number
export type ToastApi = Record<ToastKind, Notify> & { dismiss: (id: number) => void }

export const ToastContext = createContext<ToastApi | null>(null)

export function useToast() {
  const toast = useContext(ToastContext)
  if (!toast) throw new Error('useToast must be used inside ToastProvider')
  return toast
}
