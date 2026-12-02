import { Suspense } from "react"
import { getCurrentUser } from "@/lib/session"
import { Button } from "@/components/ui/Button"
import { Skeleton } from "@/components/ui/Feedback"
import { AccountMenu } from "./AccountMenu"
import { HeaderNav, NavLinks } from "./HeaderNav"
import { HeaderSearch } from "./HeaderSearch"
import { Logo } from "./Logo"

/**
 * Header flottant « Sauge » (docs/DESIGN.md §5) : sticky, détaché du bord, fond translucide flouté.
 * Coquille statique (prérendue) ; la nav active et le compte (lecture de session) arrivent sous <Suspense>.
 */
export default function Header() {
    return (
        <header className="sticky top-0 z-40 px-4 pt-3">
            <div className="mx-auto flex h-15 max-w-310 items-center gap-6 rounded-lg border border-border bg-surface/82 px-5 shadow-md backdrop-blur-md">
                <Logo />

                <Suspense fallback={<NavLinks pathname={null} />}>
                    <HeaderNav />
                </Suspense>

                <div className="ml-auto flex items-center gap-2">
                    <HeaderSearch />
                    <Suspense fallback={<Skeleton className="h-control-sm w-28 rounded-md" />}>
                        <HeaderAccount />
                    </Suspense>
                    <Button size="sm" href="/studio" icon="plus" aria-label="Créer une histoire">
                        <span className="hidden sm:inline">Créer une histoire</span>
                    </Button>
                </div>
            </div>
        </header>
    )
}

/** Partie dépendante de la session : connexion, fin d'inscription ou menu du compte. */
async function HeaderAccount() {
    const user = await getCurrentUser()

    if (!user) {
        return <Button variant="secondary" size="sm" href="/auth">Se connecter</Button>
    }

    // Session ouverte (OTP/OAuth) mais pseudo jamais choisi : reprise du parcours /auth
    if (!user.username) {
        return <Button variant="soft" size="sm" href="/auth">Choisir mon pseudo</Button>
    }

    return <AccountMenu username={user.username} />
}
