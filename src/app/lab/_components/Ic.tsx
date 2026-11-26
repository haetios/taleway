'use client'

import { createContext, useContext, type ReactNode } from "react"
import type { IconMap } from "../_lib/icons"

const IconsContext = createContext<IconMap>({})

export function IconsProvider({ icons, children }: { icons: IconMap, children: ReactNode }) {
    return <IconsContext.Provider value={icons}>{children}</IconsContext.Provider>
}

/** Icône SVG inline (lucide par défaut). `n="plus"` ou `n="logos:google-icon"`. */
export function Ic({ n, size = 16, className, strokeWidth }: { n: string, size?: number, className?: string, strokeWidth?: number }) {
    const icons = useContext(IconsContext)
    const icon = icons[n]
    if (!icon) return <span style={{ display: 'inline-block', width: size, height: size }} />
    const body = strokeWidth ? icon.body.replaceAll('stroke-width="2"', `stroke-width="${strokeWidth}"`) : icon.body
    return (
        <svg
            className={`ico ${className ?? ''}`}
            width={size}
            height={size}
            viewBox={`0 0 ${icon.width} ${icon.height}`}
            aria-hidden="true"
            style={{ flex: 'none' }}
            dangerouslySetInnerHTML={{ __html: body }}
        />
    )
}
