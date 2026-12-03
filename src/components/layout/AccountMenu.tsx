'use client'

import { Dropdown } from "@/components/ui/Dropdown"
import { Avatar } from "@/components/ui/Feedback"
import { MenuItem, MenuSeparator } from "@/components/ui/Overlay"
import { accountLinks } from "./account-links"
import { useLogout } from "./useLogout"

/** Menu du compte connecté (avatar, barre ≥ 768 px) : liens perso + déconnexion. Version mobile : MobileAccount. */
export function AccountMenu({ username }: { username: string }) {
    const { logout, pending } = useLogout()

    return (
        <Dropdown label="Mon compte" trigger={<Avatar name={username} />}>
            <div className="px-2.5 pt-1 pb-2">
                <div className="text-sm font-semibold">@{username}</div>
                <div className="text-xs text-muted">Connecté</div>
            </div>
            <MenuSeparator />
            {accountLinks(username).map((link) => (
                <MenuItem key={link.href} href={link.href} icon={link.icon}>{link.label}</MenuItem>
            ))}
            <MenuSeparator />
            <MenuItem icon="log-out" onClick={logout} disabled={pending}>Se déconnecter</MenuItem>
        </Dropdown>
    )
}
