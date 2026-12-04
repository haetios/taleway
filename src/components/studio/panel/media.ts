'use client'

import { createContext, useCallback, useContext, useState } from "react"
import { api } from "@/lib/api-client"
import { maxBytes, MEDIA_LIMITS, mediaKind, normalizeMime, type MediaKind } from "@/lib/media-files"
import type { MediaDto, MediaQuota } from "@/services/story-media"

/**
 * Médiathèque de l'histoire côté studio (ADR 0039, docs/DESIGN.md « Étape médias ») : liste, quota, envoi en
 * 3 étapes (POST réserve → PUT du fichier sur l'URL signée de Supabase Storage → PUT `{ status: 'ready' }`)
 * et suppression partout (l'éditeur retire les blocs du média de son état et de l'historique d'annulation).
 */

export type { MediaDto }
/** Types acceptés par un envoi : ceux d'un bloc (fenêtre « Choisir une image / un son ») ou les deux (onglet « Médias »). */
export type MediaAccept = MediaKind | 'any'

const MIB = 1024 * 1024
const FORMATS: Record<MediaAccept, string> = {
    image: 'JPEG, PNG, WebP ou GIF',
    sound: 'MP3, OGG ou M4A',
    any: 'JPEG, PNG, WebP, GIF, MP3, OGG ou M4A',
}
export const INPUT_ACCEPT: Record<MediaAccept, string> = {
    image: 'image/jpeg,image/png,image/webp,image/gif',
    sound: 'audio/mpeg,audio/ogg,audio/mp4,audio/x-m4a,.m4a',
    any: 'image/jpeg,image/png,image/webp,image/gif,audio/mpeg,audio/ogg,audio/mp4,audio/x-m4a,.m4a',
}

/** Type d'un fichier choisi : celui du navigateur, sinon déduit de l'extension (`.m4a` arrive parfois sans type). */
function mimeOf(file: File): string {
    if (file.type) return normalizeMime(file.type)
    return /\.m4a$/i.test(file.name) ? 'audio/mp4' : ''
}

/** Erreur d'envoi affichée, ou null si le fichier peut partir (mêmes règles que l'API). */
export function uploadError(file: File, accept: MediaAccept): string | null {
    const kind = mediaKind(mimeOf(file))
    if (!kind || (accept !== 'any' && kind !== accept)) return `Format non accepté (${FORMATS[accept]})`
    if (file.size > maxBytes(kind)) return `Fichier trop lourd (${maxBytes(kind) / MIB} Mo max)`
    return null
}

export type MediaLibrary = {
    items: MediaDto[]
    quota: MediaQuota
    /** Nom du fichier en cours d'envoi */
    uploading: string | null
    error: string | null
    clearError: () => void
    /** Envoie un fichier ; renvoie le média disponible, ou null (erreur affichée par `error`). */
    upload: (file: File, accept: MediaAccept) => Promise<MediaDto | null>
    /** Supprime le média partout ; false si l'API a refusé (erreur affichée). */
    remove: (id: string) => Promise<boolean>
}

export function useMediaLibrary(
    slug: string,
    initial: { data: MediaDto[], meta: MediaQuota },
    onRemoved: (id: string) => void,
): MediaLibrary {
    const [items, setItems] = useState(initial.data)
    const [quota, setQuota] = useState(initial.meta)
    const [uploading, setUploading] = useState<string | null>(null)
    const [error, setError] = useState<string | null>(null)

    const refresh = useCallback(async () => {
        const result = await api<MediaDto[], MediaQuota>(`/story/${slug}/media`)
        if (result.ok && result.data && result.meta) {
            setItems(result.data)
            setQuota(result.meta)
        }
    }, [slug])

    const upload = useCallback(async (file: File, accept: MediaAccept) => {
        setError(null)
        const invalid = uploadError(file, accept)
        if (invalid) {
            setError(invalid)
            return null
        }

        setUploading(file.name)
        try {
            const reserved = await api<{ id: string, uploadUrl: string, mime: string }>(`/story/${slug}/media`, {
                method: 'POST',
                body: { name: file.name, mime: mimeOf(file), size: file.size },
            })
            if (!reserved.ok || !reserved.data) {
                setError(reserved.status === 409
                    ? `Quota de l'histoire atteint (${MEDIA_LIMITS.storyQuotaBytes / MIB} Mo)`
                    : reserved.status === 429 ? 'Trop d\'envois : réessaie plus tard.' : 'Échec de l\'envoi, réessaie.')
                return null
            }

            const { id, uploadUrl, mime } = reserved.data
            const sent = await fetch(uploadUrl, { method: 'PUT', headers: { 'Content-Type': mime }, body: file }).catch(() => null)
            const ready = sent?.ok
                ? await api<MediaDto>(`/story/${slug}/media/${id}`, { method: 'PUT', body: { status: 'ready' } })
                : null
            if (!ready?.ok || !ready.data) {
                setError(ready?.status === 400 ? 'Fichier illisible ou différent de son format.' : 'Échec de l\'envoi, réessaie.')
                return null
            }
            return ready.data
        } finally {
            setUploading(null)
            await refresh()
        }
    }, [slug, refresh])

    const remove = useCallback(async (id: string) => {
        setError(null)
        const result = await api(`/story/${slug}/media/${id}`, { method: 'DELETE' })
        // 404 : déjà supprimé ailleurs — l'état local est aligné de la même façon
        if (!result.ok && result.status !== 404) {
            setError('Suppression impossible, réessaie.')
            return false
        }
        onRemoved(id)
        await refresh()
        return true
    }, [slug, refresh, onRemoved])

    return { items, quota, uploading, error, clearError: () => setError(null), upload, remove }
}

export const MediaContext = createContext<MediaLibrary | null>(null)

export function useMedia(): MediaLibrary {
    const value = useContext(MediaContext)
    if (!value) throw new Error('useMedia() hors du studio')
    return value
}

/** « Utilisé dans 2 blocs » / « Utilisé dans 1 bloc » / « Non utilisé ». */
export function usageLabel(count: number): string {
    if (count === 0) return 'Non utilisé'
    return `Utilisé dans ${count} bloc${count > 1 ? 's' : ''}`
}
