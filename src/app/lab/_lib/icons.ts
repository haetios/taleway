import { readFileSync } from "node:fs"
import { join } from "node:path"

/**
 * LAB — charge un sous-ensemble d'icônes Iconify depuis @iconify/json côté serveur
 * (pas d'appel réseau à l'API Iconify, rendu SSR immédiat, pas de "flash").
 */

export type IconData = { body: string, width: number, height: number }
export type IconMap = Record<string, IconData>

type IconifyJSON = {
    width?: number, height?: number
    icons: Record<string, { body: string, width?: number, height?: number }>
    aliases?: Record<string, { parent: string }>
}

// Toute icône utilisée dans le lab doit figurer ici (préfixe "lucide:" implicite).
export const LAB_ICONS = [
    'plus', 'minus', 'search', 'bell', 'chevron-down', 'chevron-right', 'chevron-left', 'arrow-right', 'arrow-left',
    'book-open', 'library', 'pen-tool', 'compass', 'user', 'settings', 'log-out', 'heart', 'bookmark', 'eye', 'star',
    'play', 'flag', 'file-text', 'git-branch', 'variable', 'zap', 'image', 'music', 'type', 'grip-vertical', 'trash-2',
    'lock', 'unlock', 'check', 'x', 'info', 'triangle-alert', 'circle-check', 'circle-x', 'undo-2', 'redo-2',
    'save', 'cloud-check', 'upload', 'bug', 'mouse-pointer-2', 'hand', 'sticky-note', 'panel-right-close',
    'repeat', 'volume-2', 'sparkles', 'clock', 'message-circle', 'sliders-horizontal', 'layout-grid', 'list', 'mail',
    'at-sign', 'globe', 'shield', 'credit-card', 'link', 'copy', 'ellipsis', 'filter', 'moon', 'sun', 'flame', 'feather',
    'swords', 'ghost', 'search-check', 'loader-circle', 'maximize-2', 'scan', 'route', 'history', 'map-pin', 'layers',
    'palette', 'ruler', 'square-mouse-pointer', 'house', 'external-link', 'circle-help', 'keyboard',
    'logos:google-icon', 'logos:discord-icon',
]

const cache = new Map<string, IconifyJSON>()

function loadSet(prefix: string): IconifyJSON {
    let set = cache.get(prefix)
    if (!set) {
        const file = join(process.cwd(), "node_modules/@iconify/json/json", `${prefix}.json`)
        set = JSON.parse(readFileSync(file, "utf8")) as IconifyJSON
        cache.set(prefix, set)
    }
    return set
}

export function loadLabIcons(): IconMap {
    const map: IconMap = {}
    for (const full of LAB_ICONS) {
        const [prefix, name] = full.includes(':') ? full.split(':') : ['lucide', full]
        const set = loadSet(prefix)
        let key = name
        // résolution des alias (ex : ancien nom → nouveau)
        for (let i = 0; i < 5 && !set.icons[key] && set.aliases?.[key]; i++) key = set.aliases[key].parent
        const icon = set.icons[key]
        if (!icon) {
            console.warn(`[lab] icône introuvable : ${full}`)
            continue
        }
        map[full] = { body: icon.body, width: icon.width ?? set.width ?? 24, height: icon.height ?? set.height ?? 24 }
    }
    return map
}
