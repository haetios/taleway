import type { Metadata } from "next"
import { ContactLink, LegalLink, LegalPage, LegalSection } from "@/components/legal/LegalPage"

export const metadata: Metadata = { title: "Conditions générales d'utilisation — Taleway" }

/**
 * Conditions générales d'utilisation. Décision PO 2026-12-03 : inscription dès 15 ans (en dessous,
 * accord parental). Service gratuit à ce jour : les CGV arriveront avec les histoires payantes.
 */
export default function TermsPage() {
    return (
        <LegalPage
            title="Conditions générales d'utilisation"
            intro={(
                <p>
                    Ces conditions encadrent l&apos;utilisation de Taleway, plateforme de romans interactifs à lire et à
                    écrire. En créant un compte ou en utilisant le site, tu les acceptes.
                </p>
            )}
        >
            <LegalSection title="1. Le service">
                <p>
                    Taleway permet de lire des histoires interactives, de reprendre sa lecture sur tous ses appareils, et
                    d&apos;écrire et publier ses propres histoires. Le service est gratuit à ce jour. Des fonctionnalités
                    payantes pourront être proposées : elles feront l&apos;objet de conditions générales de vente distinctes.
                </p>
                <p>
                    Le site est accessible en continu, sauf maintenance ou incident. L&apos;éditeur peut faire évoluer,
                    suspendre ou arrêter tout ou partie du service.
                </p>
            </LegalSection>

            <LegalSection title="2. Ton compte">
                <ul>
                    <li>Les histoires publiées se lisent sans compte. Un compte est nécessaire pour garder tes marque-pages, écrire et publier.</li>
                    <li>
                        L&apos;inscription est ouverte dès <strong>15 ans</strong>. Si tu as moins de 15 ans, tu dois avoir
                        l&apos;accord d&apos;un parent (ou d&apos;un titulaire de l&apos;autorité parentale).
                    </li>
                    <li>
                        La connexion se fait par un code envoyé à ton adresse e-mail, ou avec Google ou Discord. Tu es
                        responsable de l&apos;accès à ta boîte mail et à ces comptes.
                    </li>
                    <li>Ton pseudo est public : il ne doit ni usurper l&apos;identité de quelqu&apos;un, ni être injurieux ou trompeur.</li>
                    <li>
                        Tu peux supprimer ton compte à tout moment depuis tes <LegalLink href="/settings">paramètres</LegalLink> :
                        tes histoires et tes marque-pages sont alors supprimés.
                    </li>
                </ul>
            </LegalSection>

            <LegalSection title="3. Tes histoires">
                <p>
                    Tu restes titulaire de tous les droits sur les histoires que tu écris. En publiant une histoire, tu
                    accordes à Taleway, gratuitement et pour le monde entier, une licence non exclusive pour l&apos;héberger,
                    la reproduire et l&apos;afficher sur le site (lecteur, catalogue, page auteur), et l&apos;adapter
                    techniquement aux différents écrans. Cette licence prend fin dès que tu dépublies ou supprimes
                    l&apos;histoire, sous réserve des copies techniques temporaires.
                </p>
                <p>
                    Tu garantis détenir les droits sur tout ce que tu publies (textes, images, sons) et que ta publication ne
                    porte atteinte aux droits de personne.
                </p>
            </LegalSection>

            <LegalSection title="4. Contenus interdits">
                <p>
                    La fiction peut explorer des thèmes durs (horreur, violence, drame) : choisis alors une catégorie qui
                    prévient honnêtement le lecteur. Sont en revanche interdits :
                </p>
                <ul>
                    <li>les contenus illicites, et notamment l&apos;incitation à la haine, à la violence ou à la discrimination, l&apos;apologie de crimes ou du terrorisme ;</li>
                    <li>tout contenu sexuel impliquant des mineurs (signalé aux autorités) et les contenus pornographiques ;</li>
                    <li>le harcèlement, la diffamation, la publication de données personnelles d&apos;autrui sans son accord ;</li>
                    <li>le plagiat et la contrefaçon ;</li>
                    <li>le spam, la publicité non sollicitée et toute tentative de perturber le site (robots, contournement des limites, exploitation de failles).</li>
                </ul>
            </LegalSection>

            <LegalSection title="5. Signalement et modération">
                <p>
                    Tout contenu illicite ou contraire à ces conditions peut être signalé à <ContactLink /> (adresse de la
                    page, passage en cause, motif). L&apos;éditeur peut retirer un tel contenu et, en cas de manquement grave
                    ou répété, suspendre ou supprimer le compte concerné. L&apos;auteur est informé des motifs de la décision
                    et peut la contester à la même adresse.
                </p>
            </LegalSection>

            <LegalSection title="6. Responsabilité">
                <p>
                    Les histoires sont publiées sous la seule responsabilité de leurs auteurs. Taleway les héberge et agit
                    promptement pour retirer un contenu manifestement illicite dès qu&apos;il en a connaissance. Le service est
                    fourni en l&apos;état : garde une copie de tes textes importants.
                </p>
            </LegalSection>

            <LegalSection title="7. Données personnelles">
                <p>
                    Le traitement de tes données est décrit dans la <LegalLink href="/privacy">politique de
                    confidentialité</LegalLink>.
                </p>
            </LegalSection>

            <LegalSection title="8. Modification des conditions">
                <p>
                    Ces conditions peuvent évoluer. En cas de changement important, tu en seras informé sur le site ou par
                    e-mail avant son entrée en vigueur ; continuer à utiliser Taleway vaut acceptation des nouvelles
                    conditions.
                </p>
            </LegalSection>

            <LegalSection title="9. Droit applicable et contact">
                <p>
                    Ces conditions sont soumises au droit français. En cas de litige, une solution amiable est recherchée en
                    priorité ; à défaut, les tribunaux français sont compétents, dans le respect des règles protectrices du
                    consommateur. Pour toute question : <ContactLink />.
                </p>
            </LegalSection>
        </LegalPage>
    )
}
