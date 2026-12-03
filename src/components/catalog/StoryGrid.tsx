'use client'

import { useCallback, useEffect, useRef, useState } from "react"
import { Button } from "@/components/ui/Button"
import { api } from "@/lib/api-client"
import type { StoryCategory } from "@/lib/story-categories"
import { GRID_CLASSES, StoryCard, StoryCardSkeleton, toCardData, type StoryCardData } from "./StoryCard"

/** Filtres de GET /api/story : recherche de l'accueil, ou `authors` (ids) pour la page auteur. */
export type GridFilters = { title?: string, author?: string, category?: StoryCategory, authors?: string[] }

type Status = 'idle' | 'loading' | 'error'

/** Squelettes affichés pendant le chargement de la page suivante (une ligne pleine en 4 colonnes). */
const SKELETONS = 4

/** Déclenche le chargement un peu avant le bas de la grille. */
const PRELOAD_MARGIN = '0px 0px 600px 0px'

/**
 * Grille + scroll infini (docs/DESIGN.md §5 « Accueil »). La 1re page est rendue côté serveur
 * (Catalog) ; les suivantes viennent de GET /api/story?cursor=… quand la sentinelle approche
 * du viewport, ou via « Charger plus » (clavier). Remonter le composant (key = recherche)
 * pour repartir de zéro quand la recherche change.
 */
export function StoryGrid(
    { initialStories, initialCursor, filters, showAuthor = true }:
    {
        initialStories: StoryCardData[]
        initialCursor: number | null
        filters: GridFilters
        /** Ligne « par @pseudo » des cartes (masquée sur la page auteur) */
        showAuthor?: boolean
    }
) {
    const [stories, setStories] = useState(initialStories)
    const [cursor, setCursor] = useState(initialCursor)
    const [status, setStatus] = useState<Status>('idle')
    const sentinelRef = useRef<HTMLDivElement>(null)
    // Verrou synchrone : l'observer et le bouton peuvent déclencher dans le même tick
    const loadingRef = useRef(false)

    // Clé stable du tableau `authors` (nouvelle référence à chaque rendu du parent)
    const authorsKey = filters.authors?.join(',')

    const loadMore = useCallback(async () => {
        if (loadingRef.current || cursor === null) return
        loadingRef.current = true
        setStatus('loading')

        const params = new URLSearchParams({ cursor: String(cursor) })
        if (filters.title) params.set('title', filters.title)
        if (filters.author) params.set('author', filters.author)
        if (filters.category) params.set('categories', filters.category)
        if (authorsKey) params.set('authors', authorsKey)

        const result = await api<StoryCardData[], { nextCursor: number | null }>(`/story?${params}`)
        loadingRef.current = false

        if (!result.ok || !result.data || !result.meta) {
            setStatus('error')
            return
        }
        const page = result.data.map(toCardData)
        setStories((current) => [...current, ...page])
        setCursor(result.meta.nextCursor)
        setStatus('idle')
    }, [cursor, filters.title, filters.author, filters.category, authorsKey])

    // Chargement automatique : nouvel observer après chaque page (son 1er rappel relance si la sentinelle est
    // encore visible, ex. grand écran). Pas de relance automatique après un échec : « Réessayer ».
    useEffect(() => {
        const sentinel = sentinelRef.current
        if (!sentinel || status !== 'idle' || cursor === null) return
        const observer = new IntersectionObserver(
            (entries) => { if (entries.some((entry) => entry.isIntersecting)) void loadMore() },
            { rootMargin: PRELOAD_MARGIN },
        )
        observer.observe(sentinel)
        return () => observer.disconnect()
    }, [status, cursor, loadMore])

    const loading = status === 'loading'

    return (
        <div className="flex flex-col gap-6">
            <ul className={GRID_CLASSES} aria-busy={loading || undefined}>
                {stories.map((story) => (
                    <li key={story.id}><StoryCard story={story} showAuthor={showAuthor} /></li>
                ))}
                {loading && Array.from({ length: SKELETONS }, (_, i) => (
                    <li key={`skeleton-${i}`} aria-hidden="true"><StoryCardSkeleton /></li>
                ))}
            </ul>

            <div ref={sentinelRef} className="flex flex-col items-center gap-3">
                {status === 'error' ? (
                    <>
                        <p role="alert" className="text-sm text-muted">Impossible de charger la suite du catalogue.</p>
                        <Button variant="secondary" icon="repeat" onClick={() => void loadMore()}>Réessayer</Button>
                    </>
                ) : cursor !== null && (
                    <Button variant="secondary" loading={loading} onClick={() => void loadMore()}>Charger plus</Button>
                )}
            </div>
        </div>
    )
}
