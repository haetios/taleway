import Link from "next/link"
import type { ButtonHTMLAttributes, ReactNode } from "react"
import { cn } from "@/lib/cn"
import { Kbd } from "./Feedback"
import { Icon, type IconName } from "./Icon"

const TOOLTIP_SIDES = {
    top: 'bottom-full left-1/2 mb-2 -translate-x-1/2',
    bottom: 'top-full left-1/2 mt-2 -translate-x-1/2',
    left: 'right-full top-1/2 mr-2 -translate-y-1/2',
    right: 'left-full top-1/2 ml-2 -translate-y-1/2',
} as const

/**
 * Info-bulle au survol et au focus clavier (CSS seul). Fond `foreground`, texte `background`.
 * Ex : <Tooltip content="Ajouter une page" shortcut="P" side="right"><Button … /></Tooltip>
 */
export function Tooltip(
    { content, shortcut, side = 'top', className, children }:
    { content: ReactNode, shortcut?: string, side?: keyof typeof TOOLTIP_SIDES, className?: string, children: ReactNode }
) {
    return (
        <span className={cn('group/tooltip relative inline-flex', className)}>
            {children}
            <span
                role="tooltip"
                className={cn(
                    'pointer-events-none absolute z-50 hidden items-center gap-1.5 whitespace-nowrap rounded-sm bg-foreground px-2.25 py-1.25 text-xs font-medium text-background shadow-md',
                    'group-hover/tooltip:inline-flex group-focus-within/tooltip:inline-flex',
                    TOOLTIP_SIDES[side],
                )}
            >
                {content}
                {shortcut && <Kbd className="border-muted bg-transparent text-background/70">{shortcut}</Kbd>}
            </span>
        </span>
    )
}

/** Conteneur de menu (min. 220 px, `shadow-lg`). Le positionnement est à la charge du parent. */
export function Menu({ children, className, label }: { children: ReactNode, className?: string, label?: string }) {
    return (
        <div role="menu" aria-label={label} className={cn('min-w-55 rounded-md border border-border bg-surface p-1.5 shadow-lg', className)}>
            {children}
        </div>
    )
}

/**
 * Élément de menu : icône, libellé, méta à droite (raccourci, #id), coche si `selected`.
 * Avec `href` : lien (navigation) au lieu d'un bouton.
 */
export function MenuItem(
    { icon, meta, selected = false, danger = false, href, className, children, ...props }:
    ButtonHTMLAttributes<HTMLButtonElement> & { icon?: IconName, meta?: ReactNode, selected?: boolean, danger?: boolean, href?: string }
) {
    const classes = cn(
        'flex w-full cursor-pointer items-center gap-2.5 rounded-sm px-2.5 py-1.75 text-left text-sm transition-colors duration-150 focus-visible:outline-none',
        danger ? 'text-danger hover:bg-danger/10 focus-visible:bg-danger/10' : 'hover:bg-hover focus-visible:bg-hover',
        selected && 'font-semibold text-primary-text',
        className,
    )
    const content = (
        <>
            {(selected || icon) && <Icon name={selected ? 'check' : icon!} />}
            <span className="flex-1">{children}</span>
            {meta && <span className="ml-auto font-mono text-xs text-muted">{meta}</span>}
        </>
    )

    if (href) {
        return <Link href={href} role="menuitem" aria-current={selected || undefined} className={classes}>{content}</Link>
    }

    return (
        <button type="button" role="menuitem" aria-current={selected || undefined} {...props} className={classes}>
            {content}
        </button>
    )
}

export function MenuSeparator() {
    return <div role="separator" className="my-1.5 h-px bg-border" />
}
