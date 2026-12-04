import { authHref } from "@/lib/auth-next"
import type { Metadata } from "next"
import { Suspense } from "react"
import { StudioEditor } from "@/components/studio/canvas/StudioEditor"
import { Button } from "@/components/ui/Button"
import { Spinner } from "@/components/ui/Icon"
import { getCurrentUser } from "@/lib/session"
import { getStudioStory } from "@/services/own-stories"

export const metadata: Metadata = { title: "Studio — Taleway", robots: { index: false } }

/**
 * Canevas d'une histoire (docs/DESIGN.md §5 « Studio », « Étape canevas ») : réservé à son auteur. Histoire
 * inconnue, archivée ou d'un autre → « Histoire introuvable » (page privée : pas de vrai 404, cf. erreur n°30).
 * Écran de moins de 1024 px : message, le canevas reste masqué. Lecture de session : sous <Suspense>.
 */
export default function StudioCanvasPage({ params }: PageProps<"/studio/[slug]">) {
    return (
        <Suspense fallback={<div className="grid flex-1 place-items-center bg-canvas"><Spinner /></div>}>
            <Canvas params={params} />
        </Suspense>
    )
}

async function Canvas({ params }: { params: PageProps<"/studio/[slug]">["params"] }) {
    const { slug } = await params
    // getCurrentUser appelle connection() : lecture au moment de la requête (erreur n°25)
    const user = await getCurrentUser()
    if (!user?.username) {
        return <Message text="Connecte-toi pour écrire tes histoires." action={<Button icon="arrow-right" href={authHref(`/studio/${slug}`)}>Se connecter</Button>} />
    }

    const story = await getStudioStory(user.id, decodeURIComponent(slug))
    if (!story) {
        return <Message title="Histoire introuvable" text="Elle n'existe pas, a été supprimée ou ne t'appartient pas." action={<BackToList />} />
    }

    return (
        <>
            <div className="hidden min-h-dvh flex-col lg:flex">
                <StudioEditor slug={story.slug} title={story.title} graph={story.graph} media={story.media} />
            </div>
            <div className="flex flex-1 lg:hidden">
                <Message text="Le studio s'utilise sur un écran plus large." action={<BackToList />} />
            </div>
        </>
    )
}

function BackToList() {
    return <Button variant="secondary" icon="arrow-left" href="/studio">Mes histoires</Button>
}

function Message({ title, text, action }: { title?: string, text: string, action: React.ReactNode }) {
    return (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 py-16 text-center">
            {title && <h1 className="font-serif text-2xl">{title}</h1>}
            <p className="text-muted">{text}</p>
            {action}
        </div>
    )
}
