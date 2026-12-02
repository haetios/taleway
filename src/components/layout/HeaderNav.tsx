'use client'

import Link from "next/link"
import { usePathname } from "next/navigation"
import { cn } from "@/lib/cn"
import { Icon, type IconName } from "@/components/ui/Icon"
import { navLinkClasses } from "./nav-link-classes"

const NAV: { href: string, label: string, icon: IconName }[] = [
    { href: '/', label: 'Explorer', icon: 'compass' },
    { href: '/library', label: 'Bibliothèque', icon: 'library' },
    { href: '/studio', label: 'Studio', icon: 'pen-tool' },
]

/** Lien actif : accueil exact, sinon préfixe (/studio/123 → Studio). */
function isActive(href: string, pathname: string | null): boolean {
    if (!pathname) return false
    return href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`)
}

/**
 * Navigation principale. `pathname` null = rendu sans lien actif (fallback de prérendu).
 * `vertical` : liste du menu mobile.
 * L'appelant fournit l'affichage via `className` (`flex`, ou `hidden md:flex` dans la barre) :
 * le composant n'en pose aucun, pour éviter deux utilitaires `display` concurrents (erreur n°23).
 */
export function NavLinks({ pathname, vertical = false, className }: { pathname: string | null, vertical?: boolean, className?: string }) {
    return (
        <nav aria-label="Navigation principale" className={cn('gap-1', vertical ? 'flex-col' : 'items-center', className)}>
            {NAV.map((item) => {
                const active = isActive(item.href, pathname)
                return (
                    <Link key={item.href} href={item.href} aria-current={active ? 'page' : undefined} className={navLinkClasses(active, vertical)}>
                        <Icon name={item.icon} size={vertical ? 16 : 15} />
                        {item.label}
                    </Link>
                )
            })}
        </nav>
    )
}

/**
 * Navigation avec lien actif. usePathname peut suspendre (routes à paramètre dynamique + cacheComponents) :
 * à placer sous <Suspense fallback={<NavLinks pathname={null} … />}> avec les mêmes props.
 */
export function HeaderNav({ vertical, className }: { vertical?: boolean, className?: string }) {
    return <NavLinks pathname={usePathname()} vertical={vertical} className={className} />
}
