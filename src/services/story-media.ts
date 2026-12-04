import { and, desc, eq, inArray, isNotNull, isNull, lt, ne, sql } from "drizzle-orm"
import { db } from "@/db"
import { stories, StoryStatus, storyMedia, type StoryMedia } from "@/db/schema"
import { detectMime, MEDIA_LIMITS, MEDIA_SNIFF_BYTES, maxBytes, mediaKind, normalizeMime, type MediaKind } from "@/lib/media-files"
import { getSupabaseAdminClient } from "@/lib/supabase"
import type { StoryGraph } from "@/story/format"
import { removeMedia } from "@/story/media"
import { storyGraphSchema } from "@/story/schema"
import type { ReserveMediaSchema } from "@/validations/schemas/media"

/**
 * Médiathèque d'une histoire (ADR 0039, docs/API.yml « Media »). Les fichiers vont du navigateur à Supabase
 * Storage par une URL signée (une fonction Vercel refuse les corps de plus de 4,5 Mo) : POST réserve la place
 * (ligne `ready_at` null, comptée dans le quota), le navigateur envoie, PUT contrôle le fichier réel.
 * Espace `story-media` public, chemins `{storyId}/{uuid}` impossibles à deviner. Seul l'auteur d'une histoire
 * non archivée gère ses médias ; toute écriture est contrainte sur cette histoire (erreur n°15).
 */

const MEDIA_BUCKET = 'story-media'
/** Réservation jamais validée : effacée (ligne et fichier éventuel) au prochain envoi sur l'histoire. */
const PENDING_TTL_MS = 60 * 60 * 1000

export type MediaDto = { id: string, kind: MediaKind, name: string, mime: string, size: number, url: string, createdAt: string }
export type MediaQuota = { used: number, quota: number }
type Executor = Pick<typeof db, 'select'>

const bucket = () => getSupabaseAdminClient().storage.from(MEDIA_BUCKET)
/** URL publique d'un fichier de l'espace `story-media` (lien secret : chemin impossible à deviner). */
export const mediaPublicUrl = (path: string) => bucket().getPublicUrl(path).data.publicUrl

function toMediaDto(media: StoryMedia): MediaDto {
    return {
        id: media.id,
        kind: media.kind,
        name: media.name,
        mime: media.mime,
        size: media.size,
        url: mediaPublicUrl(media.path),
        createdAt: media.createdAt.toISOString(),
    }
}

/** Fichiers effacés après coup (hors transaction) : un échec laisse un fichier orphelin, jamais une erreur au client. */
export async function removeMediaFiles(paths: string[]) {
    if (paths.length === 0) return
    const { error } = await bucket().remove(paths)
    if (error) console.error('[story-media] effacement des fichiers', error)
}

const ownStudioStory = (profileId: string, slug: string) =>
    and(eq(stories.slug, slug), eq(stories.profileId, profileId), ne(stories.status, StoryStatus.archived))

async function findStoryId(executor: Executor, profileId: string, slug: string): Promise<number | null> {
    const [story] = await executor.select({ id: stories.id }).from(stories).where(ownStudioStory(profileId, slug))
    return story?.id ?? null
}

async function usedBytes(executor: Executor, storyId: number): Promise<number> {
    const [row] = await executor
        .select({ used: sql<string>`coalesce(sum(${storyMedia.size}), 0)` })
        .from(storyMedia)
        .where(eq(storyMedia.storyId, storyId))
    return Number(row.used)
}

/** Médias validés (plus récents d'abord) et occupation du quota (réservations comprises). */
export async function listStoryMedia(profileId: string, slug: string): Promise<{ data: MediaDto[], meta: MediaQuota } | null> {
    const storyId = await findStoryId(db, profileId, slug)
    if (storyId === null) return null
    return listMediaOf(storyId)
}

export async function listMediaOf(storyId: number): Promise<{ data: MediaDto[], meta: MediaQuota }> {
    const [rows, used] = await Promise.all([
        db.select().from(storyMedia)
            .where(and(eq(storyMedia.storyId, storyId), isNotNull(storyMedia.readyAt)))
            .orderBy(desc(storyMedia.createdAt), desc(storyMedia.id)),
        usedBytes(db, storyId),
    ])
    return { data: rows.map(toMediaDto), meta: { used, quota: MEDIA_LIMITS.storyQuotaBytes } }
}

type ReserveResult =
    | { ok: true, id: string, uploadUrl: string, mime: string }
    /** Storage indisponible (URL d'envoi non créée) : réservation annulée */
    | { ok: false, reason: 'not-found' | 'quota' | 'storage' }
    | { ok: false, reason: 'invalid', detail: string }

/** Étape 1 : contrôle type, taille et quota, réserve la place, renvoie l'URL d'envoi signée. */
export async function reserveMedia(profileId: string, slug: string, file: ReserveMediaSchema): Promise<ReserveResult> {
    const mime = normalizeMime(file.mime)
    const kind = mediaKind(mime)
    if (!kind) return { ok: false, reason: 'invalid', detail: 'Unsupported media type' }
    if (file.size > maxBytes(kind)) return { ok: false, reason: 'invalid', detail: `File too large (max ${maxBytes(kind)} bytes)` }

    const outcome = await db.transaction(async (tx) => {
        // Verrou sur l'histoire : deux réservations simultanées ne dépassent pas le quota
        const [story] = await tx.select({ id: stories.id }).from(stories).where(ownStudioStory(profileId, slug)).for('update')
        if (!story) return { reason: 'not-found' as const }

        const expired = await tx.delete(storyMedia)
            .where(and(eq(storyMedia.storyId, story.id), isNull(storyMedia.readyAt), lt(storyMedia.createdAt, new Date(Date.now() - PENDING_TTL_MS))))
            .returning({ path: storyMedia.path })

        if (await usedBytes(tx, story.id) + file.size > MEDIA_LIMITS.storyQuotaBytes) {
            return { reason: 'quota' as const, expired }
        }

        const id = crypto.randomUUID()
        const path = `${story.id}/${crypto.randomUUID()}`
        await tx.insert(storyMedia).values({ id, storyId: story.id, kind, name: file.name, mime, size: file.size, path })
        return { reason: null, id, path, storyId: story.id, expired }
    })

    if ('expired' in outcome && outcome.expired) await removeMediaFiles(outcome.expired.map((row) => row.path))
    if (outcome.reason === 'not-found' || outcome.reason === 'quota') return { ok: false, reason: outcome.reason }

    const { data, error } = await bucket().createSignedUploadUrl(outcome.path)
    if (error || !data) {
        console.error('[story-media] URL d\'envoi signée', error)
        await db.delete(storyMedia).where(and(eq(storyMedia.id, outcome.id), eq(storyMedia.storyId, outcome.storyId)))
        return { ok: false, reason: 'storage' }
    }
    return { ok: true, id: outcome.id, uploadUrl: data.signedUrl, mime }
}

/** Taille réelle et premiers octets du fichier envoyé (requête partielle sur le lien public), ou null s'il manque. */
async function inspectUploadedFile(path: string): Promise<{ size: number, contentType: string, head: Uint8Array } | null> {
    const res = await fetch(mediaPublicUrl(path), { headers: { Range: `bytes=0-${MEDIA_SNIFF_BYTES - 1}` }, cache: 'no-store' })
    if (res.status !== 200 && res.status !== 206) return null
    const head = new Uint8Array(await res.arrayBuffer())
    // 206 : « bytes 0-15/TOTAL » ; 200 (fichier plus court que la plage) : tout le fichier est là
    const total = res.status === 206 ? Number(res.headers.get('content-range')?.split('/')[1]) : head.length
    if (!Number.isSafeInteger(total)) return null
    return { size: total, contentType: res.headers.get('content-type')?.split(';')[0].trim() ?? '', head }
}

type ConfirmResult =
    | { ok: true, media: MediaDto }
    | { ok: false, reason: 'not-found' }
    | { ok: false, reason: 'invalid', detail: string }

/**
 * Étape 3 : le fichier doit exister, rester sous la limite de son type et sous le quota (taille réelle),
 * et son contenu doit être celui du type annoncé. Refusé → fichier et réservation effacés. Déjà validé → tel quel.
 */
export async function confirmMedia(profileId: string, slug: string, mediaId: string): Promise<ConfirmResult> {
    const storyId = await findStoryId(db, profileId, slug)
    if (storyId === null) return { ok: false, reason: 'not-found' }
    const [media] = await db.select().from(storyMedia).where(and(eq(storyMedia.id, mediaId), eq(storyMedia.storyId, storyId)))
    if (!media) return { ok: false, reason: 'not-found' }
    if (media.readyAt) return { ok: true, media: toMediaDto(media) }

    const reject = async (detail: string): Promise<ConfirmResult> => {
        await db.delete(storyMedia).where(and(eq(storyMedia.id, media.id), eq(storyMedia.storyId, storyId), isNull(storyMedia.readyAt)))
        await removeMediaFiles([media.path])
        return { ok: false, reason: 'invalid', detail }
    }

    const file = await inspectUploadedFile(media.path)
    if (!file) return reject('File not uploaded')
    if (file.size > maxBytes(media.kind)) return reject(`File too large (max ${maxBytes(media.kind)} bytes)`)
    if (detectMime(file.head) !== media.mime || file.contentType !== media.mime) return reject('File content does not match its type')

    const confirmed = await db.transaction(async (tx) => {
        await tx.select({ id: stories.id }).from(stories).where(eq(stories.id, storyId)).for('update')
        // Quota recalculé avec la taille réelle (la réservation comptait la taille annoncée)
        if (await usedBytes(tx, storyId) - media.size + file.size > MEDIA_LIMITS.storyQuotaBytes) return 'quota' as const
        const [row] = await tx.update(storyMedia)
            .set({ size: file.size, readyAt: new Date() })
            .where(and(eq(storyMedia.id, media.id), eq(storyMedia.storyId, storyId), isNull(storyMedia.readyAt)))
            .returning()
        // Déjà validé par une requête parallèle, ou réservation disparue entre-temps (purge, suppression)
        return row ?? (await tx.select().from(storyMedia).where(and(eq(storyMedia.id, media.id), eq(storyMedia.storyId, storyId))))[0] ?? null
    })
    if (confirmed === 'quota') return reject('Story media quota exceeded')
    if (!confirmed) return { ok: false, reason: 'not-found' }
    return { ok: true, media: toMediaDto(confirmed) }
}

/**
 * Supprime un média partout : ses blocs sont retirés du graphe (pages et fins) dans la même transaction que la
 * ligne, puis le fichier est effacé. Le retrait d'un bloc n'ajoute aucun diagnostic : une histoire publiée le reste.
 */
export async function deleteMedia(profileId: string, slug: string, mediaId: string): Promise<boolean> {
    const path = await db.transaction(async (tx) => {
        const [story] = await tx.select({ id: stories.id, graph: stories.graph }).from(stories).where(ownStudioStory(profileId, slug)).for('update')
        if (!story) return null
        const [deleted] = await tx.delete(storyMedia)
            .where(and(eq(storyMedia.id, mediaId), eq(storyMedia.storyId, story.id)))
            .returning({ path: storyMedia.path })
        if (!deleted) return null

        const graph = storyGraphSchema.safeParse(story.graph).data
        if (graph) {
            await tx.update(stories).set({ graph: removeMedia(graph, mediaId) })
                .where(and(eq(stories.id, story.id), eq(stories.profileId, profileId)))
        }
        return deleted.path
    })
    if (path === null) return false
    await removeMediaFiles([path])
    return true
}

/**
 * Intégrité 7 (docs/STORY-GRAPH.md) : chaque bloc image / son cite un média validé de l'histoire, du même type.
 * À appeler dans la transaction de la sauvegarde.
 */
export async function graphMediaAreValid(executor: Executor, storyId: number, graph: StoryGraph): Promise<boolean> {
    const cited = new Map<string, MediaKind>()
    for (const node of graph.nodes) {
        if (node.type !== 'page' && node.type !== 'end') continue
        for (const block of node.data.blocks) {
            if (block.type !== 'image' && block.type !== 'sound') continue
            const kind: MediaKind = block.type
            if (cited.get(block.media) && cited.get(block.media) !== kind) return false
            cited.set(block.media, kind)
        }
    }
    if (cited.size === 0) return true

    const ids = [...cited.keys()]
    // Un id cité qui n'est pas un UUID ne peut pas être un média (et ferait échouer la requête)
    if (!ids.every((id) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))) return false
    const rows = await executor
        .select({ id: storyMedia.id, kind: storyMedia.kind })
        .from(storyMedia)
        .where(and(eq(storyMedia.storyId, storyId), inArray(storyMedia.id, ids), isNotNull(storyMedia.readyAt)))
    return rows.length === ids.length && rows.every((row) => cited.get(row.id) === row.kind)
}

/** Chemins de tous les médias des histoires d'un auteur (suppression du compte). */
export async function mediaPathsOfAuthor(executor: Executor, profileId: string): Promise<string[]> {
    const rows = await executor
        .select({ path: storyMedia.path })
        .from(storyMedia)
        .innerJoin(stories, eq(stories.id, storyMedia.storyId))
        .where(eq(stories.profileId, profileId))
    return rows.map((row) => row.path)
}
