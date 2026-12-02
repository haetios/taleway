import type { IconName } from "@/components/ui/Icon"

/** Liens du compte connecté, communs au menu avatar (desktop) et au menu mobile. */
export const ACCOUNT_LINKS: { href: string, label: string, icon: IconName }[] = [
    { href: '/studio', label: 'Mes histoires', icon: 'pen-tool' },
    { href: '/library', label: 'Ma bibliothèque', icon: 'library' },
    { href: '/settings', label: 'Paramètres', icon: 'settings' },
]
