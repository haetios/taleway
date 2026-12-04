'use client'

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react"
import { Button } from "@/components/ui/Button"
import { Segmented } from "@/components/ui/Choice"
import { Badge } from "@/components/ui/Feedback"
import { Icon } from "@/components/ui/Icon"
import { cn } from "@/lib/cn"
import { END_KIND_LABELS } from "@/story/format"
import type { ReaderBlock, ReaderPage } from "@/story/reader-view"

/**
 * Pièces du lecteur partagées par le lecteur public (`Reader`, ADR 0040) et le test du studio (`StoryTester`,
 * ADR 0042) : barre, page, fin, préférences de l'appareil, touches 1–9. Elles affichent une `ReaderPage`, sans
 * savoir d'où elle vient (serveur ou moteur dans le navigateur de l'auteur).
 */

export type TextSize = 'sm' | 'md' | 'lg'
const TEXT_SIZES: Record<TextSize, string> = { sm: '16.5px', md: '18.5px', lg: '21px' }

/** Préférences gardées sur l'appareil. */
const TEXT_SIZE_KEY = 'taleway-reader-text-size'
const MUTED_KEY = 'taleway-reader-muted'

export function loadLocal(key: string): string | null {
    try {
        return localStorage.getItem(key)
    } catch {
        return null
    }
}

export function storeLocal(key: string, value: string | null) {
    try {
        if (value === null) localStorage.removeItem(key)
        else localStorage.setItem(key, value)
    } catch {
        // stockage indisponible (navigation privée…) : la lecture continue sans mémoire locale
    }
}

/** Taille du texte et son coupé, mémorisés sur l'appareil. À n'appeler qu'après hydratation (localStorage). */
export function useReaderPreferences() {
    const [textSize, setTextSize] = useState<TextSize>(() => {
        const saved = loadLocal(TEXT_SIZE_KEY)
        return saved === 'sm' || saved === 'lg' ? saved : 'md'
    })
    const [muted, setMuted] = useState(() => loadLocal(MUTED_KEY) === '1')
    return {
        textSize,
        muted,
        changeTextSize: (size: TextSize) => {
            setTextSize(size)
            storeLocal(TEXT_SIZE_KEY, size)
        },
        toggleMuted: () => {
            setMuted((current) => {
                storeLocal(MUTED_KEY, current ? '0' : '1')
                return !current
            })
        },
    }
}

/** Choix numérotés (touches 1–9) : tous sauf les masqués du debug, qui n'ont pas de numéro. */
const numbered = (page: ReaderPage | null) => page?.choices.filter((choice) => choice.status !== 'hidden') ?? []

/**
 * Touches 1–9 : choix de ce numéro (un choix verrouillé garde son numéro, sa touche ne fait rien). Ignorées dans
 * un champ de saisie (panneau debug) et avec une touche de modification.
 */
export function useChoiceKeys(page: ReaderPage | null, onChoose: (choice: string) => void) {
    const pick = useRef<(index: number) => void>(() => { })
    useEffect(() => {
        pick.current = (index) => {
            const choice = numbered(page)[index]
            if (choice?.status === 'available') onChoose(choice.id)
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
}

// ----------------------------------------------------------------- Barre

/**
 * Barre du lecteur : `back` (lien ou bouton de sortie), titre de l'histoire + sous-titre (titre de la page si
 * l'auteur l'affiche, titre d'une fin), variables visibles, taille du texte, son, puis `extra` (état de
 * sauvegarde ou invitation du lecteur public ; interrupteur « Debug » du test).
 */
export function ReaderBar(
    { title, page, back, extra, textSize, onTextSize, muted, onToggleMuted }:
    {
        title: string
        page: ReaderPage | null
        back: ReactNode
        extra?: ReactNode
        textSize: TextSize
        onTextSize: (size: TextSize) => void
        muted: boolean
        onToggleMuted: () => void
    }
) {
    return (
        <header className="sticky top-0 z-30 border-b border-border bg-surface/90 backdrop-blur-md">
            <div className="flex min-h-14 flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 sm:px-4">
                {back}
                <div className="flex min-w-0 flex-col leading-tight">
                    <span className="truncate text-sm font-semibold">{title}</span>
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
                    {extra}
                </div>
            </div>
        </header>
    )
}

// ----------------------------------------------------------------- Page et fin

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

/** Page : titre (si l'auteur l'affiche), blocs, liste « Choix ». Un choix masqué (debug) n'a pas de numéro. */
export function PageView(
    { page, textSize, pending, onChoose }:
    { page: ReaderPage, textSize: TextSize, pending: boolean, onChoose: (choice: string) => void }
) {
    let number = 0
    return (
        <article>
            {page.node.title && <h2 className="mb-6 font-serif text-[28px]">{page.node.title}</h2>}
            <Blocks blocks={page.node.blocks} textSize={textSize} />
            <ol className="mt-10 flex flex-col gap-2.5" aria-label="Choix">
                {page.choices.map((choice) => {
                    const available = choice.status === 'available'
                    const hidden = choice.status === 'hidden'
                    const key = hidden ? null : ++number
                    return (
                        <li key={choice.id}>
                            <button
                                type="button"
                                disabled={!available || pending}
                                onClick={() => onChoose(choice.id)}
                                className={cn(
                                    'group flex w-full items-center gap-3 rounded-md border px-4 py-3 text-left transition-[border-color,background-color] duration-150',
                                    available && 'cursor-pointer border-border-strong bg-surface hover:border-primary hover:bg-primary-soft',
                                    choice.status === 'locked' && 'cursor-not-allowed border-dashed border-border-strong bg-surface opacity-55',
                                    hidden && 'cursor-not-allowed border-dashed border-warning/60 bg-[color-mix(in_oklab,var(--warning)_6%,var(--surface))]',
                                )}
                            >
                                <span className="grid size-6 shrink-0 place-items-center rounded-sm border border-border-strong bg-surface-2 font-mono text-xs text-muted">
                                    {hidden ? <Icon name="eye" size={12} /> : key !== null && key <= 9 ? key : ''}
                                </span>
                                <span className="flex min-w-0 flex-1 flex-col">
                                    <span className="font-medium">{choice.label}</span>
                                    {choice.reason && (
                                        <span className="text-xs text-muted">
                                            {hidden ? `Masqué au lecteur : ${choice.reason}` : `Nécessite ${choice.reason}`}
                                        </span>
                                    )}
                                </span>
                                {available
                                    ? <Icon name="arrow-right" size={16} className="shrink-0 text-primary-text opacity-0 transition-opacity duration-150 group-hover:opacity-100" />
                                    : !hidden && <Icon name="lock" size={14} className="shrink-0 text-muted" />}
                            </button>
                        </li>
                    )
                })}
            </ol>
        </article>
    )
}

const END_TONES = { victory: 'success', defeat: 'danger', neutral: 'neutral', secret: 'accent' } as const

/** Fin : badge de nature, titre, blocs, puis `actions` (« Recommencer »…). */
export function EndView({ page, textSize, actions }: { page: ReaderPage, textSize: TextSize, actions: ReactNode }) {
    const kind = page.node.kind ?? 'neutral'
    return (
        <article>
            <Badge tone={END_TONES[kind]}>Fin · {END_KIND_LABELS[kind]}</Badge>
            <h2 className="mt-3 mb-6 font-serif text-[28px]">{page.node.title}</h2>
            <Blocks blocks={page.node.blocks} textSize={textSize} />
            <div className="mt-10 flex flex-wrap gap-2.5">{actions}</div>
        </article>
    )
}
