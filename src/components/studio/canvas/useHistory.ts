'use client'

import { useCallback, useEffect, useRef, useState } from "react"

const LIMIT = 100
/** Frappes successives dans un même champ (même clé) espacées de moins d'1 s = une seule étape */
const MERGE_MS = 1000

/**
 * Annuler / rétablir par instantanés. `commit(key?)` mémorise l'état courant AVANT une modification ;
 * `restore` réapplique un instantané. Compteurs exposés pour l'état des boutons.
 */
export function useHistory<T>(current: T, restore: (snapshot: T) => void) {
    const past = useRef<T[]>([])
    const future = useRef<T[]>([])
    const latest = useRef({ current, restore })
    useEffect(() => {
        latest.current = { current, restore }
    })
    const lastCommit = useRef({ key: '', at: 0 })
    const [counts, setCounts] = useState({ undo: 0, redo: 0 })
    const sync = useCallback(() => setCounts({ undo: past.current.length, redo: future.current.length }), [])

    const commit = useCallback((key = '') => {
        const now = Date.now()
        const merge = key !== '' && key === lastCommit.current.key && now - lastCommit.current.at < MERGE_MS
        lastCommit.current = { key, at: now }
        if (merge) return
        past.current = [...past.current.slice(-(LIMIT - 1)), latest.current.current]
        future.current = []
        sync()
    }, [sync])

    const undo = useCallback(() => {
        const previous = past.current.at(-1)
        if (previous === undefined) return
        past.current = past.current.slice(0, -1)
        future.current = [latest.current.current, ...future.current]
        lastCommit.current = { key: '', at: 0 }
        latest.current.restore(previous)
        sync()
    }, [sync])

    const redo = useCallback(() => {
        const [next, ...rest] = future.current
        if (next === undefined) return
        future.current = rest
        past.current = [...past.current, latest.current.current]
        lastCommit.current = { key: '', at: 0 }
        latest.current.restore(next)
        sync()
    }, [sync])

    /** Réécrit tous les instantanés (ex. média supprimé partout : ses blocs ne doivent revenir par aucune annulation). */
    const rewrite = useCallback((fn: (snapshot: T) => T) => {
        past.current = past.current.map(fn)
        future.current = future.current.map(fn)
    }, [])

    return { commit, undo, redo, rewrite, canUndo: counts.undo > 0, canRedo: counts.redo > 0 }
}
