import type { IconName } from "@/components/ui/Icon"
import { authorHref } from "@/lib/author-href"

type AccountLink = { href: string, label: string, icon: IconName }

/**
 * Liens du compte connecté, communs au menu avatar (desktop) et au menu mobile.
 * Module neutre : appelé côté serveur (MobileAccount) et client (AccountMenu).
 */
export function accountLinks(username: string): AccountLink[] {
    return [
        { href: authorHref(username), label: 'Mon profil', icon: 'user' },
        { href: '/studio', label: 'Mes histoires', icon: 'pen-tool' },
        { href: '/library', label: 'Ma bibliothèque', icon: 'library' },
        { href: '/settings', label: 'Paramètres', icon: 'settings' },
    ]
}
