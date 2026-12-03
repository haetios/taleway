import { Button } from "@/components/ui/Button"

/** Pseudo inconnu (docs/DESIGN.md §5 « Page auteur »). */
export default function AuthorNotFound() {
    return (
        <div className="mx-auto flex w-full max-w-310 flex-col items-start gap-4 px-4 pt-12 pb-16 sm:px-7">
            <h1 className="font-serif text-[clamp(1.875rem,3.5vw,2.5rem)]">Auteur introuvable</h1>
            <p className="text-muted">Ce pseudo n&apos;existe pas ou a changé.</p>
            <Button variant="secondary" icon="compass" href="/">Explorer les histoires</Button>
        </div>
    )
}
