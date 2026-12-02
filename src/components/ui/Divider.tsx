import type { ReactNode } from "react"
import { cn } from "@/lib/cn"

/** Séparateur horizontal (avec label centré optionnel) ou vertical. Ex : <Divider label="ou par e-mail" /> */
export function Divider(
    { label, vertical = false, className }:
    { label?: ReactNode, vertical?: boolean, className?: string }
) {
    if (vertical) {
        return <span role="separator" aria-orientation="vertical" className={cn('w-px self-stretch bg-border', className)} />
    }
    if (label) {
        return (
            <div role="separator" className={cn('flex items-center gap-3 text-xs text-muted', className)}>
                <span aria-hidden="true" className="h-px flex-1 bg-border" />
                <span className="whitespace-nowrap">{label}</span>
                <span aria-hidden="true" className="h-px flex-1 bg-border" />
            </div>
        )
    }
    return <hr className={cn('h-px border-0 bg-border', className)} />
}
