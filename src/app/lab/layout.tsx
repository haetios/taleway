import type { Metadata } from "next"
import "./lab.css"

export const metadata: Metadata = {
    title: "Lab — styles Taleway",
    robots: { index: false, follow: false },
}

/**
 * LAB : vitrine du style retenu (référence visuelle de docs/DESIGN.md), conservée au cas où.
 * Overlay plein écran pour masquer le Header/Footer du layout racine sans le modifier.
 */
export default function LabLayout({ children }: LayoutProps<"/lab">) {
    return (
        <div className="fixed inset-0 z-50 overflow-y-auto" style={{ background: '#fff', scrollBehavior: 'smooth' }}>
            {children}
        </div>
    )
}
