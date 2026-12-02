'use client'

import Link from "next/link"
import { usePathname } from "next/navigation"
import { cn } from "@/lib/cn"
import { Icon, type IconName } from "@/components/ui/Icon"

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

/** Navigation principale ; `pathname` null = rendu sans lien actif (fallback de prérendu). */
export function NavLinks({ pathname }: { pathname: string | null }) {
    return (
        <nav aria-label="Navigation principale" className="hidden items-center gap-1 md:flex">
            {NAV.map((item) => {
                const active = isActive(item.href, pathname)
                return (
                    <Link
                        key={item.href}
                        href={item.href}
                        aria-current={active ? 'page' : undefined}
                        className={cn(
                            'inline-flex h-8.5 items-center gap-1.5 rounded-md px-3 text-sm font-medium transition-colors duration-150',
                            active ? 'bg-primary-soft text-primary-text' : 'text-muted hover:bg-hover hover:text-foreground',
                        )}
                    >
                        <Icon name={item.icon} size={15} />
                        {item.label}
                    </Link>
                )
            })}
        </nav>
    )
}

/**
 * Navigation avec lien actif. usePathname peut suspendre (routes à paramètre dynamique + cacheComponents) :
 * à placer sous <Suspense fallback={<NavLinks pathname={null} />}>.
 */
export function HeaderNav() {
    return <NavLinks pathname={usePathname()} />
}
