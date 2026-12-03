'use client'

import { useSyncExternalStore } from "react"
import { cn } from "@/lib/cn"

/** Sections de /settings : l'id est l'ancre d'URL (contrat : /settings#email). */
const SETTINGS_SECTIONS = [
    { id: 'profil', label: 'Profil' },
    { id: 'email', label: 'Adresse e-mail' },
    { id: 'suppression', label: 'Zone de danger' },
] as const

const subscribe = (onChange: () => void) => {
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
}

/**
 * Sous-navigation à ancres (docs/DESIGN.md §5 « Paramètres ») : colonne collante ≥ 768 px,
 * ligne au-dessus des cartes en dessous. Lien actif = ancre de l'URL (« Profil » par défaut) ;
 * le fragment n'existe que côté client (snapshot serveur vide → « Profil » au prérendu).
 */
export function SettingsNav() {
    const hash = useSyncExternalStore(subscribe, () => window.location.hash, () => '')
    const active = SETTINGS_SECTIONS.find((section) => `#${section.id}` === hash)?.id ?? 'profil'

    return (
        <nav aria-label="Sections des paramètres" className="md:sticky md:top-24">
            <ul className="flex gap-1 overflow-x-auto md:flex-col">
                {SETTINGS_SECTIONS.map((section) => (
                    <li key={section.id} className="shrink-0">
                        <a
                            href={`#${section.id}`}
                            aria-current={section.id === active ? 'true' : undefined}
                            className={cn(
                                'flex h-9 items-center rounded-md px-3 text-sm font-medium whitespace-nowrap transition-colors duration-150',
                                section.id === active ? 'bg-surface-2 text-foreground' : 'text-muted hover:bg-hover hover:text-foreground',
                            )}
                        >
                            {section.label}
                        </a>
                    </li>
                ))}
            </ul>
        </nav>
    )
}
