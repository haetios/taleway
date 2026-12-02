import { connection } from "next/server"
import { Button } from "@/components/ui/Button"
import { Chip } from "@/components/ui/Choice"
import { Skeleton } from "@/components/ui/Feedback"
import { parseSearchQuery, searchHref, withCategory } from "@/lib/search-query"
import { CATEGORY_KEYS, CATEGORY_LABELS, type StoryCategory } from "@/lib/story-categories"
import { listPublishedStories } from "@/services/story-catalog"
import { GRID_CLASSES, StoryCardSkeleton, toCardData } from "./StoryCard"
import { StoryGrid } from "./StoryGrid"

const countFormat = new Intl.NumberFormat('fr-FR')

/** « 1 histoire », « 26 histoires ». */
function storyCount(total: number): string {
    return `${countFormat.format(total)} ${total === 1 ? 'histoire' : 'histoires'}`
}

/**
 * Catalogue de l'accueil (docs/DESIGN.md §5 « Accueil — catalogue ») : compteur, chips de catégorie,
 * grille avec 1re page rendue côté serveur. Lit `?q=` (à placer sous <Suspense>, cacheComponents).
 */
export async function Catalog({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
    const raw = (await searchParams).q
    const q = (Array.isArray(raw) ? raw[0] : raw)?.trim() ?? ''
    const query = parseSearchQuery(q)

    // Requête au moment de la requête HTTP : le prefetch runtime fournit `searchParams` mais interdit
    // les valeurs instables (le driver Postgres appelle Math.random) — cf. CLAUDE.md erreur n°25
    await connection()
    const { data, meta } = await listPublishedStories({
        title: query.title,
        author: query.author,
        categories: query.category && [query.category],
    })

    return (
        <>
            <div className="mt-2 flex min-h-control-sm flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
                {q && <p className="text-foreground">Résultats pour «&nbsp;{q}&nbsp;»</p>}
                {meta.total > 0 && <p>{storyCount(meta.total)}</p>}
                {q && meta.total > 0 && (
                    <Button variant="ghost" size="sm" icon="x" href="/">Effacer la recherche</Button>
                )}
            </div>

            <CategoryChips q={q} active={query.category ?? null} />

            {data.length === 0 ? (
                <EmptyState searching={q !== ''} />
            ) : (
                <StoryGrid
                    // Nouvelle recherche = nouvelle liste (état du scroll infini remis à zéro)
                    key={q}
                    initialStories={data.map(toCardData)}
                    initialCursor={meta.nextCursor}
                    filters={query}
                />
            )}
        </>
    )
}

/** Chips « Toutes » + catégories : liens qui remplacent le jeton `:catégorie` de `?q=` (fonctionnent sans JS). */
function CategoryChips({ q, active }: { q: string, active: StoryCategory | null }) {
    return (
        <nav aria-label="Catégories" className="-mx-1 mt-5 mb-6 flex gap-2 overflow-x-auto px-1 py-1">
            <Chip href={searchHref(withCategory(q, null))} active={active === null}>Toutes</Chip>
            {CATEGORY_KEYS.map((category) => (
                <Chip key={category} href={searchHref(withCategory(q, category))} active={active === category}>
                    {CATEGORY_LABELS[category]}
                </Chip>
            ))}
        </nav>
    )
}

function EmptyState({ searching }: { searching: boolean }) {
    return (
        <div className="flex flex-col items-center gap-4 rounded-lg border border-dashed border-border-strong px-6 py-16 text-center">
            <p className="text-muted">
                {searching ? 'Aucune histoire ne correspond à ta recherche.' : 'Aucune histoire publiée pour le moment.'}
            </p>
            {searching && <Button variant="secondary" icon="x" href="/">Effacer la recherche</Button>}
        </div>
    )
}

/** Attente du 1er rendu (lecture de `?q=` + requête) : même gabarit que le catalogue. */
export function CatalogSkeleton() {
    return (
        <div aria-hidden="true">
            <Skeleton className="mt-2 h-control-sm w-32" />
            <div className="mt-5 mb-6 flex gap-2 overflow-hidden py-1">
                {Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-7.5 w-24 shrink-0 rounded-sm" />)}
            </div>
            <div className={GRID_CLASSES}>
                {Array.from({ length: 8 }, (_, i) => <StoryCardSkeleton key={i} />)}
            </div>
        </div>
    )
}
