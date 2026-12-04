'use client'

import { useCallback, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react"
import { createPortal } from "react-dom"
import { controlClasses } from "@/components/ui/Field"
import { Icon } from "@/components/ui/Icon"
import { cn } from "@/lib/cn"
import type { Variable } from "@/story/format"
import { checkText, tokenizeText, type TextToken } from "@/story/text"
import { applySuggestion, deleteEmptyBraces, openExpressionAt, suggestionsAt, typeBrace, type EditState, type Suggestion, type Wrap } from "./text-input"

/**
 * Paragraphe d'un bloc de texte (docs/DESIGN.md « Étape texte conditionnel », ADR 0038) : accolades
 * automatiques, suggestions sous le curseur, coloration de la logique et erreurs soulignées.
 *
 * Le champ est un vrai `<textarea>` (texte rendu transparent) ; un calque `aria-hidden` posé exactement dessus
 * affiche le même texte coloré. La hauteur suit le contenu pour que les deux restent alignés sans défilement.
 */

/** Typographie et marges communes au champ et au calque : la moindre différence décale le texte. */
const TEXT_BOX = 'px-3 py-2.5 font-serif text-sm leading-[1.55] whitespace-pre-wrap break-words'

/**
 * Gras de la logique = contour du trait, pas `font-weight` : une graisse change la largeur des lettres, le calque
 * ne serait plus aligné sur le texte (invisible) du champ et le curseur tomberait à côté.
 */
const LOGIC = 'text-primary-text [-webkit-text-stroke:0.45px_currentColor]'
const TOKEN_CLASSES: Record<TextToken['kind'], string> = {
    brace: LOGIC,
    keyword: LOGIC,
    operator: LOGIC,
    variable: 'text-info',
    value: 'text-info',
}
const ERROR_CLASSES = 'underline decoration-danger decoration-wavy decoration-1 underline-offset-2'

type Piece = { from: number, to: number, kind: TextToken['kind'] | null, error: boolean }

/** Découpe le texte en morceaux homogènes (type de morceau, erreur) ; `cut` force une coupure (curseur). */
function piecesOf(text: string, tokens: TextToken[], errors: { from: number, to: number }[], cut: number | null): Piece[] {
    const bounds = new Set([0, text.length])
    for (const range of [...tokens, ...errors]) { bounds.add(range.from); bounds.add(range.to) }
    if (cut !== null) bounds.add(cut)
    const sorted = [...bounds].filter((at) => at >= 0 && at <= text.length).sort((a, b) => a - b)
    const pieces: Piece[] = []
    for (let i = 0; i < sorted.length - 1; i++) {
        const [from, to] = [sorted[i], sorted[i + 1]]
        const token = tokens.find((candidate) => candidate.from <= from && to <= candidate.to)
        pieces.push({ from, to, kind: token?.kind ?? null, error: errors.some((range) => range.from <= from && to <= range.to) })
    }
    return pieces
}

type Props = {
    label: string
    value: string
    maxLength: number
    variables: readonly Variable[]
    onChange: (text: string) => void
}

export function ConditionalTextarea({ label, value, maxLength, variables, onChange }: Props) {
    const id = useId()
    const input = useRef<HTMLTextAreaElement>(null)
    const layer = useRef<HTMLDivElement>(null)
    const caretMark = useRef<HTMLSpanElement>(null)
    /** Sélection à poser une fois la nouvelle valeur rendue */
    const pendingSelection = useRef<{ start: number, end: number } | null>(null)
    /**
     * `{{` tapé sur une sélection : « si » mettra `{{fin}}` après le texte entouré. Valable seulement tant que
     * l'auteur écrit dans cette expression : oublié dès qu'il en sort, efface ces accolades ou quitte le champ.
     */
    const wrap = useRef<Wrap | null>(null)
    const listbox = useRef<HTMLUListElement>(null)
    /** Suggestions ouvertes pour `text` ; un texte changé ailleurs (Annuler, renommage) les rend caduques */
    const [openList, setList] = useState<{ items: Suggestion[], active: number, caret: number, text: string } | null>(null)
    const list = openList?.text === value ? openList : null

    const tokens = useMemo(() => tokenizeText(value), [value])
    const errors = useMemo(() => checkText(value, variables), [value, variables])
    const messages = [...new Set(errors.map((error) => error.message))]
    const errorsId = `${id}-errors`
    const listId = `${id}-suggestions`
    const optionId = (index: number) => `${id}-option-${index}`

    const commit = useCallback((next: EditState) => {
        const element = input.current
        if (next.text === value) {
            element?.setSelectionRange(next.start, next.end)
            return
        }
        pendingSelection.current = { start: next.start, end: next.end }
        onChange(next.text)
    }, [onChange, value])

    // Sélection voulue + hauteur ajustée au contenu, avant affichage
    useLayoutEffect(() => {
        const element = input.current
        if (!element) return
        if (pendingSelection.current && document.activeElement === element) {
            element.setSelectionRange(pendingSelection.current.start, pendingSelection.current.end)
        }
        pendingSelection.current = null
        element.style.height = 'auto'
        element.style.height = `${element.scrollHeight + element.offsetHeight - element.clientHeight}px`
    }, [value])

    const refreshList = (text: string, caret: number) => {
        const items = suggestionsAt(text, caret, variables)
        setList(items.length > 0 ? { items, active: 0, caret, text } : null)
    }

    // Liste posée sous le curseur (repère dans le calque), suivie au défilement
    useLayoutEffect(() => {
        if (!list) return
        const place = () => {
            const rect = caretMark.current?.getBoundingClientRect()
            if (!rect || !listbox.current) return
            // Panneau collé au bord droit de l'écran : la liste ne déborde pas
            const left = Math.max(8, Math.min(rect.left, window.innerWidth - listbox.current.offsetWidth - 8))
            listbox.current.style.top = `${rect.bottom + 4}px`
            listbox.current.style.left = `${left}px`
        }
        place()
        window.addEventListener('scroll', place, true)
        window.addEventListener('resize', place)
        return () => {
            window.removeEventListener('scroll', place, true)
            window.removeEventListener('resize', place)
        }
    }, [list])

    const choose = (suggestion: Suggestion) => {
        const next = applySuggestion(value, suggestion, wrap.current)
        // Limite de longueur du bloc : rien n'est inséré plutôt qu'un texte que la sauvegarde refuserait
        if (next.text.length <= maxLength) commit(next)
        wrap.current = null
        setList(null)
    }

    const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
        const element = event.currentTarget
        const state: EditState = { text: element.value, start: element.selectionStart, end: element.selectionEnd }

        if (list) {
            const move = (delta: number) => setList({ ...list, active: (list.active + delta + list.items.length) % list.items.length })
            const handled = ({
                ArrowDown: () => move(1),
                ArrowUp: () => move(-1),
                Enter: () => choose(list.items[list.active]),
                Tab: () => choose(list.items[list.active]),
                Escape: () => setList(null),
            } as Record<string, () => void>)[event.key]
            if (handled && !event.shiftKey && !event.ctrlKey && !event.metaKey && !event.altKey) {
                event.preventDefault()
                event.stopPropagation()
                handled()
                return
            }
        }

        if (event.key === '{' || event.key === '}') {
            const result = typeBrace(state, event.key)
            if (result && result.state.text.length <= maxLength) {
                event.preventDefault()
                wrap.current = result.wrap ?? null
                commit(result.state)
                setList(null)
            }
        } else if (event.key === 'Backspace' && !event.ctrlKey && !event.metaKey && !event.altKey) {
            const next = deleteEmptyBraces(state)
            if (next) {
                event.preventDefault()
                wrap.current = null
                commit(next)
                setList(null)
            }
        }
    }

    const pieces = piecesOf(value, tokens, errors, list ? list.caret : null)
    const rendered: ReactNode[] = pieces.map((piece) => {
        const content = value.slice(piece.from, piece.to)
        const mark = list && piece.from === list.caret ? <span ref={caretMark} /> : null
        if (piece.kind === null && !piece.error) return <span key={piece.from}>{mark}{content}</span>
        return (
            <span key={piece.from}>
                {mark}
                <span
                    data-token={piece.kind ?? undefined}
                    data-token-error={piece.error ? '' : undefined}
                    className={cn(piece.kind && TOKEN_CLASSES[piece.kind], piece.error && ERROR_CLASSES)}
                >
                    {content}
                </span>
            </span>
        )
    })
    // Curseur en fin de texte : le repère suit le dernier morceau
    if (list && list.caret === value.length) rendered.push(<span key="caret" ref={caretMark} />)

    return (
        <div className="flex flex-col gap-1.5">
            <div className="relative">
                <textarea
                    ref={input}
                    aria-label={label}
                    aria-autocomplete="list"
                    aria-controls={list ? listId : undefined}
                    aria-activedescendant={list ? optionId(list.active) : undefined}
                    aria-invalid={messages.length > 0 || undefined}
                    aria-describedby={messages.length > 0 ? errorsId : undefined}
                    value={value}
                    maxLength={maxLength}
                    rows={1}
                    spellCheck
                    onChange={(event) => {
                        const element = event.currentTarget
                        if (wrap.current && openExpressionAt(element.value, element.selectionStart) !== wrap.current.open) wrap.current = null
                        onChange(element.value)
                        refreshList(element.value, element.selectionStart)
                    }}
                    onKeyDown={onKeyDown}
                    onSelect={(event) => {
                        // Curseur déplacé (flèches, clic) : la liste suit ou se ferme, sans jamais s'ouvrir
                        const element = event.currentTarget
                        if (list && element.selectionStart !== list.caret) {
                            const items = suggestionsAt(element.value, element.selectionStart, variables)
                            setList(items.length > 0 && element.selectionStart === element.selectionEnd
                                ? { items, active: 0, caret: element.selectionStart, text: element.value }
                                : null)
                        }
                    }}
                    onBlur={() => {
                        wrap.current = null
                        setList(null)
                    }}
                    onScroll={(event) => { if (layer.current) layer.current.scrollTop = event.currentTarget.scrollTop }}
                    className={cn(
                        controlClasses(false, null),
                        TEXT_BOX,
                        'block min-h-23 w-full resize-none overflow-hidden [-webkit-text-fill-color:transparent]',
                    )}
                />
                <div
                    ref={layer}
                    aria-hidden="true"
                    className={cn(TEXT_BOX, 'pointer-events-none absolute inset-0 overflow-hidden rounded-md border border-transparent text-foreground')}
                >
                    {rendered}
                    {/* Retour à la ligne final : le champ réserve une ligne vide, le calque aussi */}
                    {'​'}
                </div>
            </div>
            {messages.length > 0 && (
                <ul id={errorsId} className="flex flex-col gap-0.5 text-xs text-danger">
                    {messages.map((message) => (
                        <li key={message} className="flex items-center gap-1">
                            <Icon name="triangle-alert" size={12} className="shrink-0" /> {message}
                        </li>
                    ))}
                </ul>
            )}
            {list && createPortal(
                <ul
                    ref={listbox}
                    id={listId}
                    role="listbox"
                    aria-label="Suggestions"
                    className="fixed z-[1000] flex max-h-60 min-w-56 flex-col overflow-y-auto rounded-md border border-border bg-surface p-1 text-sm shadow-lg"
                >
                    {list.items.map((item, index) => (
                        <li
                            key={item.label}
                            id={optionId(index)}
                            role="option"
                            aria-selected={index === list.active}
                            // Le champ garde le focus (sinon `onBlur` fermerait la liste avant le clic)
                            onMouseDown={(event) => event.preventDefault()}
                            onClick={() => choose(item)}
                            className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 aria-selected:bg-primary-soft hover:bg-hover"
                        >
                            <Icon name={item.kind === 'variable' ? 'variable' : 'braces'} size={13} className="shrink-0 text-muted" />
                            <span className={cn('font-mono', item.kind === 'keyword' ? 'font-semibold text-primary-text' : 'text-info')}>{item.label}</span>
                            <span className="ml-auto pl-3 text-xs text-muted">{item.detail}</span>
                        </li>
                    ))}
                </ul>,
                document.body,
            )}
        </div>
    )
}
