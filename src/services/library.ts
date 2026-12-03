import { and, desc, eq } from "drizzle-orm"
import { db } from "@/db"
import { bookmarks, profiles, stories, StoryStatus } from "@/db/schema"

/**
 * Bibliothèque d'un lecteur (docs/DESIGN.md §5 « Bibliothèque ») : les histoires PUBLIÉES qu'il a
 * commencées (un marque-page), de la plus récemment lue à la plus ancienne (`updatedAt` du marque-page,
 * mis à jour à chaque sauvegarde). Pas de pagination : une ligne par histoire lue.
 * Partagé par GET /api/bookmark (docs/API.yml, `LibraryItem`) et la page /library.
 */
export async function listLibrary(profileId: string) {
    return db
        .select({
            id: stories.id,
            slug: stories.slug,
            title: stories.title,
            category: stories.category,
            coverUrl: stories.coverUrl,
            /** null : auteur supprimé */
            authorUsername: profiles.username,
            nodeId: bookmarks.nodeId,
            /** Dernière lecture = dernière sauvegarde du marque-page */
            readAt: bookmarks.updatedAt,
        })
        .from(bookmarks)
        .innerJoin(stories, eq(stories.id, bookmarks.storyId))
        .leftJoin(profiles, eq(profiles.id, stories.profileId))
        .where(and(eq(bookmarks.profileId, profileId), eq(stories.status, StoryStatus.published)))
        .orderBy(desc(bookmarks.updatedAt), desc(bookmarks.id))
}
