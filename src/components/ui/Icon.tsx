import { cn } from "@/lib/cn"
import { ICONS, type IconName } from "./icons.generated"

export type { IconName }

/**
 * Icône SVG inline (Lucide par défaut, trait 2). Utilisable côté serveur et client.
 * Ex : <Icon name="plus" />, <Icon name="logos:google-icon" size={18} />
 * Nouvelle icône : l'ajouter dans scripts/gen-icons.ts puis `pnpm icons:gen`.
 */
export function Icon(
    {
        name,
        size = 16,
        className,
        label,
    }:
    {
        name: IconName
        /** Taille en px (16 dans l'interface, 12–14 dans les métadonnées) */
        size?: number
        className?: string
        /** Texte alternatif ; absent = icône décorative (aria-hidden) */
        label?: string
    }
) {
    const icon = ICONS[name]
    return (
        <svg
            className={cn('shrink-0', className)}
            width={size}
            height={size}
            viewBox={`0 0 ${icon.width} ${icon.height}`}
            role={label ? 'img' : undefined}
            aria-label={label}
            aria-hidden={label ? undefined : true}
            // Contenu de confiance : généré depuis @iconify/json (pas d'entrée utilisateur)
            dangerouslySetInnerHTML={{ __html: icon.body }}
        />
    )
}

/** Indicateur de chargement (icône qui tourne). */
export function Spinner({ size = 16, className, label }: { size?: number, className?: string, label?: string }) {
    return <Icon name="loader-circle" size={size} label={label} className={cn('animate-spin', className)} />
}
