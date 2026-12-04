'use client'

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react"
import { Menu } from "@/components/ui/Overlay"

/**
 * Menu contextuel du canevas (clic droit, ADR 0028) : posé au point du clic (`x`, `y` = coordonnées écran), recalé
 * dans la fenêtre s'il en dépasse. Focus sur la première entrée, flèches haut / bas pour naviguer ; `Échap`, un clic
 * ailleurs ou le choix d'une entrée le ferment (`onClose`). Les entrées sont des `MenuItem` (`children`).
 */
export function ContextMenu({ x, y, onClose, children }: { x: number, y: number, onClose: () => void, children: ReactNode }) {
    const ref = useRef<HTMLDivElement>(null)
    const [position, setPosition] = useState({ left: x, top: y })
    const close = useRef(onClose)
    useEffect(() => {
        close.current = onClose
    })

    // Recalage dans la fenêtre (mesure avant affichage) puis focus sur la première entrée
    useLayoutEffect(() => {
        const box = ref.current?.getBoundingClientRect()
        if (box) {
            setPosition({
                left: Math.max(4, Math.min(x, window.innerWidth - box.width - 4)),
                top: Math.max(4, Math.min(y, window.innerHeight - box.height - 4)),
            })
        }
        ref.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus()
    }, [x, y])

    useEffect(() => {
        const onPointerDown = (event: PointerEvent) => {
            if (!ref.current?.contains(event.target as Node)) close.current()
        }
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                event.preventDefault()
                close.current()
                return
            }
            if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
            const items = [...(ref.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])]
            if (items.length === 0) return
            event.preventDefault()
            const index = items.indexOf(document.activeElement as HTMLElement)
            const step = event.key === 'ArrowDown' ? 1 : -1
            items[(index + step + items.length) % items.length].focus()
        }
        // Phase de capture : fermé avant que le canevas ne traite le clic ou la touche
        const onBlur = () => close.current()
        document.addEventListener('pointerdown', onPointerDown, true)
        document.addEventListener('keydown', onKeyDown, true)
        window.addEventListener('blur', onBlur)
        return () => {
            document.removeEventListener('pointerdown', onPointerDown, true)
            document.removeEventListener('keydown', onKeyDown, true)
            window.removeEventListener('blur', onBlur)
        }
    }, [])

    return (
        <div
            ref={ref}
            style={position}
            className="fixed z-50"
            onContextMenu={(event) => event.preventDefault()}
            // Une entrée choisie ferme le menu (son action est jouée par son propre `onClick`)
            onClick={(event) => {
                if ((event.target as HTMLElement).closest('[role="menuitem"]')) onClose()
            }}
        >
            <Menu label="Menu contextuel">{children}</Menu>
        </div>
    )
}
