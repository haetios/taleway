import Link from "next/link"
import { cacheLife } from "next/cache"
import { Icon } from "@/components/ui/Icon"
import { Logo } from "./Logo"

const COLUMNS: { title: string, links: { href: string, label: string }[] }[] = [
    {
        title: 'Lire',
        links: [
            { href: '/', label: 'Explorer' },
            { href: '/library', label: 'Ma bibliothèque' },
        ],
    },
    {
        title: 'Créer',
        links: [
            { href: '/studio', label: 'Ouvrir le studio' },
        ],
    },
    {
        title: 'Taleway',
        links: [
            { href: '/legal', label: 'Mentions légales' },
            { href: '/privacy', label: 'Confidentialité' },
            { href: '/terms', label: 'CGU' },
        ],
    },
]

/** Footer (docs/DESIGN.md §5) : logo + accroche, colonnes Lire / Créer / Taleway, ligne © + langue. */
export default function Footer() {
    return (
        <footer className="mt-16 border-t border-border bg-surface">
            <div className="mx-auto max-w-310 px-7 pt-12 pb-7">
                <div className="grid gap-8 sm:grid-cols-2 md:grid-cols-[1.6fr_1fr_1fr_1fr]">
                    <div>
                        <Logo />
                        <p className="mt-3 max-w-75 text-sm text-muted">Romans interactifs à lire et à écrire. Chaque choix compte.</p>
                    </div>

                    {COLUMNS.map((column) => (
                        <nav key={column.title} aria-label={column.title}>
                            <div className="mb-3 text-[11.5px] font-semibold tracking-[.09em] text-muted uppercase">{column.title}</div>
                            <ul className="flex flex-col gap-2">
                                {column.links.map((link) => (
                                    <li key={link.href}>
                                        <Link href={link.href} className="text-sm text-foreground/80 transition-colors duration-150 hover:text-primary-text">
                                            {link.label}
                                        </Link>
                                    </li>
                                ))}
                            </ul>
                        </nav>
                    ))}
                </div>

                <div className="mt-8 flex items-center justify-between gap-4 border-t border-border pt-4.5 text-small text-muted">
                    <span>© <CopyrightYear /> Taleway</span>
                    <span className="inline-flex items-center gap-2">
                        <Icon name="globe" size={14} /> Français
                    </span>
                </div>
            </div>
        </footer>
    )
}

/** Année courante : `new Date()` est interdit dans la coquille prérendue (cacheComponents) → mis en cache, rafraîchi chaque jour. */
async function CopyrightYear() {
    'use cache'
    cacheLife('days')
    return new Date().getFullYear()
}
