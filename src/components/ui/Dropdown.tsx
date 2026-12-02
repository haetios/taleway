'use client'

import { useEffect, useId, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from "react"
import { cn } from "@/lib/cn"
import { Menu } from "./Overlay"

/**
 * Menu déroulant : déclencheur + <Menu> positionné dessous.
 * Ferme au clic extérieur, sur Échap/Tab, et au choix d'un élément ; flèches haut/bas entre les éléments.
 * Ex : <Dropdown label="Mon compte" trigger={<Avatar name="…" />}>
 *          <MenuItem href="/settings" icon="settings">Paramètres</MenuItem>
 *      </Dropdown>
 */
export function Dropdown(
    {
        trigger,
        label,
        align = 'end',
        className,
        triggerClassName,
        children,
    }:
    {
        /** Contenu du bouton déclencheur */
        trigger: ReactNode
        /** Nom accessible du déclencheur et du menu */
        label: string
        /** Alignement du menu sur le déclencheur */
        align?: 'start' | 'end'
        className?: string
        triggerClassName?: string
        /** <MenuItem>, <MenuSeparator> ou contenu libre */
        children: ReactNode
    }
) {
    const [open, setOpen] = useState(false)
    const rootRef = useRef<HTMLDivElement>(null)
    const triggerRef = useRef<HTMLButtonElement>(null)
    const menuId = useId()

    const items = () => [...(rootRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])]

    const close = (refocus = false) => {
        setOpen(false)
        if (refocus) triggerRef.current?.focus()
    }

    // Clic extérieur
    useEffect(() => {
        if (!open) return
        const onPointerDown = (event: PointerEvent) => {
            if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
        }
        document.addEventListener('pointerdown', onPointerDown)
        return () => document.removeEventListener('pointerdown', onPointerDown)
    }, [open])

    // Ouverture : focus sur le premier élément
    useEffect(() => {
        if (open) items()[0]?.focus()
    }, [open])

    const onKeyDown = (event: KeyboardEvent) => {
        if (!open) return
        if (event.key === 'Escape') {
            event.preventDefault()
            close(true)
        } else if (event.key === 'Tab') {
            close()
        } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault()
            const list = items()
            const index = list.indexOf(document.activeElement as HTMLElement)
            const next = event.key === 'ArrowDown' ? index + 1 : index - 1
            list[(next + list.length) % list.length]?.focus()
        }
    }

    // Choix d'un élément (bouton ou lien) : fermeture
    const onMenuClick = (event: MouseEvent) => {
        if ((event.target as HTMLElement).closest('[role="menuitem"]')) close()
    }

    return (
        <div ref={rootRef} className={cn('relative inline-flex', className)} onKeyDown={onKeyDown}>
            <button
                ref={triggerRef}
                type="button"
                aria-label={label}
                aria-haspopup="menu"
                aria-expanded={open}
                aria-controls={open ? menuId : undefined}
                onClick={() => setOpen((o) => !o)}
                onKeyDown={(event) => {
                    if (!open && event.key === 'ArrowDown') {
                        event.preventDefault()
                        setOpen(true)
                    }
                }}
                className={cn('inline-flex cursor-pointer items-center rounded-full', triggerClassName)}
            >
                {trigger}
            </button>
            {open && (
                <div id={menuId} onClick={onMenuClick} className={cn('absolute top-full z-50 mt-2', align === 'end' ? 'right-0' : 'left-0')}>
                    <Menu label={label}>{children}</Menu>
                </div>
            )}
        </div>
    )
}
