import type { Metadata } from "next"
import Header from "@/components/layout/Header"
import Footer from "@/components/layout/Footer"
import { Button } from "@/components/ui/Button"

export const metadata: Metadata = { title: "Page introuvable — Taleway" }

/**
 * URL inconnue (docs/DESIGN.md « Page introuvable ») : rendue dans le layout racine, qui n'a plus le header
 * ni le footer (ils vivent dans (client)/layout.tsx) → on les remet ici, pour garder la navigation.
 */
export default function NotFound() {
    return (
        <>
            <Header />
            <main className="flex flex-1 flex-col">
                <div className="mx-auto flex w-full max-w-310 flex-col items-start gap-4 px-4 pt-12 pb-16 sm:px-7">
                    <h1 className="font-serif text-[clamp(1.875rem,3.5vw,2.5rem)]">Page introuvable</h1>
                    <p className="text-muted">Cette page n&apos;existe pas ou a été déplacée.</p>
                    <Button variant="secondary" icon="compass" href="/">Explorer les histoires</Button>
                </div>
            </main>
            <Footer />
        </>
    )
}
