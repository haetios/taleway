import type { Block, ChoiceEdge, RouteEdge, StoryGraph } from "./format"

/**
 * LAB — histoire de démonstration « Le phare de Kerros » : tous les types de nœuds et d'arêtes,
 * une boucle (la remise), un choix unique, des choix masqués / verrouillés, des effets, un aiguillage.
 */

const text = (id: string, value: string): Block => ({ id, type: 'text', text: value })

function choice(
    id: string, source: string, target: string, label: string, order: number,
    options: Partial<ChoiceEdge['data']> = {},
): ChoiceEdge {
    return {
        id, type: 'choice', source, target,
        data: { label, order, conditions: [], whenUnmet: 'locked', once: false, effects: [], ...options },
    }
}

function route(id: string, source: string, target: string, order: number, options: Partial<RouteEdge['data']> = {}): RouteEdge {
    return { id, type: 'route', source, target, data: { order, conditions: [], default: false, ...options } }
}

const RAW_STORY: StoryGraph = {
    version: 1,
    title: 'Le phare de Kerros',
    blurb: "Le phare de l'île de Kerros s'est éteint une nuit de tempête. Le ferry ne repartira pas avant l'aube.",
    variables: [
        { id: 'v-courage', name: 'courage', type: 'number', initial: 0, visible: true },
        { id: 'v-lanterne', name: 'lanterne', type: 'boolean', initial: false, visible: true },
        { id: 'v-huile', name: 'huile', type: 'number', initial: 0, visible: true },
        { id: 'v-nom', name: 'nom', type: 'text', initial: 'Alex', visible: false },
    ],
    nodes: [
        { id: 'start', type: 'start', position: { x: 0, y: 250 }, data: {} },
        {
            id: 'p-prologue', type: 'page', position: { x: 260, y: 214 },
            data: {
                title: 'Prologue',
                showTitle: true,
                blocks: [
                    text('b1', "Le ferry te dépose sur le quai de Kerros à la tombée du jour. Le capitaine ne coupe même pas le moteur."),
                    text('b2', "« Demain matin, {{nom}}. Pas avant. » Puis il disparaît dans la brume."),
                ],
            },
        },
        {
            id: 'p-tempete', type: 'page', position: { x: 560, y: 214 },
            data: {
                title: 'La tempête',
                showTitle: false,
                blocks: [
                    text('b3', "Le vent se lève d'un coup. Les vagues montent à l'assaut de la digue."),
                    { id: 'b4', type: 'image', src: '', alt: 'Le phare éteint sous la pluie' },
                    text('b5', "Au loin, le phare est éteint. Sans lui, le ferry ne retrouvera jamais le port."),
                ],
            },
        },
        {
            id: 'p-porte', type: 'page', position: { x: 860, y: 40 },
            data: { title: 'La porte du phare', showTitle: false, blocks: [text('b6', "Une porte en chêne, entrouverte, grince au rythme des rafales. À côté, une remise au toit effondré.")] },
        },
        {
            id: 'p-sentier', type: 'page', position: { x: 860, y: 400 },
            data: { title: 'Le sentier des falaises', showTitle: false, blocks: [text('b7', "Le chemin longe le vide. Une trappe rouillée affleure dans l'herbe mouillée.")] },
        },
        {
            id: 'p-remise', type: 'page', position: { x: 1160, y: -160 },
            data: { title: 'La remise', showTitle: false, blocks: [text('b8', "Sous les tuiles tombées, une vieille lanterne et un bidon d'huile à moitié plein.")] },
        },
        {
            id: 'p-escalier', type: 'page', position: { x: 1160, y: 100 },
            data: { title: "L'escalier en colimaçon", showTitle: false, blocks: [text('b9', "Deux cent douze marches. Tu les comptes pour ne pas penser. Courage : {{courage}}. (Les {accolades simples} restent du texte.)")] },
        },
        {
            id: 'p-cave', type: 'page', position: { x: 1160, y: 420 },
            data: { title: 'La cave inondée', showTitle: false, blocks: [text('b10', "L'eau glacée monte jusqu'aux genoux. Tout au fond, un puits remonte vers la lumière… s'il y en avait.")] },
        },
        {
            id: 'p-gardien', type: 'page', position: { x: 1460, y: 150 },
            data: { title: 'Le gardien', showTitle: false, blocks: [text('b11', "Un vieil homme t'attend en haut, assis près de la lentille. « Tu n'aurais pas dû venir. »")] },
        },
        { id: 'r-confiance', type: 'router', position: { x: 1780, y: 186 }, data: { title: 'Le gardien te fait-il confiance ?' } },
        {
            id: 'e-lumiere', type: 'end', position: { x: 2080, y: 40 },
            data: { title: 'La lumière revient', kind: 'victory', blocks: [text('b12', "Le faisceau balaie la mer. À l'aube, le ferry rentre au port.")] },
        },
        {
            id: 'e-gardien', type: 'end', position: { x: 2080, y: 300 },
            data: { title: 'Le gardien reprend la lanterne', kind: 'neutral', blocks: [text('b13', "« Je m'en occupe. » Il te raccompagne à la porte, sans un mot de plus.")] },
        },
        {
            id: 'e-secret', type: 'end', position: { x: 1780, y: -120 },
            data: { title: 'Le secret de Kerros', kind: 'secret', blocks: [text('b14', "Le gardien sourit enfin. « Il y a cent ans, c'est moi qui ai éteint le phare. »")] },
        },
        {
            id: 'e-naufrage', type: 'end', position: { x: 1780, y: 470 },
            data: { title: 'Naufrage', kind: 'defeat', blocks: [text('b15', "La mer t'emporte avec le secret de Kerros.")] },
        },
        { id: 'n-idee', type: 'note', position: { x: 1460, y: -150 }, data: { text: "Idée : une fin où le gardien est un fantôme ? Vérifier le rythme de l'escalier." } },
    ],
    edges: [
        { id: 'x-start', type: 'next', source: 'start', target: 'p-prologue' },
        choice('c-quai', 'p-prologue', 'p-tempete', 'Quitter le quai', 1),
        choice('c-porte', 'p-tempete', 'p-porte', 'Frapper à la porte du phare', 1),
        choice('c-falaises', 'p-tempete', 'p-sentier', 'Longer les falaises', 2, {
            effects: [{ var: 'v-courage', op: '+=', value: 1 }],
        }),
        choice('c-escalier', 'p-porte', 'p-escalier', "Monter l'escalier", 1, {
            effects: [{ var: 'v-courage', op: '+=', value: 1 }],
        }),
        choice('c-remise', 'p-porte', 'p-remise', 'Fouiller la remise', 2, { once: true }),
        choice('c-prendre', 'p-remise', 'p-porte', 'Prendre la lanterne et le bidon', 1, {
            effects: [{ var: 'v-lanterne', op: '=', value: true }, { var: 'v-huile', op: '+=', value: 2 }],
        }),
        choice('c-trappe', 'p-sentier', 'p-cave', 'Descendre par la trappe', 1),
        choice('c-retour', 'p-sentier', 'p-porte', 'Revenir au phare', 2),
        choice('c-puits', 'p-cave', 'p-escalier', 'Remonter par le puits', 1, {
            conditions: [[{ var: 'v-lanterne', op: '==', value: true }]],
        }),
        choice('c-nager', 'p-cave', 'e-naufrage', 'Nager vers le large', 2),
        choice('c-haut', 'p-escalier', 'p-gardien', 'Pousser la porte du haut', 1),
        choice('c-rallumer', 'p-gardien', 'r-confiance', 'Rallumer le phare', 1, {
            conditions: [[{ var: 'v-huile', op: '>=', value: 2 }]],
        }),
        choice('c-secret', 'p-gardien', 'e-secret', 'Lui demander son secret', 2, {
            conditions: [[{ var: 'v-courage', op: '>=', value: 2 }]],
            whenUnmet: 'hidden',
        }),
        choice('c-fuir', 'p-gardien', 'e-naufrage', 'Fuir dans la tempête', 3),
        route('r-oui', 'r-confiance', 'e-lumiere', 1, { conditions: [[{ var: 'v-courage', op: '>=', value: 1 }]] }),
        route('r-sinon', 'r-confiance', 'e-gardien', 2, { default: true }),
    ],
    companion: null,
}

/** Positions écrites sur une grille serrée, espacées ici : de la place pour les pastilles des choix. */
export const DEMO_STORY: StoryGraph = {
    ...RAW_STORY,
    nodes: RAW_STORY.nodes.map((node) => ({ ...node, position: { x: node.position.x * 1.3, y: node.position.y * 1.2 } })),
}
