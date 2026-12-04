'use client'

import { useState, type ReactNode } from "react"
import { Button } from "@/components/ui/Button"
import { Segmented, Switch } from "@/components/ui/Choice"
import { Badge } from "@/components/ui/Feedback"
import { Field } from "@/components/ui/Field"
import { Icon, type IconName } from "@/components/ui/Icon"
import { Input, Select, Textarea } from "@/components/ui/Input"
import { Tooltip } from "@/components/ui/Overlay"
import { cn } from "@/lib/cn"
import { describeConditions, describeEffect } from "../_lib/engine"
import { END_KIND_LABELS, NODE_TYPE_LABELS, type EndKind, type Variable, type VariableType } from "../_lib/format"
import { BlocksEditor, ConditionsEditor, EffectsEditor, ValueInput, defaultValue } from "./editors"
import { nodeTitle, newId, type ChoiceFlowEdge, type FlowEdge, type FlowNode, type RouteFlowEdge } from "./flow"
import { TYPE_ICON } from "./nodes"

/**
 * LAB — panneau latéral droit (400 px) avec rail d'icônes (48 px) : Élément (selon la sélection),
 * Variables, Déclencheurs (plus tard), Réglages de l'histoire, Réduire.
 * Un seul endroit d'édition par donnée : le panneau Page liste ses choix (sommaire + ordre), un clic
 * sur l'un d'eux sélectionne l'arête et ouvre le panneau Choix (décision PO 2026-12-03).
 */

export type Selection = { kind: 'node', id: string } | { kind: 'edge', id: string } | null
export type PanelTab = 'element' | 'variables' | 'triggers' | 'settings'

export type StudioActions = {
    nodes: FlowNode[]
    edges: FlowEdge[]
    variables: Variable[]
    meta: { title: string, blurb: string }
    numbers: Record<string, number>
    /** Le dernier choix créé : son libellé prend le focus */
    focusEdgeId: string | null
    /** Le libellé a pris le focus une fois : ne plus le redonner */
    clearFocusEdge: () => void
    selectNode: (id: string) => void
    selectEdge: (id: string) => void
    updateNodeData: (id: string, update: (data: never) => object) => void
    updateEdgeData: (id: string, update: (data: never) => object) => void
    setEdgeTarget: (id: string, target: string) => void
    addOut: (sourceId: string, target: string | 'new-page') => void
    moveOut: (edgeId: string, delta: -1 | 1) => void
    remove: (selection: NonNullable<Selection>) => void
    setVariables: (variables: Variable[]) => void
    setMeta: (meta: { title: string, blurb: string }) => void
    testFrom: (nodeId: string) => void
}

const RAIL: { tab: PanelTab, icon: IconName, label: string }[] = [
    { tab: 'element', icon: 'file-text', label: 'Élément sélectionné' },
    { tab: 'variables', icon: 'variable', label: 'Variables' },
    { tab: 'triggers', icon: 'zap', label: 'Déclencheurs (plus tard)' },
]

export function SidePanel(
    { selection, tab, onTab, collapsed, onCollapse, actions }:
    {
        selection: Selection
        tab: PanelTab
        onTab: (tab: PanelTab) => void
        collapsed: boolean
        onCollapse: (collapsed: boolean) => void
        actions: StudioActions
    }
) {
    const railButton = (item: { tab: PanelTab, icon: IconName, label: string }) => (
        <Tooltip key={item.tab} content={item.label} side="left">
            <button
                type="button"
                aria-label={item.label}
                aria-pressed={!collapsed && tab === item.tab}
                onClick={() => { onTab(item.tab); onCollapse(false) }}
                className={cn(
                    'relative grid size-9 cursor-pointer place-items-center rounded-md text-muted transition-colors duration-150 hover:bg-hover hover:text-foreground',
                    'aria-pressed:bg-primary-soft aria-pressed:text-primary-text',
                    "aria-pressed:before:absolute aria-pressed:before:top-1.5 aria-pressed:before:-left-1.5 aria-pressed:before:h-6 aria-pressed:before:w-0.75 aria-pressed:before:rounded-full aria-pressed:before:bg-primary-text aria-pressed:before:content-['']",
                )}
            >
                <Icon name={item.icon} size={18} />
            </button>
        </Tooltip>
    )

    return (
        <aside aria-label="Panneau de l'élément" className="flex h-full shrink-0 border-l border-border bg-surface">
            <nav aria-label="Panneaux" className="flex w-12 flex-col items-center gap-1.5 border-r border-border py-2.5">
                {RAIL.map(railButton)}
                <span className="my-1 h-px w-6 bg-border" />
                {railButton({ tab: 'settings', icon: 'settings', label: "Réglages de l'histoire" })}
                <span className="mt-auto" />
                <Tooltip content={collapsed ? 'Ouvrir le panneau' : 'Réduire le panneau'} side="left">
                    <Button variant="ghost" size="sm" icon="panel-right-close" aria-label={collapsed ? 'Ouvrir le panneau' : 'Réduire le panneau'} onClick={() => onCollapse(!collapsed)} />
                </Tooltip>
            </nav>
            {!collapsed && (
                <div className="flex w-88 flex-col overflow-hidden">
                    {tab === 'element' && <ElementPanel selection={selection} actions={actions} />}
                    {tab === 'variables' && <VariablesPanel actions={actions} />}
                    {tab === 'triggers' && <Later title="Déclencheurs" text="« QUAND … ALORS … » : pour plus tard." />}
                    {tab === 'settings' && <SettingsPanel actions={actions} />}
                </div>
            )}
        </aside>
    )
}

// ----------------------------------------------------------------- Gabarit

function PanelFrame(
    { icon, eyebrow, title, back, footer, children }:
    { icon: IconName, eyebrow: ReactNode, title: ReactNode, back?: ReactNode, footer?: ReactNode, children: ReactNode }
) {
    return (
        <>
            <header className="border-b border-border px-4 pt-3 pb-3.5">
                {back}
                <div className="flex items-center gap-1.5 text-[11.5px] font-semibold tracking-[.09em] text-muted uppercase">
                    <Icon name={icon} size={13} /> {eyebrow}
                </div>
                <h2 className="mt-1 truncate text-[17px]">{title}</h2>
            </header>
            <div className="flex flex-1 flex-col gap-5 overflow-y-auto px-4 py-4">{children}</div>
            {footer && <footer className="flex items-center justify-between gap-2 border-t border-border bg-surface-2 px-4 py-2.5">{footer}</footer>}
        </>
    )
}

function Section({ title, action, children }: { title: string, action?: ReactNode, children: ReactNode }) {
    return (
        <section className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
                <h3 className="text-[11.5px] font-semibold tracking-[.09em] text-muted uppercase">{title}</h3>
                {action}
            </div>
            {children}
        </section>
    )
}

function Later({ title, text }: { title: string, text: string }) {
    return (
        <PanelFrame icon="clock" eyebrow="Plus tard" title={title}>
            <p className="text-sm text-muted">{text}</p>
        </PanelFrame>
    )
}

// ----------------------------------------------------------------- Élément

function ElementPanel({ selection, actions }: { selection: Selection, actions: StudioActions }) {
    if (selection?.kind === 'node') {
        const node = actions.nodes.find((candidate) => candidate.id === selection.id)
        if (node) return <NodePanel key={node.id} node={node} actions={actions} />
    }
    if (selection?.kind === 'edge') {
        const edge = actions.edges.find((candidate) => candidate.id === selection.id)
        if (edge?.type === 'choice') return <ChoicePanel key={edge.id} edge={edge} actions={actions} />
        if (edge?.type === 'route') return <RoutePanel key={edge.id} edge={edge} actions={actions} />
        if (edge?.type === 'next') {
            const start = actions.nodes.find((candidate) => candidate.type === 'start')
            if (start) return <NodePanel node={start} actions={actions} />
        }
    }
    return (
        <PanelFrame icon="mouse-pointer-2" eyebrow="Aucune sélection" title="Sélectionne un élément">
            <ul className="flex flex-col gap-2 text-sm text-muted">
                <li>Clique sur une <strong className="text-foreground">page</strong> pour éditer son contenu et voir ses choix.</li>
                <li>Clique sur la <strong className="text-foreground">pastille d&apos;un choix</strong> pour régler ses conditions et ses effets.</li>
                <li>Tire un lien depuis la poignée droite d&apos;une page : vers une autre page (nouveau choix) ou dans le vide (nouvelle page).</li>
                <li>Nouveau nœud : bouton de la barre d&apos;outils (ou <kbd className="font-mono">P</kbd> page, <kbd className="font-mono">F</kbd> fin, <kbd className="font-mono">A</kbd> aiguillage, <kbd className="font-mono">N</kbd> note), puis clique où le placer.</li>
                <li>Glisser : déplacer le canevas · <kbd className="font-mono">Maj</kbd> + glisser : sélection par zone · <kbd className="font-mono">Maj</kbd> + clic : sélection multiple · molette : zoom.</li>
                <li><kbd className="font-mono">Suppr</kbd> supprime, <kbd className="font-mono">Ctrl Z</kbd> annule.</li>
            </ul>
        </PanelFrame>
    )
}

function NodePanel({ node, actions }: { node: FlowNode, actions: StudioActions }) {
    const eyebrow = <>{NODE_TYPE_LABELS[node.type]}{node.type !== 'start' && ` · #${actions.numbers[node.id]}`}</>
    const remove = node.type === 'start'
        ? <span className="text-xs text-muted">Le début ne peut pas être supprimé.</span>
        : <Button variant="danger-ghost" size="sm" icon="trash-2" onClick={() => actions.remove({ kind: 'node', id: node.id })}>Supprimer</Button>
    const test = (node.type === 'page' || node.type === 'start') && (
        <Button variant="secondary" size="sm" icon="play" onClick={() => actions.testFrom(node.id)}>Tester d&apos;ici</Button>
    )

    switch (node.type) {
        case 'start': {
            const next = actions.edges.find((edge) => edge.type === 'next' && edge.source === node.id)
            return (
                <PanelFrame icon="play" eyebrow={eyebrow} title="Début de l'histoire" footer={<>{remove}{test}</>}>
                    <Field label="Première page" hint="Unique et non supprimable : c'est là que commence la lecture.">
                        <TargetSelect actions={actions} value={next?.target ?? ''} onChange={(target) => next ? actions.setEdgeTarget(next.id, target) : actions.addOut(node.id, target)} exclude={node.id} />
                    </Field>
                </PanelFrame>
            )
        }
        case 'page':
            return (
                <PanelFrame icon="file-text" eyebrow={eyebrow} title={node.data.title || 'Sans titre'} footer={<>{remove}{test}</>}>
                    <Field label="Titre">
                        <Input value={node.data.title} onChange={(e) => actions.updateNodeData(node.id, (data: typeof node.data) => ({ ...data, title: e.target.value }))} />
                    </Field>
                    <Switch
                        className="justify-between"
                        checked={node.data.showTitle}
                        onChange={(e) => actions.updateNodeData(node.id, (data: typeof node.data) => ({ ...data, showTitle: e.target.checked }))}
                    >
                        <span>
                            <span className="block font-medium">Afficher le titre au lecteur</span>
                            <span className="block text-xs text-muted">Sinon, il ne sert qu&apos;à te repérer dans le studio.</span>
                        </span>
                    </Switch>
                    <Section title="Contenu">
                        <BlocksEditor blocks={node.data.blocks} onChange={(blocks) => actions.updateNodeData(node.id, (data: typeof node.data) => ({ ...data, blocks }))} />
                    </Section>
                    <OutList node={node} actions={actions} />
                </PanelFrame>
            )
        case 'end':
            return (
                <PanelFrame icon="flag" eyebrow={eyebrow} title={node.data.title || 'Sans titre'} footer={remove}>
                    <Field label="Titre">
                        <Input value={node.data.title} onChange={(e) => actions.updateNodeData(node.id, (data: typeof node.data) => ({ ...data, title: e.target.value }))} />
                    </Field>
                    <Field label="Type de fin" hint="« Secrète » : cachée dans le compteur de fins tant qu'elle n'est pas découverte.">
                        <Segmented<EndKind>
                            label="Type de fin"
                            value={node.data.kind}
                            onChange={(kind) => actions.updateNodeData(node.id, (data: typeof node.data) => ({ ...data, kind }))}
                            options={(Object.keys(END_KIND_LABELS) as EndKind[]).map((kind) => ({ value: kind, label: END_KIND_LABELS[kind] }))}
                        />
                    </Field>
                    <Section title="Contenu">
                        <BlocksEditor blocks={node.data.blocks} onChange={(blocks) => actions.updateNodeData(node.id, (data: typeof node.data) => ({ ...data, blocks }))} />
                    </Section>
                </PanelFrame>
            )
        case 'router':
            return (
                <PanelFrame icon="git-branch" eyebrow={eyebrow} title={node.data.title || 'Aiguillage'} footer={remove}>
                    <Field label="Question (pour toi seulement)" hint="Le lecteur ne voit jamais un aiguillage : il passe directement à la route choisie.">
                        <Input value={node.data.title} onChange={(e) => actions.updateNodeData(node.id, (data: typeof node.data) => ({ ...data, title: e.target.value }))} />
                    </Field>
                    <OutList node={node} actions={actions} />
                </PanelFrame>
            )
        case 'note':
            return (
                <PanelFrame icon="sticky-note" eyebrow="Note" title="Note" footer={remove}>
                    <Field label="Texte" hint="Visible seulement dans le studio.">
                        <Textarea value={node.data.text} onChange={(e) => actions.updateNodeData(node.id, (data: typeof node.data) => ({ ...data, text: e.target.value }))} />
                    </Field>
                </PanelFrame>
            )
    }
}

/** Sommaire des sorties d'une page (choix) ou d'un aiguillage (routes) : ordre, accès au panneau de l'arête, ajout. */
function OutList({ node, actions }: { node: FlowNode, actions: StudioActions }) {
    const [adding, setAdding] = useState(false)
    const isRouter = node.type === 'router'
    const outs = actions.edges
        .filter((edge): edge is ChoiceFlowEdge | RouteFlowEdge => edge.source === node.id && (edge.type === 'choice' || edge.type === 'route'))
        // « Sinon » toujours en dernier, puis ordre d'évaluation / d'affichage
        .sort((a, b) => Number(isDefaultRoute(a)) - Number(isDefaultRoute(b)) || (a.data?.order ?? 0) - (b.data?.order ?? 0))
    const target = (id: string) => actions.nodes.find((candidate) => candidate.id === id)

    return (
        <Section
            title={isRouter ? `Routes (${outs.length})` : `Choix (${outs.length})`}
            action={!adding && <Button variant="ghost" size="sm" icon="plus" onClick={() => setAdding(true)}>{isRouter ? 'Ajouter une route' : 'Ajouter un choix'}</Button>}
        >
            {isRouter && <p className="text-xs text-muted">Évaluées dans l&apos;ordre ; la première vraie l&apos;emporte. « Sinon » toujours en dernier.</p>}
            {outs.length === 0 && !adding && (
                <p className="rounded-md border border-dashed border-warning/60 px-3 py-2.5 text-xs text-muted">
                    <Icon name="triangle-alert" size={13} className="mr-1 inline text-warning" />
                    {isRouter ? 'Aucune route : le lecteur serait bloqué.' : 'Aucun choix : page sans issue (ajoute un choix ou relie-la à une fin).'}
                </p>
            )}
            <ol className="flex flex-col gap-1.5">
                {outs.map((edge, index) => {
                    const isDefault = edge.type === 'route' && edge.data?.default
                    const movable = !isDefault
                    const lastMovable = outs.filter((out) => !(out.type === 'route' && out.data?.default)).length - 1
                    return (
                        <li key={edge.id} className="flex items-stretch gap-1">
                            <button
                                type="button"
                                onClick={() => actions.selectEdge(edge.id)}
                                className="flex min-w-0 flex-1 cursor-pointer flex-col gap-1 rounded-md border border-border bg-surface px-2.5 py-2 text-left transition-colors duration-150 hover:border-muted hover:bg-hover"
                            >
                                <span className="flex items-center gap-1.5 text-sm font-medium">
                                    <span className="font-mono text-xs text-muted">{isDefault ? '—' : index + 1}</span>
                                    <span className="truncate">
                                        {edge.type === 'choice'
                                            ? edge.data?.label || 'Choix sans libellé'
                                            : isDefault ? 'Sinon' : describeConditions(edge.data?.conditions ?? [], actions.variables) || 'Toujours'}
                                    </span>
                                </span>
                                <span className="flex flex-wrap items-center gap-1 text-xs text-muted">
                                    <Icon name="arrow-right" size={12} /> <span className="truncate">{nodeTitle(target(edge.target))}</span>
                                    {edge.type === 'choice' && edge.data && (
                                        <>
                                            {edge.data.conditions.length > 0 && <Badge tone="warning"><Icon name={edge.data.whenUnmet === 'hidden' ? 'eye' : 'lock'} size={11} /> {edge.data.whenUnmet === 'hidden' ? 'masqué' : 'verrouillé'}</Badge>}
                                            {edge.data.effects.length > 0 && <Badge tone="accent"><Icon name="zap" size={11} /> effet</Badge>}
                                            {edge.data.once && <Badge>unique</Badge>}
                                        </>
                                    )}
                                </span>
                            </button>
                            {movable && (
                                <span className="flex flex-col">
                                    <Button variant="ghost" size="sm" icon="chevron-up" aria-label="Monter" disabled={index === 0} onClick={() => actions.moveOut(edge.id, -1)} />
                                    <Button variant="ghost" size="sm" icon="chevron-down" aria-label="Descendre" disabled={index >= lastMovable} onClick={() => actions.moveOut(edge.id, 1)} />
                                </span>
                            )}
                        </li>
                    )
                })}
            </ol>
            {adding && (
                <div className="flex flex-col gap-2 rounded-md border border-border bg-surface-2 p-2.5">
                    <Field label={isRouter ? 'Route vers' : 'Le choix mène à'}>
                        <TargetSelect
                            actions={actions}
                            value=""
                            exclude={node.id}
                            withNewPage
                            onChange={(value) => { actions.addOut(node.id, value); setAdding(false) }}
                        />
                    </Field>
                    <Button variant="ghost" size="sm" className="self-end" onClick={() => setAdding(false)}>Annuler</Button>
                </div>
            )}
        </Section>
    )
}

function isDefaultRoute(edge: ChoiceFlowEdge | RouteFlowEdge): boolean {
    return edge.type === 'route' && Boolean(edge.data?.default)
}

function TargetSelect(
    { actions, value, onChange, exclude, withNewPage = false }:
    { actions: StudioActions, value: string, onChange: (target: string) => void, exclude?: string, withNewPage?: boolean }
) {
    const candidates = actions.nodes.filter((node) => node.type !== 'start' && node.type !== 'note' && node.id !== exclude)
    return (
        <Select value={value} onChange={(e) => e.target.value && onChange(e.target.value)}>
            <option value="" disabled>Choisir une destination…</option>
            {withNewPage && <option value="new-page">＋ Nouvelle page (à placer sur le canevas)</option>}
            {(['page', 'router', 'end'] as const).map((type) => (
                <optgroup key={type} label={NODE_TYPE_LABELS[type]}>
                    {candidates.filter((node) => node.type === type).map((node) => (
                        <option key={node.id} value={node.id}>#{actions.numbers[node.id]} · {nodeTitle(node)}</option>
                    ))}
                </optgroup>
            ))}
        </Select>
    )
}

function BackToSource({ edge, actions }: { edge: FlowEdge, actions: StudioActions }) {
    const source = actions.nodes.find((node) => node.id === edge.source)
    return (
        <button type="button" onClick={() => actions.selectNode(edge.source)} className="mb-2 inline-flex cursor-pointer items-center gap-1 text-small text-primary-text hover:underline">
            <Icon name="arrow-left" size={14} /> {source && <Icon name={TYPE_ICON[source.type]} size={13} />} {nodeTitle(source)}
        </button>
    )
}

// ----------------------------------------------------------------- Choix / route

function ChoicePanel({ edge, actions }: { edge: ChoiceFlowEdge, actions: StudioActions }) {
    const data = edge.data
    if (!data) return null
    const update = (patch: Partial<typeof data>) => actions.updateEdgeData(edge.id, (current: typeof data) => ({ ...current, ...patch }))

    return (
        <PanelFrame
            icon="git-branch"
            eyebrow="Choix"
            title={data.label || 'Choix sans libellé'}
            back={<BackToSource edge={edge} actions={actions} />}
            footer={<Button variant="danger-ghost" size="sm" icon="trash-2" onClick={() => actions.remove({ kind: 'edge', id: edge.id })}>Supprimer le choix</Button>}
        >
            <Field label="Texte du choix">
                <Input autoFocus={actions.focusEdgeId === edge.id} onFocus={actions.clearFocusEdge} value={data.label} onChange={(e) => update({ label: e.target.value })} />
            </Field>
            <Field label="Mène à">
                <TargetSelect actions={actions} value={edge.target} onChange={(target) => actions.setEdgeTarget(edge.id, target)} />
            </Field>
            <Section title="Conditions d'affichage">
                <ConditionsEditor conditions={data.conditions} variables={actions.variables} onChange={(conditions) => update({ conditions })} />
                {data.conditions.length > 0 && (
                    <Field label="Si la condition n'est pas remplie">
                        <Segmented<'locked' | 'hidden'>
                            label="Si la condition n'est pas remplie"
                            value={data.whenUnmet}
                            onChange={(whenUnmet) => update({ whenUnmet })}
                            options={[
                                { value: 'locked', label: <><Icon name="lock" size={13} /> Verrouillé</> },
                                { value: 'hidden', label: <><Icon name="eye" size={13} /> Masqué</> },
                            ]}
                        />
                    </Field>
                )}
            </Section>
            <Section title="Quand le lecteur choisit">
                <EffectsEditor effects={data.effects} variables={actions.variables} onChange={(effects) => update({ effects })} />
                {data.effects.length > 0 && (
                    <p className="text-xs text-muted">Résumé : {data.effects.map((effect) => describeEffect(effect, actions.variables)).join(' · ')}</p>
                )}
            </Section>
            <Switch className="justify-between" checked={data.once} onChange={(e) => update({ once: e.target.checked })}>
                <span>
                    <span className="block font-medium">Choix unique</span>
                    <span className="block text-xs text-muted">Disparaît une fois pris (utile dans les boucles).</span>
                </span>
            </Switch>
        </PanelFrame>
    )
}

function RoutePanel({ edge, actions }: { edge: RouteFlowEdge, actions: StudioActions }) {
    const data = edge.data
    if (!data) return null
    return (
        <PanelFrame
            icon="route"
            eyebrow={data.default ? 'Route · sinon' : `Route · ${data.order}`}
            title={data.default ? 'Sinon' : describeConditions(data.conditions, actions.variables) || 'Toujours'}
            back={<BackToSource edge={edge} actions={actions} />}
            footer={<Button variant="danger-ghost" size="sm" icon="trash-2" onClick={() => actions.remove({ kind: 'edge', id: edge.id })}>Supprimer la route</Button>}
        >
            <Field label="Mène à">
                <TargetSelect actions={actions} value={edge.target} onChange={(target) => actions.setEdgeTarget(edge.id, target)} />
            </Field>
            <Switch
                className="justify-between"
                checked={data.default}
                onChange={(e) => {
                    // Un seul « sinon » par aiguillage : l'activer ici le retire des autres routes
                    if (e.target.checked) {
                        for (const other of actions.edges) {
                            if (other.id !== edge.id && other.type === 'route' && other.source === edge.source && other.data?.default) {
                                actions.updateEdgeData(other.id, (current: typeof data) => ({ ...current, default: false }))
                            }
                        }
                    }
                    actions.updateEdgeData(edge.id, (current: typeof data) => ({ ...current, default: e.target.checked, conditions: e.target.checked ? [] : current.conditions }))
                }}
            >
                <span>
                    <span className="block font-medium">Route « sinon »</span>
                    <span className="block text-xs text-muted">Prise si aucune autre route ne correspond.</span>
                </span>
            </Switch>
            {!data.default && (
                <Section title="Prise si">
                    <ConditionsEditor
                        conditions={data.conditions}
                        variables={actions.variables}
                        onChange={(conditions) => actions.updateEdgeData(edge.id, (current: typeof data) => ({ ...current, conditions }))}
                    />
                </Section>
            )}
        </PanelFrame>
    )
}

// ----------------------------------------------------------------- Variables & réglages

const TYPE_LABELS: Record<VariableType, string> = { number: 'Nombre', boolean: 'Oui / non', text: 'Texte' }

function VariablesPanel({ actions }: { actions: StudioActions }) {
    const { variables } = actions
    const update = (id: string, patch: Partial<Variable>) => actions.setVariables(variables.map((variable) => {
        if (variable.id !== id) return variable
        const next = { ...variable, ...patch }
        if (patch.type && patch.type !== variable.type) next.initial = defaultValue(next)
        return next
    }))
    const duplicates = new Set(variables.map((variable) => variable.name).filter((name, index, names) => names.indexOf(name) !== index))
    const used = (id: string) => actions.edges.some((edge) =>
        (edge.type === 'choice' || edge.type === 'route') && edge.data
        && (edge.data.conditions.some((group) => group.some((comparison) => comparison.var === id))
            || (edge.type === 'choice' && edge.data.effects.some((effect) => effect.var === id))))

    return (
        <PanelFrame
            icon="variable"
            eyebrow="Histoire"
            title={`Variables (${variables.length})`}
            footer={(
                <Button
                    variant="secondary"
                    size="sm"
                    icon="plus"
                    onClick={() => actions.setVariables([...variables, { id: newId('v'), name: `variable${variables.length + 1}`, type: 'number', initial: 0, visible: false }])}
                >
                    Ajouter une variable
                </Button>
            )}
        >
            <p className="text-xs text-muted">Référencées par identifiant : renommer une variable ne casse aucune condition. Dans le texte : <code className="font-mono">{'{{nom}}'}</code>.</p>
            {variables.map((variable) => (
                <div key={variable.id} className="flex flex-col gap-2 rounded-md border border-border p-2.5">
                    <div className="grid grid-cols-[minmax(0,1fr)_110px_auto] items-start gap-1.5">
                        <Field error={duplicates.has(variable.name) ? 'Nom déjà utilisé' : !/^[\p{L}\p{N}_]+$/u.test(variable.name) ? 'Lettres, chiffres et _' : undefined}>
                            <Input controlSize="sm" aria-label="Nom" className="font-mono" value={variable.name} onChange={(e) => update(variable.id, { name: e.target.value })} />
                        </Field>
                        <Select controlSize="sm" aria-label="Type" value={variable.type} onChange={(e) => update(variable.id, { type: e.target.value as VariableType })}>
                            {(Object.keys(TYPE_LABELS) as VariableType[]).map((type) => <option key={type} value={type}>{TYPE_LABELS[type]}</option>)}
                        </Select>
                        <Button
                            variant="ghost"
                            size="sm"
                            icon="trash-2"
                            aria-label="Supprimer la variable"
                            title={used(variable.id) ? 'Utilisée par un choix ou une route' : undefined}
                            disabled={used(variable.id)}
                            onClick={() => actions.setVariables(variables.filter((candidate) => candidate.id !== variable.id))}
                        />
                    </div>
                    <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-2 text-xs text-muted">
                        Valeur initiale
                        <ValueInput variable={variable} value={variable.initial} label="Valeur initiale" onChange={(initial) => update(variable.id, { initial })} />
                    </div>
                    <Switch className="justify-between text-xs" checked={variable.visible} onChange={(e) => update(variable.id, { visible: e.target.checked })}>
                        Visible par le lecteur
                    </Switch>
                </div>
            ))}
        </PanelFrame>
    )
}

function SettingsPanel({ actions }: { actions: StudioActions }) {
    return (
        <PanelFrame icon="settings" eyebrow="Histoire" title="Réglages de l'histoire">
            <Field label="Titre">
                <Input value={actions.meta.title} onChange={(e) => actions.setMeta({ ...actions.meta, title: e.target.value })} />
            </Field>
            <Field label="Résumé" hint="Affiché sur l'écran de titre du lecteur et dans le catalogue.">
                <Textarea value={actions.meta.blurb} onChange={(e) => actions.setMeta({ ...actions.meta, blurb: e.target.value })} />
            </Field>
            <p className="text-xs text-muted">Couverture, catégorie, sons, apparence et compagnon : plus tard.</p>
        </PanelFrame>
    )
}
