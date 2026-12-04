import type { Metadata } from "next"
import { ContactLink, LegalLink, LegalPage, LegalSection } from "@/components/legal/LegalPage"

export const metadata: Metadata = { title: "Politique de confidentialité — Taleway" }

/**
 * Politique de confidentialité (RGPD + loi Informatique et Libertés), d'après le fonctionnement réel
 * du site au 2026-12-03 : connexion par code e-mail ou OAuth (Google, Discord), profil (pseudo, bio),
 * histoires, médias téléversés (images, sons : ADR 0039), marque-pages, cookies de session uniquement,
 * compteurs anti-abus (Redis).
 * À mettre à jour à chaque nouveau traitement (paiements, statistiques, newsletter…).
 */
export default function PrivacyPage() {
    return (
        <LegalPage
            title="Politique de confidentialité"
            intro={(
                <p>
                    Taleway collecte le strict nécessaire pour te permettre de lire et d&apos;écrire des histoires. Pas de
                    publicité, pas de revente de données, pas de mesure d&apos;audience.
                </p>
            )}
        >
            <LegalSection title="1. Responsable du traitement">
                <p>
                    L&apos;éditeur du site (voir les <LegalLink href="/legal">mentions légales</LegalLink>), joignable
                    à <ContactLink />.
                </p>
            </LegalSection>

            <LegalSection title="2. Données collectées">
                <ul>
                    <li><strong>Compte</strong> : adresse e-mail (pour recevoir tes codes de connexion), pseudo, bio facultative, date d&apos;inscription.</li>
                    <li>
                        <strong>Connexion avec Google ou Discord</strong> (si tu la choisis) : l&apos;adresse e-mail et
                        l&apos;identifiant de ton compte fournis par ce service. Taleway n&apos;a accès ni à tes contacts ni à
                        tes publications.
                    </li>
                    <li><strong>Contenus</strong> : tes histoires (brouillons et publiées) et tes marque-pages (position et variables de lecture de chaque histoire commencée).</li>
                    <li>
                        <strong>Médias</strong> : les images et les sons que tu téléverses dans tes histoires, avec leur
                        nom de fichier et leur taille. Chaque fichier est accessible par un lien public impossible à
                        deviner, y compris dans un brouillon : toute personne qui obtient ce lien peut l&apos;ouvrir.
                    </li>
                    <li><strong>Données techniques</strong> : cookies de session, adresse IP et journaux techniques, utilisés pour la sécurité.</li>
                </ul>
                <p>Ton adresse e-mail n&apos;est jamais affichée publiquement. Ton pseudo, ta bio, ta date d&apos;inscription et tes histoires publiées sont visibles par tous.</p>
            </LegalSection>

            <LegalSection title="3. Pourquoi et sur quelle base">
                <ul>
                    <li>
                        <strong>Fournir le service</strong> (compte, connexion, écriture, publication, synchronisation des
                        marque-pages entre tes appareils) : exécution des <LegalLink href="/terms">conditions générales
                        d&apos;utilisation</LegalLink>.
                    </li>
                    <li>
                        <strong>Sécuriser le site et prévenir les abus</strong> (limitation du nombre de tentatives, journaux
                        techniques) : intérêt légitime de l&apos;éditeur.
                    </li>
                </ul>
                <p>Les seuls e-mails envoyés sont ceux du service (codes de connexion et de changement d&apos;adresse). Aucune newsletter sans ton accord.</p>
            </LegalSection>

            <LegalSection title="4. Destinataires et prestataires">
                <p>Tes données ne sont ni vendues ni louées. Elles sont traitées, pour le compte de l&apos;éditeur, par :</p>
                <ul>
                    <li><strong>Supabase</strong> : base de données, authentification et stockage des médias ;</li>
                    <li><strong>Vercel</strong> : hébergement du site ;</li>
                    <li><strong>Upstash</strong> : compteurs temporaires de limitation des abus ;</li>
                    <li><strong>Resend</strong> : envoi des e-mails ;</li>
                    <li><strong>Google</strong> ou <strong>Discord</strong>, uniquement si tu te connectes avec eux.</li>
                </ul>
                <p>
                    Certains de ces prestataires sont établis hors de l&apos;Union européenne, notamment aux États-Unis. Ces
                    transferts sont encadrés par les garanties prévues par le RGPD (clauses contractuelles types de la
                    Commission européenne ou Data Privacy Framework).
                </p>
            </LegalSection>

            <LegalSection title="5. Durées de conservation">
                <ul>
                    <li><strong>Compte, histoires, médias et marque-pages</strong> : tant que ton compte existe. Sa suppression efface immédiatement ton compte, ton profil, tes histoires, leurs médias et tes marque-pages.</li>
                    <li><strong>Médias</strong> : supprimer un média depuis le studio efface aussitôt le fichier.</li>
                    <li><strong>Codes de connexion</strong> : 1 heure au plus.</li>
                    <li><strong>Compteurs anti-abus</strong> : de quelques minutes à quelques heures.</li>
                    <li><strong>Journaux techniques et sauvegardes des prestataires</strong> : durée limitée, selon leur cycle de rotation.</li>
                </ul>
            </LegalSection>

            <LegalSection title="6. Cookies">
                <p>
                    Taleway n&apos;utilise que des cookies strictement nécessaires : le cookie de session qui te garde
                    connecté et, pendant une connexion avec Google ou Discord, un cookie temporaire de sécurité. Ils sont
                    exemptés de consentement (article 82 de la loi Informatique et Libertés) : c&apos;est pourquoi aucun
                    bandeau ne s&apos;affiche. Aucun cookie publicitaire ni de mesure d&apos;audience.
                </p>
            </LegalSection>

            <LegalSection title="7. Tes droits">
                <p>
                    Tu disposes d&apos;un droit d&apos;accès, de rectification, d&apos;effacement, de limitation, de portabilité
                    et d&apos;opposition sur tes données, ainsi que du droit de définir des directives sur leur sort après ton
                    décès.
                </p>
                <ul>
                    <li>
                        Depuis tes <LegalLink href="/settings">paramètres</LegalLink> : modifier ton pseudo, ta bio et ton
                        adresse e-mail, ou supprimer ton compte.
                    </li>
                    <li>Pour toute autre demande : <ContactLink /> (réponse sous un mois).</li>
                </ul>
                <p>
                    Si tu estimes que tes droits ne sont pas respectés, tu peux adresser une réclamation à la CNIL
                    (<LegalLink href="https://www.cnil.fr">cnil.fr</LegalLink>).
                </p>
            </LegalSection>

            <LegalSection title="8. Mineurs">
                <p>
                    L&apos;inscription est ouverte dès 15 ans. En dessous, l&apos;accord d&apos;un titulaire de l&apos;autorité
                    parentale est requis (article 45 de la loi Informatique et Libertés).
                </p>
            </LegalSection>

            <LegalSection title="9. Modifications">
                <p>
                    Cette politique évoluera avec le site (par exemple à l&apos;arrivée des histoires payantes). En cas de
                    changement important, tu en seras informé sur le site ou par e-mail.
                </p>
            </LegalSection>
        </LegalPage>
    )
}
