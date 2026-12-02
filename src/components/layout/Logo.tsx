import Link from "next/link"
import { cn } from "@/lib/cn"
import { Icon } from "@/components/ui/Icon"

/** Pastille du logo (plume provisoire, docs/DESIGN.md §8). */
export function LogoMark({ className }: { className?: string }) {
    return (
        <span aria-hidden="true" className={cn('grid size-7 shrink-0 place-items-center rounded-md bg-primary text-on-primary', className)}>
            <Icon name="feather" />
        </span>
    )
}

/** Logo complet (pastille + nom), lien vers l'accueil. */
export function Logo({ className }: { className?: string }) {
    return (
        <Link href="/" aria-label="Taleway — accueil" className={cn('inline-flex items-center gap-2 text-xl font-bold tracking-heading', className)}>
            <LogoMark />
            Taleway
        </Link>
    )
}
