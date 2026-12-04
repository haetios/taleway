import Link from "next/link"
import { Suspense } from "react"
import { getCurrentUser } from "@/lib/session"
import { Button } from "@/components/ui/Button"
import { Avatar, Skeleton } from "@/components/ui/Feedback"
import { Icon } from "@/components/ui/Icon"
import { accountLinks } from "./account-links"
import { AuthLink } from "./AuthLink"
import { AccountMenu } from "./AccountMenu"
import { HeaderFrame } from "./HeaderFrame"
import { HeaderNav, NavLinks } from "./HeaderNav"
import { navLinkClasses } from "./nav-link-classes"
import { HeaderSearch } from "./HeaderSearch"
import { Logo } from "./Logo"
import { LogoutButton } from "./LogoutButton"

/**
 * Header flottant « Sauge » (docs/DESIGN.md §5). Server Component : compose le contenu,
 * HeaderFrame (client) porte le cadre sticky et l'état du menu mobile.
 *
 * Répartition selon la largeur (choix PO) :
 *   ≥ 1024 px    : logo, nav, recherche, compte, « Créer une histoire »
 *   768–1023 px  : logo, nav, compte, [+], ☰ → panneau : recherche
 *   < 768 px     : logo, [+], ☰ → panneau : recherche, nav, compte
 * Nav active et compte (lecture de session) arrivent sous <Suspense> (cacheComponents).
 */
export default function Header() {
    return (
        <HeaderFrame
            brand={(
                <>
                    <Logo />
                    <Suspense fallback={<NavLinks pathname={null} className="hidden md:flex" />}>
                        <HeaderNav className="hidden md:flex" />
                    </Suspense>
                </>
            )}
            actions={(
                <>
                    <HeaderSearch />
                    <div className="hidden md:flex">
                        <Suspense fallback={<Skeleton radius="md" className="h-control-sm w-28" />}>
                            <HeaderAccount />
                        </Suspense>
                    </div>
                    <Button size="sm" href="/studio" icon="plus" aria-label="Créer une histoire">
                        <span className="hidden sm:inline">Créer une histoire</span>
                    </Button>
                </>
            )}
            menu={(
                <div className="md:hidden">
                    <div className="mt-3 border-t border-border pt-3">
                        <Suspense fallback={<NavLinks pathname={null} vertical className="flex" />}>
                            <HeaderNav vertical className="flex" />
                        </Suspense>
                    </div>
                    <div className="mt-3 border-t border-border pt-3">
                        <Suspense fallback={<Skeleton radius="md" className="h-control w-full" />}>
                            <MobileAccount />
                        </Suspense>
                    </div>
                </div>
            )}
        />
    )
}

/** Compte dans la barre (≥ 768 px) : connexion, fin d'inscription ou menu avatar. */
async function HeaderAccount() {
    const user = await getCurrentUser()

    if (!user) {
        return <AuthLink variant="secondary" size="sm">Se connecter</AuthLink>
    }

    // Session ouverte (OTP/OAuth) mais pseudo jamais choisi : reprise du parcours /auth
    if (!user.username) {
        return <AuthLink variant="soft" size="sm">Choisir mon pseudo</AuthLink>
    }

    return <AccountMenu username={user.username} />
}

/** Compte dans le menu mobile (< 768 px) : mêmes états que HeaderAccount, liens à plat. */
async function MobileAccount() {
    const user = await getCurrentUser()

    if (!user) {
        return <AuthLink variant="secondary" block>Se connecter</AuthLink>
    }

    if (!user.username) {
        return <AuthLink variant="soft" block>Choisir mon pseudo</AuthLink>
    }

    return (
        <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2.5 px-3 pb-2">
                <Avatar name={user.username} />
                <span className="text-sm font-semibold">@{user.username}</span>
            </div>
            {accountLinks(user.username).map((link) => (
                <Link key={link.href} href={link.href} className={navLinkClasses(false, true)}>
                    <Icon name={link.icon} />
                    {link.label}
                </Link>
            ))}
            <LogoutButton />
        </div>
    )
}
