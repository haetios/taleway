import Link from "next/link"
import type { ReactNode } from "react"
import { Badge, Skeleton } from "@/components/ui/Feedback"
import { Icon } from "@/components/ui/Icon"
import { authorHref } from "@/lib/author-href"
import { CATEGORY_LABELS, type StoryCategory } from "@/lib/story-categories"

/** Champs d'une histoire utiles à sa carte (sous-ensemble de StoryListItem, docs/API.yml). */
export type StoryCardData = {
    id: number
    slug: string
    title: string
    category: StoryCategory | null
    coverUrl: string | null
    /** null : auteur supprimé */
    authorUsername: string | null
}

/** Réduit un item du catalogue (service ou réponse API) aux champs de la carte : payload RSC minimal. */
export function toCardData({ id, slug, title, category, coverUrl, authorUsername }: StoryCardData): StoryCardData {
    return { id, slug, title, category, coverUrl, authorUsername }
}

/**
 * Carte du catalogue (docs/DESIGN.md §5 « Accueil »). Module neutre (rendu dans StoryGrid, client).
 * Toute la carte mène au lecteur : le lien du titre est étiré sur l'`article` (`after:inset-0`),
 * le lien « @pseudo » et le pied (`children`) passent au-dessus (`relative z-10`) — pas de liens imbriqués.
 */
export function StoryCard(
    { story, showAuthor = true, children }:
    {
        story: StoryCardData
        showAuthor?: boolean
        /** Pied de carte (ex. « Lu le … » + actions de la bibliothèque), cliquable au-dessus du lien étiré */
        children?: ReactNode
    }
) {
    return (
        <article className="relative flex h-full flex-col items-start gap-2 rounded-lg border border-border bg-surface p-2.5 pb-3.5 shadow-sm transition-[box-shadow,translate] duration-200 hover:-translate-y-0.5 hover:shadow-md">
            <div className="aspect-3/4 w-full overflow-hidden rounded-md bg-surface-2">
                {story.coverUrl ? (
                    // <img> natif : couvertures sur des hôtes arbitraires (pas de remotePatterns pour next/image)
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={story.coverUrl} alt="" loading="lazy" decoding="async" className="size-full object-cover" />
                ) : (
                    // Visuel de secours neutre (histoire publiée sans couverture) : décoratif, le titre est lu plus bas
                    <div aria-hidden="true" className="flex size-full flex-col items-center justify-center gap-3 p-4 text-center text-muted">
                        <Icon name="book-open" size={28} />
                        <span className="line-clamp-4 font-serif text-base font-semibold text-foreground">{story.title}</span>
                    </div>
                )}
            </div>

            {story.category && <Badge>{CATEGORY_LABELS[story.category]}</Badge>}

            <h2 className="line-clamp-2 text-sm">
                <Link
                    href={`/read/${story.slug}`}
                    className="after:absolute after:inset-0 after:rounded-lg focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-focus"
                >
                    {story.title}
                </Link>
            </h2>

            {showAuthor && story.authorUsername && (
                <p className="text-small text-muted">
                    par{' '}
                    <Link href={authorHref(story.authorUsername)} className="relative z-10 hover:text-foreground hover:underline">
                        @{story.authorUsername}
                    </Link>
                </p>
            )}

            {children && <div className="relative z-10 mt-auto w-full">{children}</div>}
        </article>
    )
}

/** Carte en cours de chargement (même gabarit). */
export function StoryCardSkeleton() {
    return (
        <div className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-2.5 pb-3.5">
            <Skeleton radius="md" className="aspect-3/4 w-full" />
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-3 w-1/2" />
        </div>
    )
}

/** Grille du catalogue : 2 colonnes < 768 px, 3 dès 768 px, 4 dès 1024 px. */
export const GRID_CLASSES = 'grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4'
