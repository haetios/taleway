import { and, desc, eq, ne } from "drizzle-orm"
import { db } from "@/db"
import { stories, StoryStatus } from "@/db/schema"
import { createStoryGraph } from "@/story/create"
import type { StoryGraph } from "@/story/format"
import { storyGraphSchema } from "@/story/schema"
import { storyWithoutGraph } from "@/types/story-without-graph"

/**
 * Histoires d'un auteur côté studio : liste « Mes histoires » (partagée avec GET /api/profile/stories)
 * et ouverture du canevas. Les archivées sont exclues partout.
 */

const ownStory = (profileId: string) => and(eq(stories.profileId, profileId), ne(stories.status, StoryStatus.archived))

/** Ses histoires non archivées (sans graphe), plus récemment modifiée d'abord. */
export async function listOwnStories(profileId: string) {
    return db.select(storyWithoutGraph).from(stories).where(ownStory(profileId)).orderBy(desc(stories.updatedAt))
}

type StudioStory = { slug: string, title: string, graph: StoryGraph }

/**
 * Histoire à ouvrir dans le canevas, ou null (inconnue, archivée ou d'un autre auteur).
 * Graphe stocké illisible (ancien `{}`) → ouvert comme une histoire neuve (Début seul).
 */
export async function getStudioStory(profileId: string, slug: string): Promise<StudioStory | null> {
    const [story] = await db
        .select({ slug: stories.slug, title: stories.title, graph: stories.graph })
        .from(stories)
        .where(and(eq(stories.slug, slug), ownStory(profileId)))
    if (!story) return null
    return { ...story, graph: storyGraphSchema.safeParse(story.graph).data ?? createStoryGraph() }
}
