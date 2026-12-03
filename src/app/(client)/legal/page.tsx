import type { Metadata } from "next"
import { ContactLink, LegalLink, LegalPage, LegalSection } from "@/components/legal/LegalPage"

export const metadata: Metadata = { title: "Mentions légales — Taleway" }

/**
 * Mentions légales (LCEN, loi n° 2004-575 du 21 juin 2004). Décision PO 2026-12-03 :
 * éditeur particulier non professionnel, anonyme — à revoir à la création de la
 * micro-entreprise (dénomination, SIREN, adresse).
 */
export default function LegalNoticePage() {
    return (
        <LegalPage title="Mentions légales">
            <LegalSection title="Éditeur">
                <p>
                    Taleway est édité par une personne physique, à titre non professionnel. Comme le permet la loi n° 2004-575 du 21 juin
                    2004 pour la confiance dans l&apos;économie numérique (LCEN) aux éditeurs non professionnels, l&apos;éditeur a
                    choisi de ne pas publier ses coordonnées personnelles : elles ont été communiquées à l&apos;hébergeur.
                </p>
                <p>Contact : <ContactLink /></p>
                <p>Directeur de la publication : l&apos;éditeur, joignable à la même adresse.</p>
            </LegalSection>

            <LegalSection title="Hébergement">
                <p>
                    Site hébergé par <strong>Vercel Inc.</strong>, 440 N Barranca Ave #4133, Covina, CA 91723, États-Unis
                    (<LegalLink href="https://vercel.com">vercel.com</LegalLink>).
                </p>
                <p>
                    Comptes, histoires et marque-pages sont stockés par <strong>Supabase Inc.</strong>
                    (<LegalLink href="https://supabase.com">supabase.com</LegalLink>), prestataire de base de données et
                    d&apos;authentification. La liste complète des prestataires figure dans
                    la <LegalLink href="/privacy">politique de confidentialité</LegalLink>.
                </p>
            </LegalSection>

            <LegalSection title="Propriété intellectuelle">
                <p>
                    Le nom Taleway, le logo, l&apos;interface et le code du site appartiennent à l&apos;éditeur. Toute reproduction
                    sans autorisation est interdite.
                </p>
                <p>
                    Les histoires publiées appartiennent à leurs auteurs, qui accordent à Taleway le droit de les diffuser
                    (voir les <LegalLink href="/terms">conditions générales d&apos;utilisation</LegalLink>).
                </p>
                <p>
                    Polices Inter, Source Serif 4 et JetBrains Mono sous licence SIL Open Font License ; icônes Lucide sous
                    licence ISC.
                </p>
            </LegalSection>

            <LegalSection title="Signaler un contenu">
                <p>
                    Pour signaler un contenu illicite ou contraire aux conditions d&apos;utilisation, écris à <ContactLink /> en
                    indiquant l&apos;adresse de la page concernée, le passage en cause et le motif du signalement. Chaque
                    signalement est examiné dans les meilleurs délais.
                </p>
            </LegalSection>
        </LegalPage>
    )
}
