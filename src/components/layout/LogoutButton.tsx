'use client'

import { Icon } from "@/components/ui/Icon"
import { navLinkClasses } from "./nav-link-classes"
import { useLogout } from "./useLogout"

/** Bouton « Se déconnecter » du menu mobile (même style que les liens du panneau). */
export function LogoutButton() {
    const { logout, pending } = useLogout()
    return (
        <button
            type="button"
            onClick={logout}
            disabled={pending}
            className={`${navLinkClasses(false, true)} w-full cursor-pointer disabled:opacity-45`}
        >
            <Icon name="log-out" />
            Se déconnecter
        </button>
    )
}
