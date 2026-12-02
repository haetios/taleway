'use client'

import { useState } from "react"
import { useRouter } from "next/navigation"
import { api } from "@/lib/api-client"
import { useToast } from "@/components/ui/Toast"

/**
 * Déconnexion (POST /api/auth/logout) partagée par le menu du compte (desktop) et le menu mobile.
 * Succès → toast, retour à l'accueil et re-rendu des Server Components (header à jour).
 * Un 401 (session déjà expirée) est traité comme un succès : l'utilisateur est de fait déconnecté.
 */
export function useLogout(): { logout: () => Promise<void>, pending: boolean } {
    const router = useRouter()
    const toast = useToast()
    const [pending, setPending] = useState(false)

    const logout = async () => {
        setPending(true)
        const result = await api('/auth/logout', { method: 'POST' })
        setPending(false)

        if (!result.ok && result.status !== 401) {
            toast({ tone: 'danger', title: 'Déconnexion impossible', description: 'Réessaie dans quelques instants.' })
            return
        }

        toast({ tone: 'success', title: 'À bientôt !', description: 'Tu es déconnecté.' })
        router.push('/')
        router.refresh()
    }

    return { logout, pending }
}
