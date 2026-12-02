import type { Metadata } from "next"
import { AuthFlow } from "@/components/auth/AuthFlow"

export const metadata: Metadata = {
    title: "Connexion — Taleway",
    description: "Connecte-toi ou crée ton compte Taleway, sans mot de passe.",
}

export default function AuthPage() {
    return <AuthFlow />
}
