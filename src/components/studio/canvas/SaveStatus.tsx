'use client'

import { useEffect, useState } from "react"
import { Icon } from "@/components/ui/Icon"
import type { SaveError, SaveState } from "./useAutosave"

const ERROR_TEXT: Record<SaveError, string> = {
    failed: 'Non enregistré',
    unpublishable: 'Non enregistré : une histoire publiée doit rester complète',
}

/** « il y a 3 min » (au-delà d'une minute). */
function ago(savedAt: number, now: number): string {
    const minutes = Math.floor((now - savedAt) / 60_000)
    if (minutes < 1) return ''
    return minutes < 60 ? ` il y a ${minutes} min` : ` il y a ${Math.floor(minutes / 60)} h`
}

/** État de la sauvegarde automatique (barre du studio) : Enregistrement… / Enregistré (il y a N min) / Non enregistré (+ Réessayer après un échec). */
export function SaveStatus(
    { state, error, savedAt, onRetry }:
    { state: SaveState, error: SaveError | null, savedAt: number | null, onRetry: () => void }
) {
    const [now, setNow] = useState(() => Date.now())
    useEffect(() => {
        const timer = setInterval(() => setNow(Date.now()), 30_000)
        return () => clearInterval(timer)
    }, [])

    return (
        <span className="inline-flex items-center gap-1.5 text-xs text-muted">
            <span role="status" className={state === 'error' || state === 'invalid' ? 'inline-flex items-center gap-1 text-danger' : 'inline-flex items-center gap-1'}>
                <Icon
                    name={state === 'error' || state === 'invalid' ? 'triangle-alert' : state === 'saving' ? 'loader-circle' : 'cloud-check'}
                    size={12}
                    className={state === 'saving' ? 'animate-spin' : undefined}
                />
                {state === 'saving' ? 'Enregistrement…'
                    : state === 'invalid' ? 'Non enregistré : corrige les erreurs du panneau'
                        : state === 'error' && error ? ERROR_TEXT[error]
                            : `Enregistré${savedAt ? ago(savedAt, now) : ''}`}
            </span>
            {state === 'error' && (
                <button type="button" onClick={onRetry} className="cursor-pointer font-medium text-primary-text underline-offset-2 hover:underline">
                    Réessayer
                </button>
            )}
        </span>
    )
}
