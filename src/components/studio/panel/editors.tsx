'use client'

import { useState } from "react"
import { Button } from "@/components/ui/Button"
import { Icon } from "@/components/ui/Icon"
import { Input, Select } from "@/components/ui/Input"
import { defaultValue, newId } from "@/story/edit"
import {
    GRAPH_LIMITS, NUMERIC_COMPARISON_OPS, NUMERIC_EFFECT_OPS,
    type Block, type Comparison, type ComparisonOp, type Conditions, type Effect, type EffectOp, type Variable, type VariableValue,
} from "@/story/format"
import { ConditionalTextarea } from "./ConditionalTextarea"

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

/**
 * Contenu d'une page ou d'une fin : paragraphes (« Paragraphe 1 », « Paragraphe 2 »…) réordonnables, écrits avec
 * `{{nom}}` et `{{si}}` (`ConditionalTextarea`). Image et Son : étape « médias » (téléversement), désactivés d'ici là.
 */
export function BlocksEditor(
    { blocks, variables, onChange }: { blocks: Block[], variables: readonly Variable[], onChange: (blocks: Block[]) => void }
) {
    const move = (index: number, delta: -1 | 1) => {
        const next = [...blocks]
        const [block] = next.splice(index, 1)
        next.splice(index + delta, 0, block)
        onChange(next)
    }
    let paragraph = 0

    return (
        <div className="flex flex-col gap-2.5">
            {blocks.length > 0 && (
                <ol className="flex flex-col gap-2.5">
                    {blocks.map((block, index) => {
                        const label = block.type === 'text' ? `Paragraphe ${++paragraph}` : 'Image'
                        return (
                            <li key={block.id} className="rounded-md border border-border bg-surface">
                                <div className="flex items-center gap-1 border-b border-border px-2 py-1 text-xs font-medium text-muted">
                                    <Icon name={block.type === 'text' ? 'type' : 'image'} size={13} /> {label}
                                    <span className="ml-auto flex">
                                        <Button variant="ghost" size="sm" icon="chevron-up" aria-label="Monter" disabled={index === 0} onClick={() => move(index, -1)} />
                                        <Button variant="ghost" size="sm" icon="chevron-down" aria-label="Descendre" disabled={index === blocks.length - 1} onClick={() => move(index, 1)} />
                                        <Button
                                            variant="danger-ghost"
                                            size="sm"
                                            icon="trash-2"
                                            aria-label={block.type === 'text' ? 'Supprimer le paragraphe' : "Supprimer l'image"}
                                            onClick={() => onChange(blocks.filter((candidate) => candidate.id !== block.id))}
                                        />
                                    </span>
                                </div>
                                <div className="p-2">
                                    {block.type === 'text' ? (
                                        <ConditionalTextarea
                                            label={label}
                                            value={block.text}
                                            maxLength={GRAPH_LIMITS.blockTextLength}
                                            variables={variables}
                                            onChange={(text) => onChange(blocks.map((candidate) => (candidate.id === block.id ? { ...block, text } : candidate)))}
                                        />
                                    ) : (
                                        <p className="truncate text-xs text-muted">{block.alt || block.src || 'Image'} — modifiable à l&apos;étape médias.</p>
                                    )}
                                </div>
                            </li>
                        )
                    })}
                </ol>
            )}
            {/* Rien n'est coupé : les boutons passent à la ligne si besoin (retour du PO 2026-12-04) */}
            <div className="flex flex-wrap gap-2">
                <Button
                    variant="secondary"
                    size="sm"
                    icon="type"
                    disabled={blocks.length >= GRAPH_LIMITS.blocksPerNode}
                    onClick={() => onChange([...blocks, { id: newId('b'), type: 'text', text: '' }])}
                >
                    Ajouter un paragraphe
                </Button>
                <Button variant="secondary" size="sm" icon="image" disabled title="Bientôt">Image</Button>
                <Button variant="secondary" size="sm" icon="music" disabled title="Bientôt">Son</Button>
            </div>
            <p className="text-xs text-muted">
                Variable : <code className="font-mono text-primary-text">{'{{nom}}'}</code> · Condition :{' '}
                <code className="font-mono text-primary-text">{'{{si …}} … {{fin}}'}</code>
            </p>
        </div>
    )
}
