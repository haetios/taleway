'use client'

import { useCallback, useEffect, useMemo, useState } from "react"
import { api } from "@/lib/api-client"
import type { StoryGraph } from "@/story/format"

const DELAY_MS = 1000

/** `invalid` : saisie invalide dans le panneau, rien n'est envoyé tant qu'elle n'est pas corrigée. */
export type SaveState = 'saved' | 'saving' | 'error' | 'invalid'
/** `unpublishable` : histoire publiée que la modification rendrait incomplète (409, docs/STORY-GRAPH.md). */
export type SaveError = 'failed' | 'unpublishable'

/**
 * Sauvegarde automatique du graphe (décision PO 2026-12-04) : PUT /api/story/{slug} ~1 s après la dernière
 * modification, une requête à la fois ; suspendue tant que `blocked` (saisie invalide dans le panneau). Un échec n'est pas réessayé en boucle : il le sera à la modification
 * suivante, ou par `retry()`. Tant qu'il reste une modification non enregistrée, quitter la page demande
 * confirmation au navigateur (`beforeunload`).
 */
export function useAutosave(slug: string, graph: StoryGraph, { blocked = false }: { blocked?: boolean } = {}) {
    const json = useMemo(() => JSON.stringify(graph), [graph])
    const [saved, setSaved] = useState(json)
    const [saving, setSaving] = useState(false)
    const [failure, setFailure] = useState<{ json: string, error: SaveError } | null>(null)
    const [savedAt, setSavedAt] = useState<number | null>(null)

    const save = useCallback(async (body: string) => {
        setSaving(true)
        const result = await api(`/story/${slug}`, { method: 'PUT', body: { graph: JSON.parse(body) as StoryGraph } })
        setSaving(false)
        if (result.ok) {
            setSaved(body)
            setFailure(null)
            setSavedAt(Date.now())
        } else {
            setFailure({ json: body, error: result.status === 409 ? 'unpublishable' : 'failed' })
        }
    }, [slug])

    const dirty = json !== saved
    // L'échec ne concerne que l'état envoyé : une nouvelle modification relance la sauvegarde automatique
    const error = failure?.json === json ? failure.error : null

    useEffect(() => {
        if (!dirty || saving || error || blocked) return
        const timer = setTimeout(() => void save(json), DELAY_MS)
        return () => clearTimeout(timer)
    }, [json, dirty, saving, error, blocked, save])

    useEffect(() => {
        if (!dirty && !blocked) return
        const confirmLeave = (event: BeforeUnloadEvent) => event.preventDefault()
        window.addEventListener('beforeunload', confirmLeave)
        return () => window.removeEventListener('beforeunload', confirmLeave)
    }, [dirty, blocked])

    const state: SaveState = saving ? 'saving' : blocked ? 'invalid' : error ? 'error' : dirty ? 'saving' : 'saved'
    return { state, error, dirty: dirty || blocked, savedAt, retry: () => void save(json) }
}
