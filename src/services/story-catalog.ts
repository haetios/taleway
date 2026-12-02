import { and, count, desc, eq, ilike, inArray, lt, type SQL } from "drizzle-orm"
import { db } from "@/db"
import { profiles, stories, StoryStatus } from "@/db/schema"
import { CATALOG_PAGE_SIZE } from "@/lib/catalog-pagination"
import type { StoryCategory } from "@/lib/story-categories"
import { storyWithoutGraph } from "@/types/story-without-graph"

export type CatalogFilters = {
    /** Sous-chaîne du titre, insensible à la casse */
    title?: string
    /** Sous-chaîne du pseudo de l'auteur, insensible à la casse */
    author?: string
    categories?: StoryCategory[]
    /** Ids de profils auteurs */
    authors?: string[]
    limit?: number
    /** Id de la dernière histoire de la page précédente (pagination keyset) */
    cursor?: number
}

/** Échappe les jokers LIKE (`%`, `_`, et `\`, caractère d'échappement par défaut de Postgres) : recherche littérale. */
function containsPattern(value: string): string {
    return `%${value.replace(/[\\%_]/g, (char) => `\\${char}`)}%`
}

/**
 * Catalogue : histoires publiées (sans le graphe) + pseudo de l'auteur (null si supprimé),
 * plus récentes d'abord (id décroissant). Pagination keyset sur l'id : une histoire publiée
 * entre deux pages ne provoque ni doublon ni saut. `total` ignore le curseur.
 * Contrat : docs/API.yml (GET /api/story).
 */
export async function listPublishedStories({ title, author, categories, authors, limit = CATALOG_PAGE_SIZE, cursor }: CatalogFilters) {
    const conditions: SQL[] = [eq(stories.status, StoryStatus.published)]
    if (title) conditions.push(ilike(stories.title, containsPattern(title)))
    if (author) conditions.push(ilike(profiles.username, containsPattern(author)))
    if (categories?.length) conditions.push(inArray(stories.category, categories))
    if (authors?.length) conditions.push(inArray(stories.profileId, authors))
    const filters = and(...conditions)

    const [rows, [{ total }]] = await Promise.all([
        db
            .select({ ...storyWithoutGraph, authorUsername: profiles.username })
            .from(stories)
            .leftJoin(profiles, eq(profiles.id, stories.profileId))
            .where(cursor ? and(filters, lt(stories.id, cursor)) : filters)
            .orderBy(desc(stories.id))
            .limit(limit + 1), // une de plus : savoir s'il reste une page sans requête supplémentaire
        db
            .select({ total: count() })
            .from(stories)
            .leftJoin(profiles, eq(profiles.id, stories.profileId))
            .where(filters),
    ])

    const hasMore = rows.length > limit
    const data = hasMore ? rows.slice(0, limit) : rows

    return {
        data,
        meta: { nextCursor: hasMore ? data[data.length - 1].id : null, total },
    }
}

export type CatalogItem = Awaited<ReturnType<typeof listPublishedStories>>['data'][number]
