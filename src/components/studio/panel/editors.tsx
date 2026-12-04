'use client'

import { useEffect, useRef, useState } from "react"
import { Button } from "@/components/ui/Button"
import { Segmented, Switch } from "@/components/ui/Choice"
import { Field } from "@/components/ui/Field"
import { Icon } from "@/components/ui/Icon"
import { Input, Select, Textarea } from "@/components/ui/Input"
import type { MediaKind } from "@/lib/media-files"
import { defaultValue, newId } from "@/story/edit"
import {
    GRAPH_LIMITS, NUMERIC_COMPARISON_OPS, NUMERIC_EFFECT_OPS,
    type Block, type SoundMode, type Comparison, type ComparisonOp, type Conditions, type Effect, type EffectOp, type Variable, type VariableValue,
} from "@/story/format"
import { ConditionalTextarea } from "./ConditionalTextarea"
import { useMedia, type MediaDto } from "./media"
import { MediaPicker } from "./MediaPanel"

/**
 * Éditeurs réutilisés par les panneaux : valeur typée, conditions (OU de groupes ET), effets, blocs de contenu.
 * Composants contrôlés : ils reçoivent la valeur et renvoient la nouvelle par `onChange`.
 */

const COMPARISON_LABELS: Record<ComparisonOp, string> = { '==': '=', '!=': '≠', '>=': '≥', '<=': '≤', '>': '>', '<': '<' }
const EFFECT_LABELS: Record<EffectOp, string> = { '=': '=', '+=': '+=', '-=': '−=' }

/** Valeur d'une variable selon son type : oui/non, nombre, texte. */
export function ValueInput(
    { variable, value, onChange, label, disabled }:
    { variable: Variable | undefined, value: VariableValue, onChange: (value: VariableValue) => void, label: string, disabled?: boolean }
) {
    if (variable?.type === 'boolean') {
        return (
            <Select controlSize="sm" aria-label={label} disabled={disabled} value={value ? 'true' : 'false'} onChange={(e) => onChange(e.target.value === 'true')}>
                <option value="true">oui</option>
                <option value="false">non</option>
            </Select>
        )
    }
    if (variable?.type === 'number') return <NumberInput value={Number(value)} onChange={onChange} label={label} disabled={disabled} />
    return <Input controlSize="sm" aria-label={label} disabled={disabled} maxLength={GRAPH_LIMITS.textValueLength} value={String(value)} onChange={(e) => onChange(e.target.value)} />
}

/**
 * Nombre : la saisie en cours (« - », « 1. », vide) reste affichée telle quelle ; seule une valeur complète est
 * transmise. Le texte du champ revient à la valeur enregistrée quand il perd le focus.
 */
function NumberInput({ value, onChange, label, disabled }: { value: number, onChange: (value: number) => void, label: string, disabled?: boolean }) {
    const [draft, setDraft] = useState<string | null>(null)
    return (
        <Input
            controlSize="sm"
            type="number"
            aria-label={label}
            disabled={disabled}
            value={draft ?? String(value)}
            onChange={(e) => {
                setDraft(e.target.value)
                if (Number.isFinite(e.target.valueAsNumber)) onChange(e.target.valueAsNumber)
            }}
            onBlur={() => setDraft(null)}
        />
    )
}

function VariableSelect({ variables, value, onChange }: { variables: Variable[], value: string, onChange: (id: string) => void }) {
    return (
        <Select controlSize="sm" aria-label="Variable" value={value} onChange={(e) => onChange(e.target.value)} className="font-mono">
            {variables.map((variable) => <option key={variable.id} value={variable.id}>{variable.name}</option>)}
        </Select>
    )
}

/** Nouvelle variable choisie : valeur remise au type, opérateur ramené à un opérateur permis. */
function retype<T extends Comparison | Effect>(operation: T, variable: Variable | undefined, numericOps: readonly string[], fallback: T['op']): T {
    const next = { ...operation, value: defaultValue(variable?.type ?? 'number') }
    if (variable?.type !== 'number' && numericOps.includes(next.op)) next.op = fallback
    return next
}

// ----------------------------------------------------------------- Conditions

export function ConditionsEditor(
    { conditions, variables, onChange }: { conditions: Conditions, variables: Variable[], onChange: (conditions: Conditions) => void }
) {
    if (variables.length === 0) return <p className="text-xs text-muted">Crée d&apos;abord une variable (onglet Variables).</p>

    const first = variables[0]
    const newComparison = (): Comparison => ({ var: first.id, op: '==', value: defaultValue(first.type) })
    const update = (g: number, c: number, patch: Partial<Comparison>) => onChange(conditions.map((group, gi) => gi !== g ? group : group.map((comparison, ci) => {
        if (ci !== c) return comparison
        const next = { ...comparison, ...patch }
        return patch.var === undefined ? next : retype(next, variables.find((candidate) => candidate.id === patch.var), NUMERIC_COMPARISON_OPS, '==')
    })))
    const remove = (g: number, c: number) => onChange(
        conditions.map((group, gi) => (gi !== g ? group : group.filter((_, ci) => ci !== c))).filter((group) => group.length > 0),
    )

    return (
        <div className="flex flex-col gap-2">
            {conditions.length === 0 && <p className="text-xs text-muted">Aucune condition : toujours disponible.</p>}
            {conditions.map((group, g) => (
                <div key={g} className="flex flex-col gap-2">
                    {g > 0 && <div className="text-center text-[11px] font-semibold tracking-[.09em] text-muted uppercase">ou</div>}
                    <div className="flex flex-col gap-2 rounded-md border border-border bg-surface-2 p-2.5">
                        <div className="text-[11px] font-semibold tracking-[.09em] text-muted uppercase">Toutes ces conditions</div>
                        {group.map((comparison, c) => {
                            const variable = variables.find((candidate) => candidate.id === comparison.var)
                            const ops = (Object.keys(COMPARISON_LABELS) as ComparisonOp[])
                                .filter((op) => variable?.type === 'number' || !NUMERIC_COMPARISON_OPS.includes(op))
                            return (
                                <div key={c} className="grid grid-cols-[minmax(0,1.3fr)_64px_minmax(0,1fr)_auto] items-center gap-1.5">
                                    <VariableSelect variables={variables} value={comparison.var} onChange={(id) => update(g, c, { var: id })} />
                                    <Select controlSize="sm" aria-label="Opérateur" value={comparison.op} onChange={(e) => update(g, c, { op: e.target.value as ComparisonOp })}>
                                        {ops.map((op) => <option key={op} value={op}>{COMPARISON_LABELS[op]}</option>)}
                                    </Select>
                                    <ValueInput variable={variable} value={comparison.value} label="Valeur" onChange={(value) => update(g, c, { value })} />
                                    <Button variant="danger-ghost" size="sm" icon="x" aria-label="Retirer la condition" onClick={() => remove(g, c)} />
                                </div>
                            )
                        })}
                        {group.length < GRAPH_LIMITS.comparisonsPerGroup && (
                            <Button
                                variant="ghost"
                                size="sm"
                                icon="plus"
                                className="self-start"
                                onClick={() => onChange(conditions.map((existing, gi) => (gi === g ? [...existing, newComparison()] : existing)))}
                            >
                                Et…
                            </Button>
                        )}
                    </div>
                </div>
            ))}
            {conditions.length < GRAPH_LIMITS.conditionGroups && (
                <Button variant="secondary" size="sm" icon="plus" className="self-start" onClick={() => onChange([...conditions, [newComparison()]])}>
                    {conditions.length === 0 ? 'Ajouter une condition' : 'Ou…'}
                </Button>
            )}
        </div>
    )
}

// ----------------------------------------------------------------- Effets

export function EffectsEditor({ effects, variables, onChange }: { effects: Effect[], variables: Variable[], onChange: (effects: Effect[]) => void }) {
    if (variables.length === 0) return <p className="text-xs text-muted">Crée d&apos;abord une variable (onglet Variables).</p>

    const update = (i: number, patch: Partial<Effect>) => onChange(effects.map((effect, index) => {
        if (index !== i) return effect
        const next = { ...effect, ...patch }
        return patch.var === undefined ? next : retype(next, variables.find((candidate) => candidate.id === patch.var), NUMERIC_EFFECT_OPS, '=')
    }))
    const first = variables[0]
    const newEffect = (): Effect => first.type === 'number' ? { var: first.id, op: '+=', value: 1 } : { var: first.id, op: '=', value: defaultValue(first.type) }

    return (
        <div className="flex flex-col gap-2">
            {effects.length === 0 && <p className="text-xs text-muted">Aucun effet.</p>}
            {effects.map((effect, i) => {
                const variable = variables.find((candidate) => candidate.id === effect.var)
                const ops = (Object.keys(EFFECT_LABELS) as EffectOp[]).filter((op) => variable?.type === 'number' || !NUMERIC_EFFECT_OPS.includes(op))
                return (
                    <div key={i} className="grid grid-cols-[minmax(0,1.3fr)_64px_minmax(0,1fr)_auto] items-center gap-1.5">
                        <VariableSelect variables={variables} value={effect.var} onChange={(id) => update(i, { var: id })} />
                        <Select controlSize="sm" aria-label="Opération" value={effect.op} onChange={(e) => update(i, { op: e.target.value as EffectOp })}>
                            {ops.map((op) => <option key={op} value={op}>{EFFECT_LABELS[op]}</option>)}
                        </Select>
                        <ValueInput variable={variable} value={effect.value} label="Valeur" onChange={(value) => update(i, { value })} />
                        <Button variant="danger-ghost" size="sm" icon="x" aria-label="Retirer l'effet" onClick={() => onChange(effects.filter((_, index) => index !== i))} />
                    </div>
                )
            })}
            {effects.length < GRAPH_LIMITS.effectsPerChoice && (
                <Button variant="secondary" size="sm" icon="plus" className="self-start" onClick={() => onChange([...effects, newEffect()])}>
                    Ajouter un effet
                </Button>
            )}
        </div>
    )
}

// ----------------------------------------------------------------- Blocs

type BlockOf<T extends Block['type']> = Extract<Block, { type: T }>
const BLOCK_ICONS = { text: 'type', image: 'image', sound: 'music', 'stop-ambience': 'volume-2' } as const
const DELETE_LABELS: Record<Block['type'], string> = {
    text: 'Supprimer le paragraphe',
    image: "Supprimer l'image",
    sound: 'Supprimer le son',
    'stop-ambience': "Supprimer l'arrêt de l'ambiance",
}

/** Nom du média cité par un bloc (ou repère s'il a disparu de la médiathèque). */
function MediaName({ media }: { media: MediaDto | undefined }) {
    return <p className="truncate text-sm font-medium" title={media?.name}>{media?.name ?? 'Média introuvable'}</p>
}

function ImageBlockEditor(
    { block, media, onChange, onReplace }:
    { block: BlockOf<'image'>, media: MediaDto | undefined, onChange: (block: BlockOf<'image'>) => void, onReplace: () => void }
) {
    return (
        <div className="flex flex-col gap-2.5">
            <div className="flex items-center gap-2.5">
                {media && (
                    // Fichier servi tel quel par Supabase Storage (pas d'optimisation next/image)
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={media.url} alt="" className="size-14 shrink-0 rounded-sm border border-border object-cover" />
                )}
                <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
                    <MediaName media={media} />
                    <Button variant="ghost" size="sm" icon="image" onClick={onReplace}>Changer l&apos;image</Button>
                </div>
            </div>
            <Field label="Texte alternatif" hint="Décrit l'image aux personnes qui ne la voient pas.">
                <Textarea
                    rows={2}
                    data-alt-for={block.id}
                    maxLength={GRAPH_LIMITS.imageAltLength}
                    value={block.alt}
                    onChange={(e) => onChange({ ...block, alt: e.target.value })}
                />
            </Field>
        </div>
    )
}

function SoundBlockEditor(
    { block, media, onChange, onReplace }:
    { block: BlockOf<'sound'>, media: MediaDto | undefined, onChange: (block: BlockOf<'sound'>) => void, onReplace: () => void }
) {
    return (
        <div className="flex flex-col gap-2.5">
            <div className="flex min-w-0 items-center justify-between gap-2">
                <MediaName media={media} />
                <Button variant="ghost" size="sm" icon="music" onClick={onReplace}>Changer le son</Button>
            </div>
            {media && <audio controls preload="none" src={media.url} className="h-9 w-full" />}
            <div className="flex flex-col gap-1">
                <span className="text-small font-semibold">Type</span>
                <Segmented<SoundMode>
                    label="Type"
                    value={block.mode}
                    onChange={(mode) => onChange({ ...block, mode })}
                    options={[{ value: 'effect', label: 'Effet' }, { value: 'ambience', label: 'Ambiance' }]}
                />
                <span className="text-xs text-muted">{block.mode === 'effect' ? 'Joue sur cette page.' : 'Continue sur les pages suivantes.'}</span>
            </div>
            <Switch className="justify-between" checked={block.loop} onChange={(e) => onChange({ ...block, loop: e.target.checked })}>
                <span className="font-medium">Boucle</span>
            </Switch>
        </div>
    )
}

/**
 * Contenu d'une page ou d'une fin : paragraphes (« Paragraphe 1 », « Paragraphe 2 »…) écrits avec `{{nom}}` et
 * `{{si}}` (`ConditionalTextarea`), images, sons et « Arrêter l'ambiance » (ADR 0039), réordonnables. Image et Son
 * citent un média de la médiathèque, choisi dans « Choisir une image / un son » (ou téléversé depuis la fenêtre).
 */
export function BlocksEditor(
    { blocks, variables, onChange }: { blocks: Block[], variables: readonly Variable[], onChange: (blocks: Block[]) => void }
) {
    const { items } = useMedia()
    /** Fenêtre ouverte : ajout d'un bloc (`blockId` absent) ou changement du média d'un bloc */
    const [picking, setPicking] = useState<{ kind: MediaKind, blockId?: string } | null>(null)
    /**
     * État le plus récent, lu par `pick` : un téléversement depuis la fenêtre se termine plus tard ; son résultat ne
     * doit ni repartir d'un contenu ou d'un graphe périmés, ni s'appliquer si la fenêtre a été fermée entre-temps.
     */
    const latest = useRef({ blocks, onChange, picking })
    useEffect(() => {
        latest.current = { blocks, onChange, picking }
    })
    /** Bloc image ajouté depuis le panneau : son texte alternatif prend le focus */
    const [focusId, setFocusId] = useState<string | null>(null)
    const full = blocks.length >= GRAPH_LIMITS.blocksPerNode

    // Focus une fois la fenêtre fermée (sinon le dialogue natif rend le focus au bouton qui l'a ouverte)
    useEffect(() => {
        if (!focusId || picking) return
        const frame = requestAnimationFrame(() => {
            document.querySelector<HTMLElement>(`[data-alt-for="${focusId}"]`)?.focus()
            setFocusId(null)
        })
        return () => cancelAnimationFrame(frame)
    }, [focusId, picking])
    const mediaById = new Map(items.map((media) => [media.id, media]))

    const move = (index: number, delta: -1 | 1) => {
        const next = [...blocks]
        const [block] = next.splice(index, 1)
        next.splice(index + delta, 0, block)
        onChange(next)
    }
    const update = (block: Block) => onChange(blocks.map((candidate) => (candidate.id === block.id ? block : candidate)))
    const add = (block: Block) => onChange([...blocks, block])

    /** `opened` : la fenêtre d'où vient le choix ; ignoré si elle n'est plus ouverte (fermée, ou choix déjà fait). */
    function pick(media: MediaDto, opened: NonNullable<typeof picking>) {
        const { blocks: current, onChange: apply, picking: open } = latest.current
        if (open !== opened) return
        const target = opened.blockId ? current.find((block) => block.id === opened.blockId) : undefined
        if (target && (target.type === 'image' || target.type === 'sound')) {
            apply(current.map((block) => (block.id === target.id ? { ...target, media: media.id } : block)))
        } else if (opened.kind === 'image') {
            const id = newId('b')
            apply([...current, { id, type: 'image', media: media.id, alt: '' }])
            setFocusId(id)
        } else apply([...current, { id: newId('b'), type: 'sound', media: media.id, mode: 'effect', loop: false }])
        latest.current.picking = null
        setPicking(null)
    }

    let paragraph = 0

    return (
        <div className="flex flex-col gap-2.5">
            {blocks.length > 0 && (
                <ol className="flex flex-col gap-2.5">
                    {blocks.map((block, index) => {
                        const label = block.type === 'text' ? `Paragraphe ${++paragraph}`
                            : block.type === 'image' ? 'Image' : block.type === 'sound' ? 'Son' : "Arrêter l'ambiance"
                        return (
                            <li key={block.id} className="rounded-md border border-border bg-surface">
                                <div className="flex items-center gap-1 border-b border-border px-2 py-1 text-xs font-medium text-muted">
                                    <Icon name={BLOCK_ICONS[block.type]} size={13} /> {label}
                                    <span className="ml-auto flex">
                                        <Button variant="ghost" size="sm" icon="chevron-up" aria-label="Monter" disabled={index === 0} onClick={() => move(index, -1)} />
                                        <Button variant="ghost" size="sm" icon="chevron-down" aria-label="Descendre" disabled={index === blocks.length - 1} onClick={() => move(index, 1)} />
                                        <Button
                                            variant="danger-ghost"
                                            size="sm"
                                            icon="trash-2"
                                            aria-label={DELETE_LABELS[block.type]}
                                            onClick={() => onChange(blocks.filter((candidate) => candidate.id !== block.id))}
                                        />
                                    </span>
                                </div>
                                <div className="p-2">
                                    {block.type === 'text' && (
                                        <ConditionalTextarea
                                            label={label}
                                            value={block.text}
                                            maxLength={GRAPH_LIMITS.blockTextLength}
                                            variables={variables}
                                            onChange={(text) => update({ ...block, text })}
                                        />
                                    )}
                                    {block.type === 'image' && (
                                        <ImageBlockEditor
                                            block={block}
                                            media={mediaById.get(block.media)}
                                            onChange={update}
                                            onReplace={() => setPicking({ kind: 'image', blockId: block.id })}
                                        />
                                    )}
                                    {block.type === 'sound' && (
                                        <SoundBlockEditor
                                            block={block}
                                            media={mediaById.get(block.media)}
                                            onChange={update}
                                            onReplace={() => setPicking({ kind: 'sound', blockId: block.id })}
                                        />
                                    )}
                                    {block.type === 'stop-ambience' && (
                                        <p className="text-sm text-muted">Coupe l&apos;ambiance en arrivant sur cette page.</p>
                                    )}
                                </div>
                            </li>
                        )
                    })}
                </ol>
            )}
            {/* Rien n'est coupé : les boutons passent à la ligne si besoin (retour du PO 2026-12-04) */}
            <div className="flex flex-wrap gap-2">
                <Button variant="secondary" size="sm" icon="type" disabled={full} onClick={() => add({ id: newId('b'), type: 'text', text: '' })}>
                    Ajouter un paragraphe
                </Button>
                <Button variant="secondary" size="sm" icon="image" disabled={full} onClick={() => setPicking({ kind: 'image' })}>Image</Button>
                <Button variant="secondary" size="sm" icon="music" disabled={full} onClick={() => setPicking({ kind: 'sound' })}>Son</Button>
                <Button variant="secondary" size="sm" icon="volume-2" disabled={full} onClick={() => add({ id: newId('b'), type: 'stop-ambience' })}>
                    Arrêter l&apos;ambiance
                </Button>
            </div>
            <p className="text-xs text-muted">
                Variable : <code className="font-mono text-primary-text">{'{{nom}}'}</code> · Condition :{' '}
                <code className="font-mono text-primary-text">{'{{si …}} … {{fin}}'}</code>
            </p>
            {picking && (
                <MediaPicker
                    kind={picking.kind}
                    open
                    onClose={() => {
                        latest.current.picking = null
                        setPicking(null)
                    }}
                    onPick={(media) => pick(media, picking)}
                />
            )}
        </div>
    )
}
