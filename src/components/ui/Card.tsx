import type { ReactNode } from "react"
import { cn } from "@/lib/cn"

/**
 * Carte `surface` (`rounded-lg`, bordure, `shadow-sm`).
 * Carte de formulaire : <Card><CardHeader title="Profil" description="…" /><CardBody>…</CardBody><CardFooter>…</CardFooter></Card>
 * Zone de danger : <Card danger>…</Card>
 */
export function Card(
    { padded = false, danger = false, className, children }:
    { padded?: boolean, danger?: boolean, className?: string, children: ReactNode }
) {
    return (
        <div
            className={cn(
                'overflow-hidden rounded-lg border bg-surface shadow-sm',
                danger ? 'border-danger/45' : 'border-border',
                padded && 'p-5',
                className,
            )}
        >
            {children}
        </div>
    )
}

export function CardHeader(
    { title, description, actions, className }:
    { title: ReactNode, description?: ReactNode, actions?: ReactNode, className?: string }
) {
    return (
        <div className={cn('flex items-start justify-between gap-4 px-5 pt-5', className)}>
            <div>
                <h3 className="text-[19px]">{title}</h3>
                {description && <p className="mt-1 text-sm text-muted">{description}</p>}
            </div>
            {actions}
        </div>
    )
}

export function CardBody({ className, children }: { className?: string, children: ReactNode }) {
    return <div className={cn('flex flex-col gap-4 p-5', className)}>{children}</div>
}

/** Pied `surface-2`, actions alignées à droite (Annuler / Enregistrer). */
export function CardFooter({ className, children }: { className?: string, children: ReactNode }) {
    return (
        <div className={cn('flex items-center justify-end gap-2 border-t border-border bg-surface-2 px-5 py-3', className)}>
            {children}
        </div>
    )
}
