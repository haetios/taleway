'use client'

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react"
import { ALERT_ICONS, type AlertTone } from "./Feedback"
import { Icon } from "./Icon"
import { toneStyle } from "./tone"

export type ToastInput = {
    title: ReactNode
    description?: ReactNode
    tone?: AlertTone
    /** Durée d'affichage en ms (défaut 5000) ; 0 = jusqu'à fermeture manuelle */
    duration?: number
}

type ToastItem = ToastInput & { id: number }

const ToastContext = createContext<((toast: ToastInput) => void) | null>(null)

let nextId = 0

/**
 * Pile de toasts en bas à droite (`aria-live`). Monté une fois dans le layout racine.
 * Usage : const toast = useToast(); toast({ tone: 'success', title: 'Enregistré' })
 */
export function ToastProvider({ children }: { children: ReactNode }) {
    const [toasts, setToasts] = useState<ToastItem[]>([])

    const push = useCallback((toast: ToastInput) => {
        setToasts((list) => [...list, { ...toast, id: ++nextId }])
    }, [])

    const dismiss = useCallback((id: number) => {
        setToasts((list) => list.filter((t) => t.id !== id))
    }, [])

    return (
        <ToastContext.Provider value={push}>
            {children}
            <div aria-live="polite" className="fixed right-4 bottom-4 z-60 flex flex-col gap-2">
                {toasts.map((toast) => <Toast key={toast.id} toast={toast} onDismiss={dismiss} />)}
            </div>
        </ToastContext.Provider>
    )
}

export function useToast(): (toast: ToastInput) => void {
    const push = useContext(ToastContext)
    if (!push) throw new Error('useToast() doit être utilisé sous <ToastProvider>')
    return push
}

function Toast({ toast, onDismiss }: { toast: ToastItem, onDismiss: (id: number) => void }) {
    const { id, tone = 'success', duration = 5000 } = toast

    useEffect(() => {
        if (!duration) return
        const timer = setTimeout(() => onDismiss(id), duration)
        return () => clearTimeout(timer)
    }, [id, duration, onDismiss])

    return (
        <div
            role={tone === 'danger' ? 'alert' : 'status'}
            style={toneStyle(tone)}
            className="flex w-90 max-w-[calc(100vw-2rem)] items-start gap-3 rounded-md border border-border bg-surface p-3.5 shadow-lg"
        >
            <Icon name={ALERT_ICONS[tone]} className="mt-0.5 text-(--tone)" />
            <div className="flex-1 text-small">
                <strong className="font-semibold">{toast.title}</strong>
                {toast.description && <div className="text-muted">{toast.description}</div>}
            </div>
            <button
                type="button"
                onClick={() => onDismiss(id)}
                aria-label="Fermer"
                className="-m-1 grid size-7 cursor-pointer place-items-center rounded-md text-muted transition-colors duration-150 hover:bg-hover hover:text-foreground"
            >
                <Icon name="x" />
            </button>
        </div>
    )
}
