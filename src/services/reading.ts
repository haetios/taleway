import { and, eq, isNotNull, sql } from "drizzle-orm"
import { db } from "@/db"
import { bookmarks, stories, StoryStatus, storyMedia } from "@/db/schema"
import { sealReadingState, openReadingState } from "@/lib/reading-token"
import { choicesFor, choose, resumeReading, startReading, type ReadingState } from "@/story/engine"
import type { StoryGraph } from "@/story/format"
import { readerView, type ReaderPage } from "@/story/reader-view"
import { storyGraphSchema } from "@/story/schema"
import type { ReadSchema } from "@/validations/schemas/read"
import { mediaPublicUrl } from "./story-media"

/**
 * Lecture d'une histoire publiée (ADR 0040, docs/API.yml `/api/read/{slug}`) : le moteur tourne ici, le lecteur ne
 * reçoit que la page courante (`ReaderPage`) — jamais le graphe, une condition brute, une branche non choisie d'un
 * `{{si}}` ni une variable cachée. Connecté : l'état est le marque-page (écrit à chaque page). Sans compte : l'état
 * voyage dans un jeton chiffré (`@/lib/reading-token`).
 */

export type { ReaderBlock, ReaderPage } from "@/story/reader-view"

/** Histoire publiée telle que la page du lecteur en a besoin ; `graph` null si le graphe stocké est illisible. */
export type ReadableStory = {
    id: number
    slug: string
    title: string
    blurb: string | null
    coverUrl: string | null
    graph: StoryGraph | null
}

type MediaIndex = Map<string, { kind: 'image' | 'sound', url: string }>

/** Histoire publiée (ni brouillon, même pour son auteur, ni archivée) ; null sinon. */
export async function findReadableStory(slug: string): Promise<ReadableStory | null> {
    const [story] = await db
        .select({
            id: stories.id,
            slug: stories.slug,
            title: stories.title,
            blurb: stories.blurb,
            coverUrl: stories.coverUrl,
            graph: stories.graph,
        })
        .from(stories)
        .where(and(eq(stories.slug, slug), eq(stories.status, StoryStatus.published)))
    if (!story) return null
    return { ...story, graph: storyGraphSchema.safeParse(story.graph).data ?? null }
}

/** Existence d'une histoire publiée (proxy : vrai 404 avant le rendu, erreur n°30). */
export async function isReadable(slug: string): Promise<boolean> {
    const [story] = await db
        .select({ id: stories.id })
        .from(stories)
        .where(and(eq(stories.slug, slug), eq(stories.status, StoryStatus.published)))
    return Boolean(story)
}

async function mediaIndex(storyId: number): Promise<MediaIndex> {
    const rows = await db
        .select({ id: storyMedia.id, kind: storyMedia.kind, path: storyMedia.path })
        .from(storyMedia)
        .where(and(eq(storyMedia.storyId, storyId), isNotNull(storyMedia.readyAt)))
    return new Map(rows.map((row) => [row.id, { kind: row.kind, url: mediaPublicUrl(row.path) }]))
}

/** Vue de la page courante (seulement ce que le lecteur voit) ; jeton joint pour un lecteur sans compte. */
function readerPage(graph: StoryGraph, state: ReadingState, media: MediaIndex, token: string | null): ReaderPage {
    return { ...readerView(graph, state, (id) => media.get(id)), state: token }
}

async function savedState(profileId: string, storyId: number): Promise<unknown> {
    const [bookmark] = await db
        .select({ nodeId: bookmarks.nodeId, variables: bookmarks.variables, taken: bookmarks.taken })
        .from(bookmarks)
        .where(and(eq(bookmarks.profileId, profileId), eq(bookmarks.storyId, storyId)))
    return bookmark ?? null
}

/**
 * Page du marque-page d'un connecté, SANS rien écrire (reprise directe à l'ouverture de /read/{slug}) ; null s'il
 * n'a pas de marque-page sur cette histoire ou s'il ne mène plus à une page (graphe modifié).
 */
export async function bookmarkedPage(story: ReadableStory, profileId: string): Promise<ReaderPage | null> {
    if (!story.graph) return null
    const state = resumeReading(story.graph, await savedState(profileId, story.id))
    return state ? readerPage(story.graph, state, await mediaIndex(story.id), null) : null
}

export type ReadResult =
    | { ok: true, page: ReaderPage }
    | { ok: false, reason: 'not-found' | 'choice-unavailable' | 'unreadable' }

/**
 * Une étape de lecture : état courant (début si `restart` ; connecté : marque-page, sinon jeton adopté, sinon
 * début ; sans compte : jeton valide, sinon début), puis le choix éventuel. Sauvegarde l'état résultant
 * (marque-page du connecté) ; sans compte, il est renvoyé chiffré.
 */
export async function readStep(slug: string, profileId: string | null, input: ReadSchema): Promise<ReadResult> {
    const story = await findReadableStory(slug)
    if (!story) return { ok: false, reason: 'not-found' }
    const { graph } = story
    if (!graph) return { ok: false, reason: 'unreadable' }

    const fromToken = () => {
        const opened = input.state ? openReadingState(story.id, input.state) : null
        return opened ? resumeReading(graph, opened) : null
    }
    let state: ReadingState | null = null
    if (!input.restart) {
        state = (profileId ? resumeReading(graph, await savedState(profileId, story.id)) : null) ?? fromToken()
    }
    state ??= startReading(graph)
    if (!state) return { ok: false, reason: 'unreadable' }

    if (input.choice !== undefined) {
        const next = choose(graph, state, input.choice)
        if (!next) {
            // Choix disponible mais qui ne mène à aucune page (boucle d'aiguillages…) : histoire illisible ici
            const offered = choicesFor(graph, state).some((view) => view.edge.id === input.choice && view.status === 'available')
            return { ok: false, reason: offered ? 'unreadable' : 'choice-unavailable' }
        }
        state = next
    }

    if (profileId) {
        await db.insert(bookmarks)
            .values({ storyId: story.id, profileId, nodeId: state.nodeId, variables: state.variables, taken: state.taken })
            .onConflictDoUpdate({
                target: [bookmarks.profileId, bookmarks.storyId],
                // updatedAt = date de dernière lecture (tri de la bibliothèque), horloge de la base
                set: { nodeId: state.nodeId, variables: state.variables, taken: state.taken, updatedAt: sql`now()` },
            })
    }

    const token = profileId ? null : sealReadingState(story.id, state)
    return { ok: true, page: readerPage(graph, state, await mediaIndex(story.id), token) }
}
