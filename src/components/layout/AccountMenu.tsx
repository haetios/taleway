'use client'

import { useState } from "react"
import { useRouter } from "next/navigation"
import { api } from "@/lib/api-client"
import { Dropdown } from "@/components/ui/Dropdown"
import { Avatar } from "@/components/ui/Feedback"
import { MenuItem, MenuSeparator } from "@/components/ui/Overlay"
import { useToast } from "@/components/ui/Toast"

/** Menu du compte connecté (avatar) : liens perso + déconnexion (POST /api/auth/logout). */
export function AccountMenu({ username }: { username: string }) {
    const router = useRouter()
    const toast = useToast()
    const [pending, setPending] = useState(false)

    const logout = async () => {
        setPending(true)
        const result = await api('/auth/logout', { method: 'POST' })
        setPending(false)

        // 401 = session déjà expirée : l'utilisateur est de fait déconnecté
        if (!result.ok && result.status !== 401) {
            toast({ tone: 'danger', title: 'Déconnexion impossible', description: 'Réessaie dans quelques instants.' })
            return
        }

        toast({ tone: 'success', title: 'À bientôt !', description: 'Tu es déconnecté.' })
        router.push('/')
        router.refresh()
    }

    return (
        <Dropdown label="Mon compte" trigger={<Avatar name={username} />}>
            <div className="px-2.5 pt-1 pb-2">
                <div className="text-sm font-semibold">@{username}</div>
                <div className="text-xs text-muted">Connecté</div>
            </div>
            <MenuSeparator />
            <MenuItem href="/studio" icon="pen-tool">Mes histoires</MenuItem>
            <MenuItem href="/library" icon="library">Ma bibliothèque</MenuItem>
            <MenuItem href="/settings" icon="settings">Paramètres</MenuItem>
            <MenuSeparator />
            <MenuItem icon="log-out" onClick={logout} disabled={pending}>Se déconnecter</MenuItem>
        </Dropdown>
    )
}
