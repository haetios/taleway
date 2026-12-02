'use client'

import { useEffect, useId, useRef, useState, type MouseEvent, type ReactNode } from "react"
import { Button } from "@/components/ui/Button"
import { SearchForm } from "./HeaderSearch"

/** Largeur à partir de laquelle le menu mobile n'existe plus (= breakpoint `lg` Tailwind). */
const DESKTOP_QUERY = '(min-width: 1024px)'

/**
 * Cadre client du header : barre flottante + bouton ☰ + panneau du menu mobile (< 1024 px).
 * Le contenu (barre, sections du panneau) est rendu par le Server Component Header et passé en props :
 * seul l'état ouvert/fermé vit ici.
 *
 * Contenu du panneau (choix PO) : recherche (< 1024 px), puis `menu` = nav + compte (< 768 px, masqués par l'appelant).
 * Fermeture : bouton, Échap (focus rendu au bouton), clic hors du header, clic sur un lien du panneau,
 * recherche lancée, navigation arrière/avant, passage en largeur desktop.
 */
export function HeaderFrame(
    { brand, actions, menu }:
    {
        /** Gauche de la barre : logo + navigation */
        brand: ReactNode
        /** Droite de la barre (le bouton ☰ est ajouté à la fin) */
        actions: ReactNode
        /** Sections du panneau mobile, sous la recherche */
        menu: ReactNode
    }
) {
    const [open, setOpen] = useState(false)
    const headerRef = useRef<HTMLElement>(null)
    const toggleRef = useRef<HTMLButtonElement>(null)
    const panelId = useId()

    useEffect(() => {
        if (!open) return

        const close = () => setOpen(false)
        const onKeyDown = (event: KeyboardEvent) => {
            // Échap déjà consommé par un composant interne (ex : Dropdown du compte sur tablette) :
            // il ferme d'abord celui-ci, le panneau reste ouvert
            if (event.key !== 'Escape' || event.defaultPrevented) return
            setOpen(false)
            toggleRef.current?.focus()
        }
        const onPointerDown = (event: PointerEvent) => {
            if (!headerRef.current?.contains(event.target as Node)) setOpen(false)
        }
        const desktop = window.matchMedia(DESKTOP_QUERY)

        document.addEventListener('keydown', onKeyDown)
        document.addEventListener('pointerdown', onPointerDown)
        window.addEventListener('popstate', close)
        desktop.addEventListener('change', close)
        return () => {
            document.removeEventListener('keydown', onKeyDown)
            document.removeEventListener('pointerdown', onPointerDown)
            window.removeEventListener('popstate', close)
            desktop.removeEventListener('change', close)
        }
    }, [open])

    // Un lien suivi depuis le panneau (nav, compte) ferme le menu
    const onPanelClick = (event: MouseEvent) => {
        if ((event.target as HTMLElement).closest('a')) setOpen(false)
    }

    return (
        <header ref={headerRef} className="sticky top-0 z-40 px-4 pt-3">
            <div className="mx-auto flex h-15 max-w-310 items-center gap-6 rounded-lg border border-border bg-surface/82 px-5 shadow-md backdrop-blur-md">
                {brand}
                <div className="ml-auto flex items-center gap-2">
                    {actions}
                    <Button
                        ref={toggleRef}
                        variant="ghost"
                        size="sm"
                        icon={open ? 'x' : 'menu'}
                        aria-label={open ? 'Fermer le menu' : 'Ouvrir le menu'}
                        aria-expanded={open}
                        aria-controls={panelId}
                        onClick={() => setOpen((o) => !o)}
                        className="lg:hidden"
                    />
                </div>
            </div>

            {/* Toujours dans le DOM (cible d'aria-controls) ; `hidden` quand fermé */}
            <div
                id={panelId}
                hidden={!open}
                onClick={onPanelClick}
                className="absolute inset-x-4 top-full mx-auto mt-2 max-h-[calc(100dvh-6rem)] max-w-310 overflow-y-auto rounded-lg border border-border bg-surface p-3 shadow-lg lg:hidden"
            >
                <SearchForm onSearch={() => setOpen(false)} />
                {menu}
            </div>
        </header>
    )
}
