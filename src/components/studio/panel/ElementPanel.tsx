'use client'

import { useState } from "react"
import { Button } from "@/components/ui/Button"
import { Segmented, Switch } from "@/components/ui/Choice"
import { Badge } from "@/components/ui/Feedback"
import { Field } from "@/components/ui/Field"
import { Icon, type IconName } from "@/components/ui/Icon"
import { Input, Select, Textarea } from "@/components/ui/Input"
import { describeConditions, describeEffect } from "@/story/describe"
import { connect, moveOutgoing, removeElements, retarget, setDefaultRoute } from "@/story/edit"
import {
    END_KIND_LABELS, GRAPH_LIMITS, NODE_TYPE_LABELS,
    type ChoiceEdge, type EndKind, type EndNode, type NoteNode, type PageNode, type RouteEdge, type RouterNode, type StoryEdge, type StoryNode,
} from "@/story/format"
import { usePanel } from "./context"
import { BlocksEditor, ConditionsEditor, EffectsEditor } from "./editors"
import { updateEdgeData, updateNodeData } from "./graph-updates"
import { PanelFrame, Section } from "./PanelFrame"

/**
 * Panneau « Élément » (docs/DESIGN.md §5, « Étape panneau latéral ») : édition de l'élément sélectionné sur le
 * canevas — Début, page, fin, aiguillage, note, choix, sortie d'aiguillage. Un seul endroit d'édition par donnée :
 * la page liste ses choix (ordre, accès), le panneau du choix règle ses conditions et effets.
 */

export type Selection = { kind: 'node', id: string } | { kind: 'edge', id: string } | null

const NODE_ICON: Record<StoryNode['type'], IconName> = {
    start: 'play', page: 'file-text', end: 'flag', router: 'git-branch', note: 'sticky-note',
}

const DELETE_LABEL: Record<Exclude<StoryNode['type'], 'start'>, string> = {
    page: 'Supprimer la page', end: 'Supprimer la fin', router: "Supprimer l'aiguillage", note: 'Supprimer la note',
}

/** Titre lisible d'un nœud (listes, sélecteurs de cible, retours). */
function titleOf(node: StoryNode | undefined): string {
    if (!node) return '?'
    if (node.type === 'start') return 'Début'
    if (node.type === 'note') return 'Note'
    return node.data.title || 'Sans titre'
}

export function ElementPanel({ selection }: { selection: Selection }) {
    const { graph } = usePanel()
    if (selection?.kind === 'node') {
        const node = graph.nodes.find((candidate) => candidate.id === selection.id)
        if (node) return <NodePanel key={node.id} node={node} />
    }
    if (selection?.kind === 'edge') {
        const edge = graph.edges.find((candidate) => candidate.id === selection.id)
        if (edge?.type === 'choice') return <ChoicePanel key={edge.id} edge={edge} />
        if (edge?.type === 'route') return <RoutePanel key={edge.id} edge={edge} />
        const start = graph.nodes.find((candidate) => candidate.type === 'start')
        if (edge?.type === 'next' && start) return <NodePanel key={start.id} node={start} />
    }
    return (
        <PanelFrame icon="mouse-pointer-2" eyebrow="Aucune sélection" title="Sélectionne un élément">
            <ul className="flex flex-col gap-2 text-sm text-muted">
                <li>Clique sur une <strong className="text-foreground">page</strong> pour écrire son contenu et voir ses choix.</li>
                <li>Clique sur la <strong className="text-foreground">pastille d&apos;un choix</strong> pour régler ses conditions et ses effets.</li>
                <li>Tire un lien depuis la poignée droite d&apos;un nœud : vers un autre nœud, ou dans le vide pour créer une page.</li>
                <li>Nouveau nœud : <kbd className="font-mono">P</kbd> page, <kbd className="font-mono">F</kbd> fin, <kbd className="font-mono">A</kbd> aiguillage, <kbd className="font-mono">N</kbd> note, puis clique où le placer.</li>
                <li><kbd className="font-mono">Suppr</kbd> supprime, <kbd className="font-mono">Ctrl Z</kbd> annule.</li>
            </ul>
        </PanelFrame>
    )
}

// ----------------------------------------------------------------- Nœuds

function NodePanel({ node }: { node: StoryNode }) {
    const { graph, numbers, change, testFrom } = usePanel()
    const eyebrow = <>{NODE_TYPE_LABELS[node.type]}{node.type !== 'start' && ` · #${numbers[node.id]}`}</>
    const remove = node.type === 'start'
        ? <span className="text-xs text-muted">Le Début ne peut pas être supprimé.</span>
        : <Button variant="danger-ghost" size="sm" icon="trash-2" onClick={() => change(removeElements(graph, { nodeIds: [node.id] }), { select: [] })}>{DELETE_LABEL[node.type]}</Button>
    // « Tester d'ici » (ADR 0042) : sur une page ou le Début, comme le lab
    const footer = node.type === 'page' || node.type === 'start'
        ? <>{remove}<Button variant="secondary" size="sm" icon="play" onClick={() => testFrom(node.id)}>Tester d&apos;ici</Button></>
        : remove

    switch (node.type) {
        case 'start': {
            const next = graph.edges.find((edge) => edge.type === 'next' && edge.source === node.id)
            return (
                <PanelFrame icon="play" eyebrow={eyebrow} title="Début de l'histoire" footer={footer}>
                    <Field label="Première page" hint="C'est là que commence la lecture.">
                        <TargetSelect
                            value={next?.target ?? ''}
                            onChange={(target) => change(next ? retarget(graph, next.id, target) : connect(graph, node.id, target))}
                        />
                    </Field>
                </PanelFrame>
            )
        }
        case 'page':
            return (
                <PanelFrame icon="file-text" eyebrow={eyebrow} title={titleOf(node)} footer={footer}>
                    <TitleField node={node} />
                    <Switch
                        className="justify-between"
                        aria-label="Afficher le titre au lecteur"
                        checked={node.data.showTitle}
                        onChange={(e) => change(updateNodeData<PageNode>(graph, node.id, { showTitle: e.target.checked }))}
                    >
                        <span className="font-medium">Afficher le titre au lecteur</span>
                    </Switch>
                    <Section title="Contenu">
                        <BlocksEditor blocks={node.data.blocks} variables={graph.variables} onChange={(blocks) => change(updateNodeData<PageNode>(graph, node.id, { blocks }), { key: `${node.id}:blocks` })} />
                    </Section>
                    <OutList node={node} />
                </PanelFrame>
            )
        case 'end':
            return (
                <PanelFrame icon="flag" eyebrow={eyebrow} title={titleOf(node)} footer={footer}>
                    <TitleField node={node} />
                    <Field label="Type de fin" hint="« Secrète » : cachée au lecteur tant qu'il ne l'a pas découverte.">
                        <Segmented<EndKind>
                            label="Type de fin"
                            value={node.data.kind}
                            onChange={(kind) => change(updateNodeData<EndNode>(graph, node.id, { kind }))}
                            options={(Object.keys(END_KIND_LABELS) as EndKind[]).map((kind) => ({ value: kind, label: END_KIND_LABELS[kind] }))}
                        />
                    </Field>
                    <Section title="Contenu">
                        <BlocksEditor blocks={node.data.blocks} variables={graph.variables} onChange={(blocks) => change(updateNodeData<EndNode>(graph, node.id, { blocks }), { key: `${node.id}:blocks` })} />
                    </Section>
                </PanelFrame>
            )
        case 'router':
            return (
                <PanelFrame icon="git-branch" eyebrow={eyebrow} title={titleOf(node)} footer={footer}>
                    <TitleField node={node} hint="Pour toi seulement : le lecteur ne voit jamais un aiguillage." />
                    <OutList node={node} />
                </PanelFrame>
            )
        case 'note':
            return (
                <PanelFrame icon="sticky-note" eyebrow="Note" title="Note" footer={footer}>
                    <Field label="Texte" hint="Visible seulement dans le studio.">
                        <Textarea
                            value={node.data.text}
                            maxLength={GRAPH_LIMITS.noteLength}
                            onChange={(e) => change(updateNodeData<NoteNode>(graph, node.id, { text: e.target.value }), { key: `${node.id}:text` })}
                        />
                    </Field>
                </PanelFrame>
            )
    }
}

function TitleField({ node, hint }: { node: PageNode | EndNode | RouterNode, hint?: string }) {
    const { graph, change } = usePanel()
    return (
        <Field label="Titre" hint={hint}>
            <Input
                value={node.data.title}
                maxLength={GRAPH_LIMITS.titleLength}
                onChange={(e) => change(updateNodeData<typeof node>(graph, node.id, { title: e.target.value }), { key: `${node.id}:title` })}
            />
        </Field>
    )
}

/** Sorties d'une page (choix) ou d'un aiguillage : sommaire ordonné (« sinon » en dernier), accès, ajout. */
function OutList({ node }: { node: PageNode | RouterNode }) {
    const { graph, change, selectEdge, placePageFrom } = usePanel()
    const [adding, setAdding] = useState(false)
    const isRouter = node.type === 'router'
    const isDefault = (edge: ChoiceEdge | RouteEdge) => edge.type === 'route' && edge.data.default
    const outs = graph.edges
        .filter((edge): edge is ChoiceEdge | RouteEdge => edge.source === node.id && edge.type !== 'next')
        .sort((a, b) => Number(isDefault(a)) - Number(isDefault(b)) || a.data.order - b.data.order)
    const movable = outs.filter((edge) => !isDefault(edge))
    const target = (id: string) => graph.nodes.find((candidate) => candidate.id === id)

    function add(targetId: string) {
        setAdding(false)
        if (targetId === NEW_PAGE) return placePageFrom(node.id)
        const next = connect(graph, node.id, targetId)
        const created = next?.edges.find((edge) => !graph.edges.some((existing) => existing.id === edge.id))
        change(next, { select: created ? [created.id] : undefined })
    }

    return (
        <Section
            title={isRouter ? `Sorties (${outs.length})` : `Choix (${outs.length})`}
            action={!adding && <Button variant="ghost" size="sm" icon="plus" onClick={() => setAdding(true)}>{isRouter ? 'Ajouter une sortie' : 'Ajouter un choix'}</Button>}
        >
            {isRouter && <p className="text-xs text-muted">Évaluées dans l&apos;ordre : la première vraie l&apos;emporte, « sinon » en dernier.</p>}
            {outs.length === 0 && !adding && (
                <p className="rounded-md border border-dashed border-warning/60 px-3 py-2.5 text-xs text-muted">
                    <Icon name="triangle-alert" size={13} className="mr-1 inline text-warning" />
                    {isRouter ? 'Aucune sortie : le lecteur serait bloqué.' : 'Aucun choix : page sans issue.'}
                </p>
            )}
            {outs.length > 0 && (
                <ol className="flex flex-col gap-1.5">
                    {outs.map((edge, index) => (
                        <li key={edge.id} className="flex items-stretch gap-1">
                            <button
                                type="button"
                                onClick={() => selectEdge(edge.id)}
                                className="flex min-w-0 flex-1 cursor-pointer flex-col gap-1 rounded-md border border-border bg-surface px-2.5 py-2 text-left transition-colors duration-150 hover:border-muted hover:bg-hover"
                            >
                                <span className="flex items-center gap-1.5 text-sm font-medium">
                                    <span className="font-mono text-xs text-muted">{isDefault(edge) ? '—' : index + 1}</span>
                                    <span className="truncate">{outLabel(edge, graph.variables)}</span>
                                </span>
                                <span className="flex flex-wrap items-center gap-1 text-xs text-muted">
                                    <Icon name="arrow-right" size={12} /> <span className="truncate">{titleOf(target(edge.target))}</span>
                                    {edge.type === 'choice' && edge.data.conditions.length > 0 && (
                                        <Badge tone="warning"><Icon name={edge.data.whenUnmet === 'hidden' ? 'eye' : 'lock'} size={11} /> {edge.data.whenUnmet === 'hidden' ? 'masqué' : 'verrouillé'}</Badge>
                                    )}
                                    {edge.type === 'choice' && edge.data.effects.length > 0 && <Badge tone="accent"><Icon name="zap" size={11} /> effet</Badge>}
                                    {edge.type === 'choice' && edge.data.once && <Badge>unique</Badge>}
                                </span>
                            </button>
                            {!isDefault(edge) && (
                                <span className="flex flex-col">
                                    <Button variant="ghost" size="sm" icon="chevron-up" aria-label="Monter" disabled={index === 0} onClick={() => change(moveOutgoing(graph, edge.id, -1))} />
                                    <Button variant="ghost" size="sm" icon="chevron-down" aria-label="Descendre" disabled={index >= movable.length - 1} onClick={() => change(moveOutgoing(graph, edge.id, 1))} />
                                </span>
                            )}
                        </li>
                    ))}
                </ol>
            )}
            {adding && (
                <div className="flex flex-col gap-2 rounded-md border border-border bg-surface-2 p-2.5">
                    <Field label={isRouter ? 'La sortie mène à' : 'Le choix mène à'}>
                        <TargetSelect value="" withNewPage onChange={add} />
                    </Field>
                    <Button variant="ghost" size="sm" className="self-end" onClick={() => setAdding(false)}>Annuler</Button>
                </div>
            )}
        </Section>
    )
}

function outLabel(edge: ChoiceEdge | RouteEdge, variables: Parameters<typeof describeConditions>[1]): string {
    if (edge.type === 'choice') return edge.data.label || 'Choix sans libellé'
    return edge.data.default ? 'Sinon' : describeConditions(edge.data.conditions, variables) || 'Toujours'
}

const NEW_PAGE = 'new-page'

/** Destination d'un lien : pages, aiguillages, fins (jamais le Début ni une note) ; option « Nouvelle page ». */
function TargetSelect({ value, onChange, withNewPage = false }: { value: string, onChange: (target: string) => void, withNewPage?: boolean }) {
    const { graph, numbers } = usePanel()
    return (
        <Select value={value} onChange={(e) => e.target.value && onChange(e.target.value)}>
            <option value="" disabled>Choisir une destination…</option>
            {withNewPage && <option value={NEW_PAGE}>＋ Nouvelle page (à placer sur le canevas)</option>}
            {(['page', 'router', 'end'] as const).map((type) => (
                <optgroup key={type} label={NODE_TYPE_LABELS[type]}>
                    {graph.nodes.filter((node) => node.type === type).map((node) => (
                        <option key={node.id} value={node.id}>#{numbers[node.id]} · {titleOf(node)}</option>
                    ))}
                </optgroup>
            ))}
        </Select>
    )
}

function BackToSource({ edge }: { edge: StoryEdge }) {
    const { graph, selectNode } = usePanel()
    const source = graph.nodes.find((node) => node.id === edge.source)
    return (
        <button type="button" onClick={() => selectNode(edge.source)} className="mb-2 inline-flex cursor-pointer items-center gap-1 text-small text-primary-text hover:underline">
            <Icon name="arrow-left" size={14} /> {source && <Icon name={NODE_ICON[source.type]} size={13} />} {titleOf(source)}
        </button>
    )
}

// ----------------------------------------------------------------- Liens

function ChoicePanel({ edge }: { edge: ChoiceEdge }) {
    const { graph, change, focusEdgeId, clearFocusEdge } = usePanel()
    const { data } = edge
    const update = (patch: Partial<ChoiceEdge['data']>, key?: string) => change(updateEdgeData<ChoiceEdge>(graph, edge.id, patch), { key })

    return (
        <PanelFrame
            icon="git-branch"
            eyebrow="Choix"
            title={data.label || 'Choix sans libellé'}
            back={<BackToSource edge={edge} />}
            footer={<Button variant="danger-ghost" size="sm" icon="trash-2" onClick={() => change(removeElements(graph, { edgeIds: [edge.id] }), { select: [] })}>Supprimer le choix</Button>}
        >
            <Field label="Texte du choix">
                <Input
                    autoFocus={focusEdgeId === edge.id}
                    onFocus={clearFocusEdge}
                    value={data.label}
                    maxLength={GRAPH_LIMITS.labelLength}
                    onChange={(e) => update({ label: e.target.value }, `${edge.id}:label`)}
                />
            </Field>
            <Field label="Mène à">
                <TargetSelect value={edge.target} onChange={(target) => change(retarget(graph, edge.id, target))} />
            </Field>
            <Section title="Conditions d'affichage">
                <ConditionsEditor conditions={data.conditions} variables={graph.variables} onChange={(conditions) => update({ conditions }, `${edge.id}:conditions`)} />
                {data.conditions.length > 0 && (
                    <Field label="Si la condition n'est pas remplie">
                        <Segmented<ChoiceEdge['data']['whenUnmet']>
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
                <EffectsEditor effects={data.effects} variables={graph.variables} onChange={(effects) => update({ effects }, `${edge.id}:effects`)} />
                {data.effects.length > 0 && (
                    <p className="text-xs text-muted">Résumé : {data.effects.map((effect) => describeEffect(effect, graph.variables)).join(' · ')}</p>
                )}
            </Section>
            <Switch className="justify-between" aria-label="Choix unique" checked={data.once} onChange={(e) => update({ once: e.target.checked })}>
                <span>
                    <span className="block font-medium">Choix unique</span>
                    <span className="block text-xs text-muted">Disparaît une fois pris.</span>
                </span>
            </Switch>
        </PanelFrame>
    )
}

function RoutePanel({ edge }: { edge: RouteEdge }) {
    const { graph, change } = usePanel()
    const { data } = edge
    return (
        <PanelFrame
            icon="route"
            eyebrow="Sortie d'aiguillage"
            title={outLabel(edge, graph.variables)}
            back={<BackToSource edge={edge} />}
            footer={<Button variant="danger-ghost" size="sm" icon="trash-2" onClick={() => change(removeElements(graph, { edgeIds: [edge.id] }), { select: [] })}>Supprimer la sortie</Button>}
        >
            <Field label="Mène à">
                <TargetSelect value={edge.target} onChange={(target) => change(retarget(graph, edge.id, target))} />
            </Field>
            <Switch className="justify-between" aria-label="Sortie « sinon »" checked={data.default} onChange={(e) => change(setDefaultRoute(graph, edge.id, e.target.checked))}>
                <span>
                    <span className="block font-medium">Sortie « sinon »</span>
                    <span className="block text-xs text-muted">Prise si aucune autre sortie ne correspond (une seule par aiguillage).</span>
                </span>
            </Switch>
            {!data.default && (
                <Section title="Prise si">
                    <ConditionsEditor
                        conditions={data.conditions}
                        variables={graph.variables}
                        onChange={(conditions) => change(updateEdgeData<RouteEdge>(graph, edge.id, { conditions }), { key: `${edge.id}:conditions` })}
                    />
                </Section>
            )}
        </PanelFrame>
    )
}

