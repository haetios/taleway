'use client'

import { usePathname, useSearchParams } from "next/navigation"
import { Button, type ButtonProps } from "@/components/ui/Button"
import { authHref } from "@/lib/auth-next"

/**
 * Bouton « Se connecter » / « Choisir mon pseudo » du header : mène à `/auth?next=` = la page courante (chemin +
 * query, ADR 0041), pour y revenir après connexion. Lit l'URL : à rendre sous <Suspense> (cacheComponents).
 */
export function AuthLink(props: Omit<ButtonProps, 'href'>) {
    const pathname = usePathname()
    const search = useSearchParams().toString()
    return <Button {...props} href={authHref(search ? `${pathname}?${search}` : pathname)} />
}
