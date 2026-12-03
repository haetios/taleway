import { Button } from "@/components/ui/Button"

/**
 * Page « Bientôt » d'une section pas encore construite (docs/DESIGN.md §5 « Pages à venir ») :
 * évite une 404/500 sur les liens déjà présents (header, menu du compte, cartes du catalogue).
 */
export function ComingSoon({ title, description }: { title: string, description: string }) {
    return (
        <div className="mx-auto flex w-full max-w-310 flex-col items-start gap-4 px-4 pt-12 pb-16 sm:px-7">
            <h1 className="font-serif text-[clamp(1.875rem,3.5vw,2.5rem)]">{title}</h1>
            <p className="font-semibold">Bientôt disponible.</p>
            <p className="max-w-160 text-muted">{description}</p>
            <Button variant="secondary" icon="compass" href="/">Explorer les histoires</Button>
        </div>
    )
}
