'use client'

import { Icon, type IconName } from "@/components/ui/Icon"
import { Tooltip } from "@/components/ui/Overlay"
import { cn } from "@/lib/cn"
import { ElementPanel, type Selection } from "./ElementPanel"
import { MediaPanel } from "./MediaPanel"
import { VariablesPanel } from "./VariablesPanel"

/**
 * Panneau latéral du studio (docs/DESIGN.md §5, « Étape panneau latéral ») : rail d'icônes (48 px, `navigation`
 * « Panneaux » : Élément, Variables, Médias) + panneau (400 px, `complementary` « Panneau ») à droite du canevas. Le rail reste visible quand
 * le panneau est réduit ; « Réduire / Ouvrir le panneau » est son premier bouton (retour du PO 2026-12-04).
 */

export type PanelTab = 'element' | 'variables' | 'media'

const TABS: { tab: PanelTab, icon: IconName, label: string }[] = [
    { tab: 'element', icon: 'mouse-pointer-2', label: 'Élément' },
    { tab: 'variables', icon: 'variable', label: 'Variables' },
    { tab: 'media', icon: 'image', label: 'Médias' },
]

export function SidePanel(
    { selection, tab, onTab, collapsed, onCollapse }:
    { selection: Selection, tab: PanelTab, onTab: (tab: PanelTab) => void, collapsed: boolean, onCollapse: (collapsed: boolean) => void }
) {
    const railButton = (label: string, icon: IconName, pressed: boolean | undefined, onClick: () => void) => (
        <Tooltip key={label} content={label} side="left">
            <button
                type="button"
                aria-label={label}
                aria-pressed={pressed}
                onClick={onClick}
                className={cn(
                    'relative grid size-9 cursor-pointer place-items-center rounded-md text-muted transition-colors duration-150 hover:bg-hover hover:text-foreground',
                    'aria-pressed:bg-primary-soft aria-pressed:text-primary-text',
                    "aria-pressed:before:absolute aria-pressed:before:top-1.5 aria-pressed:before:-left-1.5 aria-pressed:before:h-6 aria-pressed:before:w-0.75 aria-pressed:before:rounded-full aria-pressed:before:bg-primary-text aria-pressed:before:content-['']",
                )}
            >
                <Icon name={icon} size={18} />
            </button>
        </Tooltip>
    )

    return (
        <div className="flex h-full shrink-0 border-l border-border bg-surface">
            <nav aria-label="Panneaux" className="flex w-12 flex-col items-center gap-1.5 border-r border-border py-2.5">
                {railButton(collapsed ? 'Ouvrir le panneau' : 'Réduire le panneau', 'panel-right-close', undefined, () => onCollapse(!collapsed))}
                <span className="h-px w-6 bg-border" />
                {TABS.map((item) => railButton(item.label, item.icon, !collapsed && tab === item.tab, () => {
                    onTab(item.tab)
                    onCollapse(false)
                }))}
            </nav>
            {!collapsed && (
                <aside aria-label="Panneau" className="flex w-100 flex-col overflow-hidden">
                    {tab === 'element' ? <ElementPanel selection={selection} /> : tab === 'variables' ? <VariablesPanel /> : <MediaPanel />}
                </aside>
            )}
        </div>
    )
}
