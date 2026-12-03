import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { Suspense } from "react"
import { GRID_CLASSES, StoryCardSkeleton, toCardData } from "@/components/catalog/StoryCard"
import { StoryGrid } from "@/components/catalog/StoryGrid"
import { Button } from "@/components/ui/Button"
import { Avatar, Skeleton } from "@/components/ui/Feedback"
import { getCurrentUser } from "@/lib/session"
import { getAuthorByUsername } from "@/services/author-profile"
import { listPublishedStories } from "@/services/story-catalog"

export const metadata: Metadata = { title: "Auteur — Taleway" }

const memberSince = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' })

/** « Aucune histoire publiée », « 1 histoire publiée », « 12 histoires publiées ». */
function publishedCount(total: number): string {
    if (total === 0) return 'Aucune histoire publiée'
    return `${total} ${total === 1 ? 'histoire publiée' : 'histoires publiées'}`
}

/**
 * Page publique d'un auteur, servie à `/@pseudo` (réécriture de src/proxy.ts, qui renvoie aussi le 404).
 * Spec : docs/DESIGN.md §5 « Page auteur ». Contenu lu à la requête, donc sous <Suspense>.
 */
export default function AuthorPage({ params }: PageProps<"/author/[username]">) {
    return (
        <div className="mx-auto w-full max-w-310 px-4 pt-8 pb-16 sm:px-7">
            <Suspense fallback={<AuthorSkeleton />}>
                <Author params={params} />
            </Suspense>
        </div>
    )
}

async function Author({ params }: { params: PageProps<"/author/[username]">["params"] }) {
    const { username } = await params
    // getCurrentUser appelle connection() : lecture au moment de la requête (erreur n°25)
    const viewer = await getCurrentUser()
    // `username` arrive déjà décodé par Next (réécriture de src/proxy.ts ou accès direct)
    const author = await getAuthorByUsername(username)
    // Filet de sécurité (accès direct à /author/x ou pseudo changé entre le proxy et le rendu)
    if (!author) notFound()

    const { data, meta } = await listPublishedStories({ authors: [author.id] })

    return (
        <>
            <header className="flex flex-wrap items-start gap-5">
                <Avatar name={author.username} size="lg" />
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                    <h1 className="font-serif text-[clamp(1.875rem,3.5vw,2.5rem)] break-all">@{author.username}</h1>
                    {author.bio && <p className="max-w-160 text-muted">{author.bio}</p>}
                    <p className="text-sm text-muted">
                        {publishedCount(meta.total)} · Membre depuis {memberSince.format(author.createdAt)}
                    </p>
                </div>
                {viewer?.id === author.id && (
                    <Button variant="secondary" icon="settings" href="/settings">Modifier mon profil</Button>
                )}
            </header>

            <div className="mt-8">
                {data.length === 0 ? (
                    <p className="rounded-lg border border-dashed border-border-strong px-6 py-16 text-center text-muted">
                        @{author.username} n&apos;a encore publié aucune histoire.
                    </p>
                ) : (
                    <StoryGrid
                        initialStories={data.map(toCardData)}
                        initialCursor={meta.nextCursor}
                        filters={{ authors: [author.id] }}
                        showAuthor={false}
                    />
                )}
            </div>
        </>
    )
}

function AuthorSkeleton() {
    return (
        <div aria-hidden="true">
            <div className="flex items-start gap-5">
                <Skeleton radius="full" className="size-16" />
                <div className="flex flex-1 flex-col gap-2">
                    <Skeleton className="h-9 w-48" />
                    <Skeleton className="h-4 w-72" />
                </div>
            </div>
            <div className={`mt-8 ${GRID_CLASSES}`}>
                {Array.from({ length: 8 }, (_, i) => <StoryCardSkeleton key={i} />)}
            </div>
        </div>
    )
}
