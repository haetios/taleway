import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { connection } from "next/server"
import { cache, Suspense } from "react"
import { Reader } from "@/components/reader/Reader"
import { getCurrentUser } from "@/lib/session"
import { bookmarkedPage, findReadableStory } from "@/services/reading"

/** Une seule lecture de l'histoire par requête (titre de l'onglet + page). */
const readableStory = cache(async (slug: string) => {
    // Requête Drizzle : lecture au moment de la requête (erreur n°25)
    await connection()
    return findReadableStory(decodeURIComponent(slug))
})

export async function generateMetadata({ params }: PageProps<"/read/[slug]">): Promise<Metadata> {
    const story = await readableStory((await params).slug)
    return { title: story ? `${story.title} — Taleway` : "Lecteur — Taleway" }
}

/**
 * Lecteur d'une histoire publiée (docs/DESIGN.md §5 « Lecteur », ADR 0023 et 0040). Inconnue ou non publiée :
 * vrai 404 renvoyé par src/proxy.ts. Connecté avec un marque-page : reprise directe, la page est calculée ici
 * (sans rien écrire) ; sinon le client affiche l'écran de titre ou reprend la progression du navigateur.
 */
export default function ReadPage({ params }: PageProps<"/read/[slug]">) {
    return (
        <Suspense fallback={<div className="min-h-dvh bg-background" aria-busy="true" />}>
            <ReadStory params={params} />
        </Suspense>
    )
}

async function ReadStory({ params }: { params: PageProps<"/read/[slug]">["params"] }) {
    const story = await readableStory((await params).slug)
    // Filet de sécurité (histoire dépubliée entre le proxy et le rendu)
    if (!story) notFound()
    const user = await getCurrentUser()
    // Session sans pseudo : lecture sans compte (le marque-page exige un profil)
    const signedIn = Boolean(user?.username)
    const initialPage = user && signedIn ? await bookmarkedPage(story, user.id) : null

    return (
        <Reader
            story={{ slug: story.slug, title: story.title, blurb: story.blurb, coverUrl: story.coverUrl }}
            initialPage={initialPage}
            signedIn={signedIn}
        />
    )
}
