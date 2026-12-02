import { cn } from "@/lib/cn"

/**
 * Classes d'un lien de navigation du header (barre et menu mobile, y compris les liens du compte).
 * Module neutre (ni 'use client' ni server-only) : appelable depuis un Server Component (MobileAccount)
 * comme depuis un Client Component (NavLinks, LogoutButton). Une fonction exportée d'un module
 * 'use client' ne peut pas être appelée côté serveur.
 */
export function navLinkClasses(active: boolean, vertical = false): string {
    return cn(
        'inline-flex items-center rounded-md text-sm font-medium transition-colors duration-150',
        vertical ? 'h-10 gap-2.5 px-3' : 'h-8.5 gap-1.5 px-3',
        active ? 'bg-primary-soft text-primary-text' : 'text-muted hover:bg-hover hover:text-foreground',
    )
}
