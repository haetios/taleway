'use client'

import Link from "next/link"
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react"
import { Button } from "@/components/ui/Button"
import { Segmented } from "@/components/ui/Choice"
import { Badge } from "@/components/ui/Feedback"
import { Icon } from "@/components/ui/Icon"
import { useToast } from "@/components/ui/Toast"
import { api } from "@/lib/api-client"
import { authHref } from "@/lib/auth-next"
import { cn } from "@/lib/cn"
import { READ_CONFLICT } from "@/lib/reading-errors"
import type { ReaderBlock, ReaderPage } from "@/services/reading"
import { END_KIND_LABELS } from "@/story/format"
import { useReaderSound } from "./useReaderSound"

/** Ce que la page du lecteur sait de l'histoire (jamais le graphe). */
export type ReaderStory = { slug: string, title: string, blurb: string | null, coverUrl: string | null }

type TextSize = 'sm' | 'md' | 'lg'
const TEXT_SIZES: Record<TextSize, string> = { sm: '16.5px', md: '18.5px', lg: '21px' }

/** Préférences et progression gardées sur l'appareil. */
const TEXT_SIZE_KEY = 'taleway-reader-text-size'
const MUTED_KEY = 'taleway-reader-muted'
/** Jeton d'état chiffré du lecteur sans compte, par histoire (ADR 0040) */
const tokenKey = (slug: string) => `taleway-reading:${slug}`

function load(key: string): string | null {
    try {
        return localStorage.getItem(key)
    } catch {
        return null
    }
}

function store(key: string, value: string | null) {
    try {
        if (value === null) localStorage.removeItem(key)
        else localStorage.setItem(key, value)
    } catch {
        // stockage indisponible (navigation privée…) : la lecture continue sans mémoire locale
    }
}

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
    const [resuming, setResuming] = useState(() => !initialPage && load(tokenKey(story.slug)) !== null)
    const [textSize, setTextSize] = useState<TextSize>(() => {
        const saved = load(TEXT_SIZE_KEY)
        return saved === 'sm' || saved === 'lg' ? saved : 'md'
    })
    const [muted, setMuted] = useState(() => load(MUTED_KEY) === '1')

    useReaderSound(page?.node.blocks ?? null, pageKey, muted)

    /** Une étape de lecture auprès du serveur (sans toucher à l'affichage). */
    const request = useCallback((body: { choice?: string, restart?: true }) => {
        const state = load(tokenKey(story.slug))
        return api<ReaderPage>(`/read/${story.slug}`, { method: 'POST', body: { ...body, ...(state ? { state } : {}) } })
    }, [story.slug])

    /** Affiche une page reçue et garde la progression (sans compte) ; connecté, le serveur a le marque-page. */
    const show = useCallback((next: ReaderPage) => {
        store(tokenKey(story.slug), signedIn ? null : next.state)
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
    useEffect(() => { if (signedIn && initialPage) store(tokenKey(story.slug), null) }, [initialPage, signedIn, story.slug])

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

    // Touches 1–9 : choix de ce numéro (un choix verrouillé garde son numéro, sa touche ne fait rien)
    const pick = useRef<(index: number) => void>(() => { })
    useEffect(() => {
        pick.current = (index) => {
            const choice = page?.choices[index]
            if (choice?.status === 'available') act({ choice: choice.id })
        }
    })
    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            const target = event.target as HTMLElement | null
            if (target && (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable)) return
            if (event.ctrlKey || event.metaKey || event.altKey) return
            if (/^[1-9]$/.test(event.key)) pick.current(Number(event.key) - 1)
        }
        window.addEventListener('keydown', onKeyDown)
        return () => window.removeEventListener('keydown', onKeyDown)
    }, [])

    const changeTextSize = (size: TextSize) => {
        setTextSize(size)
        store(TEXT_SIZE_KEY, size)
    }
    const toggleMuted = () => {
        setMuted((current) => {
            store(MUTED_KEY, current ? '0' : '1')
            return !current
        })
    }

    return (
        <div className="min-h-dvh bg-background text-foreground">
            <ReaderBar
                story={story}
                page={page}
                signedIn={signedIn}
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
                            ? <EndView key={pageKey} page={page} textSize={textSize} pending={pending} onRestart={() => act({ restart: true })} />
                            : <PageView key={pageKey} page={page} textSize={textSize} pending={pending} onChoose={(choice) => act({ choice })} />}
                </div>
            </main>
        </div>
    )
}

// ----------------------------------------------------------------- Barre

function ReaderBar(
    { story, page, signedIn, textSize, onTextSize, muted, onToggleMuted }:
    {
        story: ReaderStory
        page: ReaderPage | null
        signedIn: boolean
        textSize: TextSize
        onTextSize: (size: TextSize) => void
        muted: boolean
        onToggleMuted: () => void
    }
) {
    return (
        <header className="sticky top-0 z-30 border-b border-border bg-surface/90 backdrop-blur-md">
            <div className="flex min-h-14 flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 sm:px-4">
                <Button variant="ghost" size="sm" icon="arrow-left" href="/" aria-label="Retour" />
                <div className="flex min-w-0 flex-col leading-tight">
                    <span className="truncate text-sm font-semibold">{story.title}</span>
                    {/* Sous-titre : titre de la page seulement si l'auteur l'affiche (toujours pour une fin) */}
                    {page?.node.title && <span className="truncate text-xs text-muted">{page.node.title}</span>}
                </div>
                {page && page.variables.length > 0 && (
                    <ul aria-label="Variables" className="flex flex-wrap items-center gap-1.5">
                        {page.variables.map((variable) => (
                            <li key={variable.name}>
                                <Badge tone="primary"><span className="font-mono">{variable.name}</span> {variable.value}</Badge>
                            </li>
                        ))}
                    </ul>
                )}
                <div className="ml-auto flex flex-wrap items-center gap-2">
                    <Segmented<TextSize>
                        label="Taille du texte"
                        value={textSize}
                        onChange={onTextSize}
                        options={[
                            { value: 'sm', label: <span className="text-xs" aria-label="Petite">A</span> },
                            { value: 'md', label: <span className="text-sm" aria-label="Moyenne">A</span> },
                            { value: 'lg', label: <span className="text-base" aria-label="Grande">A</span> },
                        ]}
                    />
                    <Button
                        variant="ghost"
                        size="sm"
                        icon={muted ? 'volume-x' : 'volume-2'}
                        aria-pressed={muted}
                        aria-label={muted ? 'Activer le son' : 'Couper le son'}
                        onClick={onToggleMuted}
                    />
                    {signedIn
                        ? page && (
                            <span className="inline-flex items-center gap-1 text-xs text-success">
                                <Icon name="cloud-check" size={14} /> Sauvegardé
                            </span>
                        )
                        : <DeviceProgress slug={story.slug} />}
                </div>
            </div>
        </header>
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

function Blocks({ blocks, textSize }: { blocks: ReaderBlock[], textSize: TextSize }) {
    return (
        <div className="flex flex-col gap-5 font-serif leading-[1.75]" style={{ fontSize: TEXT_SIZES[textSize] } as CSSProperties}>
            {blocks.map((block, index) => {
                if (block.type === 'text') return <p key={index} className="whitespace-pre-wrap">{block.text}</p>
                if (block.type === 'image') {
                    return (
                        <figure key={index} className="overflow-hidden rounded-lg border border-border bg-surface-2">
                            {/* eslint-disable-next-line @next/next/no-img-element -- médias de Supabase Storage */}
                            <img src={block.url} alt={block.alt} className="w-full object-cover" />
                        </figure>
                    )
                }
                return null // sons : joués par useReaderSound, rien à afficher
            })}
        </div>
    )
}

function PageView(
    { page, textSize, pending, onChoose }:
    { page: ReaderPage, textSize: TextSize, pending: boolean, onChoose: (choice: string) => void }
) {
    return (
        <article>
            {page.node.title && <h2 className="mb-6 font-serif text-[28px]">{page.node.title}</h2>}
            <Blocks blocks={page.node.blocks} textSize={textSize} />
            <ol className="mt-10 flex flex-col gap-2.5" aria-label="Choix">
                {page.choices.map((choice, index) => {
                    const available = choice.status === 'available'
                    return (
                        <li key={choice.id}>
                            <button
                                type="button"
                                disabled={!available || pending}
                                onClick={() => onChoose(choice.id)}
                                className={cn(
                                    'group flex w-full items-center gap-3 rounded-md border bg-surface px-4 py-3 text-left transition-[border-color,background-color] duration-150',
                                    available
                                        ? 'cursor-pointer border-border-strong hover:border-primary hover:bg-primary-soft'
                                        : 'cursor-not-allowed border-dashed border-border-strong opacity-55',
                                )}
                            >
                                <span className="grid size-6 shrink-0 place-items-center rounded-sm border border-border-strong bg-surface-2 font-mono text-xs text-muted">
                                    {index < 9 ? index + 1 : ''}
                                </span>
                                <span className="flex min-w-0 flex-1 flex-col">
                                    <span className="font-medium">{choice.label}</span>
                                    {choice.reason && <span className="text-xs text-muted">Nécessite {choice.reason}</span>}
                                </span>
                                {available
                                    ? <Icon name="arrow-right" size={16} className="shrink-0 text-primary-text opacity-0 transition-opacity duration-150 group-hover:opacity-100" />
                                    : <Icon name="lock" size={14} className="shrink-0 text-muted" />}
                            </button>
                        </li>
                    )
                })}
            </ol>
        </article>
    )
}

const END_TONES = { victory: 'success', defeat: 'danger', neutral: 'neutral', secret: 'accent' } as const

function EndView({ page, textSize, pending, onRestart }: { page: ReaderPage, textSize: TextSize, pending: boolean, onRestart: () => void }) {
    const kind = page.node.kind ?? 'neutral'
    return (
        <article>
            <Badge tone={END_TONES[kind]}>Fin · {END_KIND_LABELS[kind]}</Badge>
            <h2 className="mt-3 mb-6 font-serif text-[28px]">{page.node.title}</h2>
            <Blocks blocks={page.node.blocks} textSize={textSize} />
            <Actions>
                <Button icon="repeat" loading={pending} onClick={onRestart}>Recommencer</Button>
                <Button variant="secondary" icon="compass" href="/">Autres histoires</Button>
            </Actions>
        </article>
    )
}

function Actions({ children }: { children: ReactNode }) {
    return <div className="mt-10 flex flex-wrap gap-2.5">{children}</div>
}
