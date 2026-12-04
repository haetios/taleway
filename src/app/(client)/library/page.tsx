import { authHref } from "@/lib/auth-next"
import type { Metadata } from "next"
import { Suspense } from "react"
import { GRID_CLASSES, StoryCardSkeleton, toCardData } from "@/components/catalog/StoryCard"
import { LibraryList, type LibraryEntry } from "@/components/library/LibraryList"
import { Button } from "@/components/ui/Button"
import { Skeleton } from "@/components/ui/Feedback"
import { getCurrentUser } from "@/lib/session"
import { listLibrary } from "@/services/library"

export const metadata: Metadata = { title: "Bibliothèque — Taleway" }

/** « 3 déc. 2026 » : formaté côté serveur (fuseau fixe), pas de divergence d'hydratation. */
const readDate = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Europe/Paris' })

/**
 * Bibliothèque du lecteur (docs/DESIGN.md §5 « Bibliothèque ») : les histoires commencées
 * (marque-pages), dernière lecture d'abord. Ouverte à tous : sans compte (ou sans pseudo), invitation
 * à se connecter. Le contenu lit la session, donc sous <Suspense>.
 */
export default function LibraryPage() {
    return (
        <div className="mx-auto w-full max-w-310 px-4 pt-8 pb-16 sm:px-7">
            <h1 className="font-serif text-[clamp(1.875rem,3.5vw,2.5rem)]">Bibliothèque</h1>
            <Suspense fallback={<LibrarySkeleton />}>
                <Library />
            </Suspense>
        </div>
    )
}

async function Library() {
    // getCurrentUser appelle connection() : lecture au moment de la requête (erreur n°25)
    const user = await getCurrentUser()
    // Sans profil, pas de marque-page possible (clé étrangère) : même invitation que déconnecté
    if (!user?.username) return <SignInInvitation />

    const items = await listLibrary(user.id)
    const entries: LibraryEntry[] = items.map((item) => ({ ...toCardData(item), readLabel: readDate.format(item.readAt) }))

    return <LibraryList initialEntries={entries} />
}

function SignInInvitation() {
    return (
        <div className="mt-8 flex flex-col items-center gap-4 rounded-lg border border-dashed border-border-strong px-6 py-16 text-center">
            <p className="text-muted">Connecte-toi pour retrouver tes lectures sur tous tes appareils.</p>
            <Button icon="arrow-right" href={authHref('/library')}>Se connecter</Button>
        </div>
    )
}

function LibrarySkeleton() {
    return (
        <div aria-hidden="true">
            <Skeleton className="mt-3 h-4 w-36" />
            <div className={`mt-6 ${GRID_CLASSES}`}>
                {Array.from({ length: 4 }, (_, index) => <StoryCardSkeleton key={index} />)}
            </div>
        </div>
    )
}
