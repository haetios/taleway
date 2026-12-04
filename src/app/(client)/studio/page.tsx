import { authHref } from "@/lib/auth-next"
import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { NewStoryButton } from "@/components/studio/NewStoryButton"
import { Button } from "@/components/ui/Button"
import { Badge, Skeleton } from "@/components/ui/Feedback"
import { getCurrentUser } from "@/lib/session"
import { listOwnStories } from "@/services/own-stories"

export const metadata: Metadata = { title: "Mes histoires — Taleway", robots: { index: false } }

/** « 3 déc. 2026 » : formaté côté serveur (fuseau fixe), pas de divergence d'hydratation. */
const editedDate = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Europe/Paris' })

/**
 * Studio — « Mes histoires » (docs/DESIGN.md §5, « Étape canevas ») : liste minimale de mes histoires
 * (non archivées, plus récemment modifiée d'abord) + « Nouvelle histoire ». Lecture de session : sous <Suspense>.
 */
export default function StudioPage() {
    return (
        <div className="mx-auto w-full max-w-200 px-4 pt-8 pb-16 sm:px-7">
            <Suspense fallback={<StudioSkeleton />}>
                <Studio />
            </Suspense>
        </div>
    )
}

async function Studio() {
    // getCurrentUser appelle connection() : lecture au moment de la requête (erreur n°25)
    const user = await getCurrentUser()
    // Sans profil, pas d'histoire possible (clé étrangère) : même invitation que déconnecté
    if (!user?.username) {
        return (
            <>
                <Title />
                <div className="mt-8 flex flex-col items-center gap-4 rounded-lg border border-dashed border-border-strong px-6 py-16 text-center">
                    <p className="text-muted">Connecte-toi pour écrire tes histoires.</p>
                    <Button icon="arrow-right" href={authHref('/studio')}>Se connecter</Button>
                </div>
            </>
        )
    }

    const stories = await listOwnStories(user.id)

    return (
        <>
            <Title action={<NewStoryButton />} />
            {stories.length === 0 ? (
                <div className="mt-8 flex flex-col items-center gap-4 rounded-lg border border-dashed border-border-strong px-6 py-16 text-center">
                    <p className="text-muted">Tu n&apos;as pas encore d&apos;histoire.</p>
                </div>
            ) : (
                <ul className="mt-6 flex flex-col divide-y divide-border rounded-lg border border-border bg-surface">
                    {stories.map((story) => (
                        <li key={story.id} className="relative flex items-center gap-4 px-4 py-3.5 hover:bg-hover">
                            <div className="min-w-0 flex-1">
                                {/* Lien étendu à toute la ligne (after:inset-0) */}
                                <Link href={`/studio/${story.slug}`} className="block truncate font-medium after:absolute after:inset-0">
                                    {story.title}
                                </Link>
                                <p className="mt-0.5 text-xs text-muted">Modifiée le {editedDate.format(story.updatedAt)}</p>
                            </div>
                            {story.status === 'published'
                                ? <Badge tone="success">Publiée</Badge>
                                : <Badge>Brouillon</Badge>}
                        </li>
                    ))}
                </ul>
            )}
        </>
    )
}

function Title({ action }: { action?: React.ReactNode }) {
    return (
        <div className="flex flex-wrap items-center justify-between gap-4">
            <h1 className="font-serif text-[clamp(1.875rem,3.5vw,2.5rem)]">Mes histoires</h1>
            {action}
        </div>
    )
}

function StudioSkeleton() {
    return (
        <div aria-hidden="true">
            <Skeleton className="h-10 w-56" />
            <div className="mt-6 flex flex-col gap-3">
                {Array.from({ length: 3 }, (_, index) => <Skeleton key={index} className="h-16 w-full" />)}
            </div>
        </div>
    )
}
