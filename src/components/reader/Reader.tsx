'use client'

import Link from "next/link"
import { useCallback, useEffect, useState, useSyncExternalStore } from "react"
import { Button } from "@/components/ui/Button"
import { Icon } from "@/components/ui/Icon"
import { useToast } from "@/components/ui/Toast"
import { api } from "@/lib/api-client"
import { authHref } from "@/lib/auth-next"
import { READ_CONFLICT } from "@/lib/reading-errors"
import type { ReaderPage } from "@/story/reader-view"
import { EndView, loadLocal, PageView, ReaderBar, storeLocal, useChoiceKeys, useReaderPreferences } from "./parts"
import { useReaderSound } from "./useReaderSound"

/** Ce que la page du lecteur sait de l'histoire (jamais le graphe). */
export type ReaderStory = { slug: string, title: string, blurb: string | null, coverUrl: string | null }

/** Jeton d'état chiffré du lecteur sans compte, par histoire (ADR 0040) */
const tokenKey = (slug: string) => `taleway-reading:${slug}`

const noopSubscribe = () => () => { }

/**
 * Lecteur d'une histoire publiée (docs/DESIGN.md §5 « Lecteur », ADR 0023 et 0040) : page par page, le moteur
 * tourne sur le serveur (`POST /api/read/{slug}`) qui écrit le marque-page à chaque page. Sans compte, l'état
 * chiffré est gardé dans le navigateur. Reprise directe : avec un marque-page (ou une progression locale), la page
 * s'ouvre directement ; écran de titre pour une première lecture.
 */
export function Reader({ story, initialPage, signedIn }: { story: ReaderStory, initialPage: ReaderPage | null, signedIn: boolean }) {
    // La progression locale (localStorage) n'est lisible qu'après hydratation : rien n'est affiché avant
    const mounted = useSyncExternalStore(noopSubscribe, () => true, () => false)
    if (!mounted) return <div className="min-h-dvh bg-background" aria-busy="true" />
    return <ReaderScreen story={story} initialPage={initialPage} signedIn={signedIn} />
}

function ReaderScreen({ story, initialPage, signedIn }: { story: ReaderStory, initialPage: ReaderPage | null, signedIn: boolean }) {
    const toast = useToast()
    const [page, setPage] = useState<ReaderPage | null>(initialPage)
    /** Change à chaque page affichée (sons, remontée en haut) */
    const [pageKey, setPageKey] = useState(0)
    const [pending, setPending] = useState(false)
    // Progression du navigateur à reprendre (sans compte) ou à faire adopter par le compte (juste après connexion)
    const [resuming, setResuming] = useState(() => !initialPage && loadLocal(tokenKey(story.slug)) !== null)
    const { textSize, muted, changeTextSize, toggleMuted } = useReaderPreferences()

    useReaderSound(page?.node.blocks ?? null, pageKey, muted)

    /** Une étape de lecture auprès du serveur (sans toucher à l'affichage). */
    const request = useCallback((body: { choice?: string, restart?: true }) => {
        const state = loadLocal(tokenKey(story.slug))
        return api<ReaderPage>(`/read/${story.slug}`, { method: 'POST', body: { ...body, ...(state ? { state } : {}) } })
    }, [story.slug])

    /** Affiche une page reçue et garde la progression (sans compte) ; connecté, le serveur a le marque-page. */
    const show = useCallback((next: ReaderPage) => {
        storeLocal(tokenKey(story.slug), signedIn ? null : next.state)
        setPage(next)
        setPageKey((key) => key + 1)
        window.scrollTo({ top: 0 })
    }, [signedIn, story.slug])

    const read = useCallback(async (body: { choice?: string, restart?: true }) => {
        const result = await request(body)
        if (result.ok && result.data) show(result.data)
        return result
    }, [request, show])

    useEffect(() => {
        if (!resuming) return
        let cancelled = false
        request({}).then((result) => {
            if (cancelled) return
            if (result.ok && result.data) show(result.data)
            setResuming(false)
        })
        return () => { cancelled = true }
    }, [request, resuming, show])

    // Connecté avec un marque-page : la progression locale éventuelle est périmée (celle du compte gagne)
    useEffect(() => { if (signedIn && initialPage) storeLocal(tokenKey(story.slug), null) }, [initialPage, signedIn, story.slug])

    const act = useCallback(async (body: { choice?: string, restart?: true }) => {
        if (pending) return
        setPending(true)
        const result = await read(body)
        setPending(false)
        if (result.ok) return
        // Refus du serveur (ADR 0041) : la page affichée reste, avec un message propre à la cause
        if (result.status === 409 && result.detail === READ_CONFLICT.choiceUnavailable) {
            // Page périmée (lecture avancée ailleurs) : on affiche la page courante
            const current = await read({})
            if (current.ok) toast({ tone: 'info', title: "Ce choix n'est plus disponible." })
            else toast({ tone: 'danger', title: 'Connexion perdue, réessaie.' })
            return
        }
        if (result.status === 409 && result.detail === READ_CONFLICT.storyBlocked) {
            toast({ tone: 'danger', title: "Ce passage est bloqué : l'auteur doit corriger son histoire." })
            return
        }
        toast({ tone: 'danger', title: 'Connexion perdue, réessaie.' })
    }, [pending, read, toast])

    useChoiceKeys(page, (choice) => act({ choice }))

    return (
        <div className="min-h-dvh bg-background text-foreground">
            <ReaderBar
                title={story.title}
                page={page}
                back={<Button variant="ghost" size="sm" icon="arrow-left" href="/" aria-label="Retour" />}
                extra={signedIn
                    ? page && (
                        <span className="inline-flex items-center gap-1 text-xs text-success">
                            <Icon name="cloud-check" size={14} /> Sauvegardé
                        </span>
                    )
                    : <DeviceProgress slug={story.slug} />}
                textSize={textSize}
                onTextSize={changeTextSize}
                muted={muted}
                onToggleMuted={toggleMuted}
            />
            <main className="px-4 pt-10 pb-24 sm:px-7">
                <div className="mx-auto w-full max-w-165" aria-busy={resuming || pending}>
                    {resuming ? null : !page
                        ? <TitleScreen story={story} signedIn={signedIn} pending={pending} onStart={() => act({})} />
                        : page.node.type === 'end'
                            ? (
                                <EndView
                                    key={pageKey}
                                    page={page}
                                    textSize={textSize}
                                    actions={(
                                        <>
                                            <Button icon="repeat" loading={pending} onClick={() => act({ restart: true })}>Recommencer</Button>
                                            <Button variant="secondary" icon="compass" href="/">Autres histoires</Button>
                                        </>
                                    )}
                                />
                            )
                            : <PageView key={pageKey} page={page} textSize={textSize} pending={pending} onChoose={(choice) => act({ choice })} />}
                </div>
            </main>
        </div>
    )
}

/** Invitation du lecteur sans compte (barre et écran de titre) ; la connexion ramène à l'histoire (ADR 0041). */
function DeviceProgress({ slug }: { slug: string }) {
    return (
        <span className="inline-flex flex-wrap items-center gap-1 text-xs text-muted">
            <Icon name="bookmark" size={14} /> Progression gardée sur cet appareil ·
            <Link href={authHref(`/read/${slug}`)} className="font-medium text-primary-text underline-offset-2 hover:underline">Se connecter</Link>
        </span>
    )
}

// ----------------------------------------------------------------- Écrans

function TitleScreen({ story, signedIn, pending, onStart }: { story: ReaderStory, signedIn: boolean, pending: boolean, onStart: () => void }) {
    return (
        <div className="flex flex-col items-start gap-5 pt-6">
            <div className="aspect-3/4 w-44 overflow-hidden rounded-lg border border-border bg-surface-2 shadow-sm">
                {story.coverUrl ? (
                    // <img> natif : couvertures sur des hôtes arbitraires (comme les cartes du catalogue)
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={story.coverUrl} alt="" className="size-full object-cover" />
                ) : (
                    <div aria-hidden="true" className="flex size-full flex-col items-center justify-center gap-3 p-4 text-center text-muted">
                        <Icon name="book-open" size={28} />
                        <span className="font-serif text-base font-semibold text-foreground">{story.title}</span>
                    </div>
                )}
            </div>
            <h1 className="font-serif text-[clamp(2rem,4vw,3.1rem)]">{story.title}</h1>
            {story.blurb && <p className="font-serif text-reading whitespace-pre-wrap text-muted">{story.blurb}</p>}
            <Button icon="play" loading={pending} onClick={onStart}>Commencer</Button>
            {!signedIn && <DeviceProgress slug={story.slug} />}
        </div>
    )
}
