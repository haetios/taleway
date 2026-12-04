import { authHref } from "@/lib/auth-next"
import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { connection } from "next/server"
import { Suspense } from "react"
import { DangerZone } from "@/components/settings/DangerZone"
import { EmailCard } from "@/components/settings/EmailCard"
import { ProfileCard } from "@/components/settings/ProfileCard"
import { SettingsNav } from "@/components/settings/SettingsNav"
import { Skeleton } from "@/components/ui/Feedback"
import { Breadcrumbs } from "@/components/ui/Navigation"
import { getSupabaseServerClient } from "@/lib/supabase"
import { getAccountSettings } from "@/services/account-settings"

export const metadata: Metadata = { title: "Paramètres — Taleway" }

/**
 * Paramètres du compte (docs/DESIGN.md §5 « Paramètres — `/settings` ») : une page à ancres
 * (#profil, #email, #suppression). En-tête statique ; le contenu lit la session, donc sous <Suspense>.
 */
export default function SettingsPage() {
    return (
        <div className="mx-auto w-full max-w-310 px-4 pt-6 pb-16 sm:px-7">
            <Breadcrumbs items={[{ label: 'Accueil', href: '/' }, { label: 'Paramètres' }]} />
            <h1 className="mt-3 font-serif text-[clamp(1.875rem,3.5vw,2.5rem)]">Paramètres</h1>
            <Suspense fallback={<SettingsSkeleton />}>
                <Settings />
            </Suspense>
        </div>
    )
}

/** Réservé aux connectés avec pseudo : sinon /auth (connexion ou fin d'inscription). */
async function Settings() {
    // Lecture de session au moment de la requête (supabase-js lit l'heure, erreur n°25)
    await connection()
    const supabase = await getSupabaseServerClient()
    const { data: { user } } = await supabase.auth.getUser()
    const settings = user && await getAccountSettings(user)

    if (!user || !settings) redirect(authHref('/settings'))

    return (
        <div className="mt-6 grid gap-6 md:grid-cols-[220px_minmax(0,1fr)] md:items-start md:gap-8">
            <SettingsNav />
            <div className="flex flex-col gap-6">
                <ProfileCard username={settings.username} bio={settings.bio} />
                <EmailCard email={settings.email} pendingEmail={settings.pendingEmail} confirmed={settings.emailChangeConfirmed} />
                <DangerZone userId={user.id} username={settings.username} />
            </div>
        </div>
    )
}

function SettingsSkeleton() {
    return (
        <div aria-hidden="true" className="mt-6 grid gap-6 md:grid-cols-[220px_minmax(0,1fr)] md:gap-8">
            <Skeleton radius="md" className="h-28 w-full" />
            <div className="flex flex-col gap-6">
                <Skeleton radius="lg" className="h-80 w-full" />
                <Skeleton radius="lg" className="h-36 w-full" />
            </div>
        </div>
    )
}
