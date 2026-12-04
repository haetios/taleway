'use client'

import type { ReactNode } from "react"
import { Button } from "@/components/ui/Button"
import { Progress } from "@/components/ui/Feedback"
import { Icon, type IconName } from "@/components/ui/Icon"
import type { ReadingState } from "../_lib/engine"
import type { StoryGraph } from "../_lib/format"

/**
 * Bouton du compagnon dans la barre du lecteur : libellé et icône choisis par l'auteur (décision PO
 * 2026-12-03). Maquette : valeurs de l'histoire de démonstration.
 */
export const COMPANION_BUTTON: { label: string, icon: IconName } = { label: 'Carnet de bord', icon: 'map-pin' }

/**
 * LAB — MAQUETTE du compagnon (décision PO 2026-12-03 : panneau qui s'ouvre et affiche ce que l'auteur
 * y a mis — variables, images comme une carte, sac… — agencé par l'auteur ; fonctionnalité construite
 * en dernier). Il sera entièrement (ou presque) personnalisable par l'auteur, bouton d'ouverture compris.
 * Seuls l'emplacement et le principe des « widgets » sont à valider ici.
 */
export function CompanionPanel(
    { graph, state, onClose }: { graph: StoryGraph, state: ReadingState | null, onClose: () => void }
) {
    const value = (name: string) => {
        const variable = graph.variables.find((candidate) => candidate.name === name)
        return variable && state ? state.variables[variable.id] : undefined
    }
    const inventory = graph.variables.filter((variable) => variable.type === 'boolean' && state?.variables[variable.id] === true)
    const gauges = graph.variables.filter((variable) => variable.type === 'number' && variable.visible)

    return (
        <aside
            aria-label="Compagnon"
            className="sticky top-14 flex h-[calc(100dvh-3.5rem)] w-80 shrink-0 flex-col gap-4 overflow-y-auto border-l border-border bg-surface px-4 py-4"
        >
            <div className="flex items-start justify-between gap-2">
                <div>
                    <div className="flex items-center gap-1.5 text-[11.5px] font-semibold tracking-[.09em] text-muted uppercase">
                        <Icon name={COMPANION_BUTTON.icon} size={13} /> {COMPANION_BUTTON.label}
                    </div>
                    <p className="mt-1 text-xs text-muted">Maquette du compagnon : l&apos;auteur choisira son nom, son bouton, ses widgets et leur agencement.</p>
                </div>
                <Button variant="ghost" size="sm" icon="x" aria-label="Fermer le compagnon" onClick={onClose} />
            </div>

            <Widget icon="library" title="Ton sac">
                {inventory.length === 0
                    ? <p className="text-small text-muted">Ton sac est vide.</p>
                    : (
                        <ul className="grid grid-cols-3 gap-2">
                            {inventory.map((variable) => (
                                <li key={variable.id} className="flex flex-col items-center gap-1 rounded-md border border-border bg-surface-2 p-2 text-center text-xs">
                                    <Icon name="sparkles" size={18} className="text-accent" />
                                    <span className="capitalize">{variable.name}</span>
                                </li>
                            ))}
                        </ul>
                    )}
                {Number(value('huile') ?? 0) > 0 && <p className="mt-2 text-xs text-muted">Bidon d&apos;huile × {String(value('huile'))}</p>}
            </Widget>

            <Widget icon="flame" title="Jauges">
                {gauges.map((variable) => {
                    const current = Number(state?.variables[variable.id] ?? variable.initial)
                    return (
                        <div key={variable.id} className="flex flex-col gap-1">
                            <div className="flex justify-between text-xs"><span className="capitalize">{variable.name}</span><span className="font-mono">{current} / 5</span></div>
                            <Progress value={(current / 5) * 100} label={variable.name} />
                        </div>
                    )
                })}
            </Widget>

            <Widget icon="map-pin" title="Carte de Kerros">
                <IslandMap nodeId={state?.nodeId} />
            </Widget>

            <Widget icon="sticky-note" title="Carnet">
                <p className="font-serif text-small leading-relaxed">Le ferry repart à l&apos;aube. Le phare doit être rallumé avant.</p>
            </Widget>
        </aside>
    )
}

function Widget({ icon, title, children }: { icon: IconName, title: string, children: ReactNode }) {
    return (
        <section className="flex flex-col gap-2.5 rounded-lg border border-border p-3">
            <h3 className="flex items-center gap-1.5 text-small font-semibold">
                <Icon name="grip-vertical" size={14} className="text-muted" aria-hidden="true" />
                <Icon name={icon} size={14} /> {title}
            </h3>
            {children}
        </section>
    )
}

/** Image de l'auteur (ici un SVG de démonstration) avec un repère selon la page courante. */
const PLACES: Record<string, { x: number, y: number }> = {
    'p-prologue': { x: 40, y: 120 },
    'p-tempete': { x: 80, y: 100 },
    'p-porte': { x: 170, y: 45 },
    'p-remise': { x: 150, y: 35 },
    'p-escalier': { x: 185, y: 40 },
    'p-gardien': { x: 190, y: 30 },
    'p-sentier': { x: 150, y: 110 },
    'p-cave': { x: 175, y: 125 },
}

function IslandMap({ nodeId }: { nodeId?: string }) {
    const place = nodeId ? PLACES[nodeId] : undefined
    return (
        <svg viewBox="0 0 240 160" role="img" aria-label="Carte de l'île" className="w-full rounded-md bg-[color-mix(in_oklab,var(--info)_14%,var(--surface))]">
            <path d="M30 120 C 20 80, 70 40, 120 30 S 220 20, 215 70 S 190 140, 130 140 S 40 150, 30 120 Z" fill="var(--surface-2)" stroke="var(--border-strong)" strokeWidth="1.5" />
            <circle cx="190" cy="30" r="5" fill="var(--warning)" />
            <text x="160" y="18" fontSize="9" fill="var(--muted)">phare</text>
            <text x="22" y="140" fontSize="9" fill="var(--muted)">quai</text>
            {place && (
                <g>
                    <circle cx={place.x} cy={place.y} r="9" fill="var(--primary)" opacity="0.2" />
                    <circle cx={place.x} cy={place.y} r="4" fill="var(--primary)" />
                </g>
            )}
        </svg>
    )
}
