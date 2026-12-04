import { db } from "@/db"
import { stories, StoryStatus, type Story } from "@/db/schema"
import { diagnose } from "@/story/diagnostics"
import type { StoryGraph } from "@/story/format"
import { storyGraphSchema } from "@/story/schema"
import type { EditStorySchema } from "@/validations/schemas/edit-story"
import { and, eq } from "drizzle-orm"
import { graphMediaAreValid } from "./story-media"

export type StoryEditionResult =
    | { ok: true, story: Story }
    | { ok: false, reason: 'not-found' }
    /** Un bloc image / son cite un média qui n'est pas un média validé de cette histoire, du même type (intégrité 7). */
    | { ok: false, reason: 'invalid-media' }
    /** L'histoire serait publiée avec des diagnostics (codes distincts, pour le `detail`). */
    | { ok: false, reason: 'not-publishable', codes: string[] }

/**
 * Modifie une histoire de `profileId` (PUT /api/story/{slug}).
 *
 * Règle de publication (décision PO 2026-12-04) : une histoire ne peut ni devenir ni rester publiée
 * avec un graphe qui a des diagnostics. On vérifie l'état RÉSULTANT (statut et graphe envoyés, sinon
 * ceux stockés) ; un graphe stocké illisible (ancien `{}`) n'est pas publiable. Une requête refusée ne
 * modifie rien. Médias (intégrité 7, ADR 0039) : un graphe envoyé ne cite que des médias validés de
 * l'histoire, du bon type. La ligne est verrouillée (`FOR UPDATE`) pendant le contrôle : deux PUT concurrents
 * (l'un publie, l'autre casse le graphe) ne peuvent pas aboutir à une histoire publiée incomplète.
 */
export async function editOwnStory(profileId: string, slug: string, changes: EditStorySchema): Promise<StoryEditionResult> {
    const ownStory = and(eq(stories.slug, slug), eq(stories.profileId, profileId))

    return db.transaction(async (tx) => {
        const [current] = await tx
            .select({ id: stories.id, status: stories.status, graph: stories.graph })
            .from(stories)
            .where(ownStory)
            .for('update')

        if (!current) return { ok: false, reason: 'not-found' }
        if (changes.graph && !(await graphMediaAreValid(tx, current.id, changes.graph))) return { ok: false, reason: 'invalid-media' }

        if ((changes.status ?? current.status) === StoryStatus.published) {
            const graph: StoryGraph | undefined = changes.graph ?? storyGraphSchema.safeParse(current.graph).data
            const diagnostics = graph ? diagnose(graph) : null
            if (!diagnostics || diagnostics.length > 0) {
                const codes = diagnostics ? [...new Set(diagnostics.map((diagnostic) => diagnostic.code))] : ['invalid-graph']
                return { ok: false, reason: 'not-publishable', codes }
            }
        }

        const [story] = await tx.update(stories).set(changes).where(ownStory).returning()
        return { ok: true, story }
    })
}
