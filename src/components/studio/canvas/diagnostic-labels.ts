import type { DiagnosticCode } from "@/story/diagnostics"

/** Texte d'une alerte du studio (badge de stats, nœuds). */
export const DIAGNOSTIC_LABELS: Record<DiagnosticCode, string> = {
    'start-not-connected': 'Le Début ne mène nulle part',
    'page-without-exit': 'Page sans choix de sortie',
    'router-without-default': 'Aiguillage sans « sinon »',
    'unreachable-node': 'Jamais atteint depuis le Début',
    'unknown-variable': 'Variable inconnue dans le texte',
    'text-syntax-error': 'Erreur de syntaxe dans le texte',
    'image-without-alt': 'Image sans texte alternatif',
}
