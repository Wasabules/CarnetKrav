import { contactAtteint, mentonRentre, premierPied, talonLeve } from '../regles'
import type { ActorTrack, Appui, Clip, Contact, Pose, Variante } from '../types'
import { chaine } from '../sample'
import {
  avecRoll,
  type Ctx,
  decaler,
  elan,
  FACE,
  img,
  partenaire,
  PARTENAIRE_Z,
  pasAvant,
  passage,
  pivot,
  POING,
  porteur,
  pose,
  pratiquant,
  PROTECTION,
  proteger,
  reglesProtection,
  texteDepart,
  texteRetour,
  variante,
} from './outils'

/** « Sur place, en avançant et en reculant » (programme FEKM, ceinture jaune). */
const DEPLACEMENT: Variante = {
  id: 'deplacement',
  label: 'Déplacement',
  options: [
    { id: 'place', label: 'Sur place', titre: 'Le pied arrière garde sa place : il pousse dans le sol pour lancer le coup.' },
    { id: 'avance', label: 'En avançant', titre: 'Pour gagner en portée : le pied avant part le premier et tire le corps, le poing arrive avec lui, puis le pied arrière suit de la même distance.' },
    { id: 'recule', label: 'En reculant', titre: 'Face à quelqu’un qui avance : le pied arrière recule le premier, le poing part en même temps et arrête l’autre, puis le pied avant suit.' },
  ],
}

/** Longueur d'un pas en garde (m). */
const PAS = 0.22

/** Cible des pattes d'ours, exprimée dans le repère du partenaire. */
const patte = (court: number) => porteur({ R: { pos: [-0.05, 1.47, 0.34 + 0.8 * court], pad: FACE, elbow: [0.5, -1, 0] } })

export function directAvant(c: Ctx): Clip {
  const g = c.garde
  const mode = variante(c, DEPLACEMENT) as 'place' | 'avance' | 'recule'
  const { retard, court, bras } = elan(c)
  const passive = c.cfg.depart === 'passive'
  // (avancer de 60 cm depuis une position neutre demande plus de temps)
  const T = img(0.45 + retard + (mode === 'place' ? 0 : mode === 'avance' && passive ? 0.2 : 0.1)) // impact
  const fin = img(T + (mode === 'place' ? 0.8 : 1))
  const active = c.cfg.depart === 'active'

  // où l'on finit : un pas plus loin, ou un pas en arrière. Debout, pieds à la même hauteur, reculer
  // d'un pas suffit à se mettre en garde : le pied avant ne bouge pas.
  const dz = mode === 'avance' ? (active ? PAS : 0.14) : mode === 'recule' ? (passive ? c.depart.footL.pos[2] - g.footL.pos[2] : -PAS) : 0
  const dx = mode === 'recule' && passive ? c.depart.footL.pos[0] - g.footL.pos[0] : 0
  const fini = dz ? decaler(g, dx, dz) : g
  // à l'impact, le corps n'a pas fini son pas
  const corps = mode === 'avance' ? 0.8 : mode === 'recule' ? 0.62 : 0

  const frappe = pose(g, {
    hips: { pos: [0.0, 0.87, 0.06], yaw: -40 },
    // le buste se penche un peu derrière le coup, épaule avant contre le menton
    chest: { yaw: -46, pitch: mode === 'recule' ? 8 : 11 },
    head: { yaw: 33, pitch: 10 },
    // pronation : ligne des jointures horizontale, paume vers le sol
    handL: { pos: [0.06, 1.46, 0.8], roll: 62, elbow: [0.7, -1, 0], ...POING },
    footL: pivot(g.footL, -18, 0),
    footR: pivot(g.footR, -34, 22),
  })
  const impact = proteger(
    mode === 'place'
      ? frappe
      : {
          ...decaler(frappe, dx * corps, dz * corps),
          footL: mode === 'avance' ? decaler(frappe, dx, dz).footL : pivot(c.depart.footL, -18, 0),
          footR: mode === 'avance' ? pivot(c.depart.footR, -34, 26) : decaler(frappe, dx, dz).footR,
        },
    c,
    'R',
  )
  const touche: Contact = {
    id: 'impact',
    t: T,
    type: 'frappe',
    de: { acteur: 'pratiquant', surface: 'phalangesL' },
    sur: { acteur: 'partenaire', repere: 'patteR' },
    recul: { acteur: 'partenaire', membre: 'handR', amplitude: 0.05 },
  }

  const suite: Appui[] = [{ t: img(T + 0.36), pied: g.footL }]
  const appuis: ActorTrack['appuis'] =
    mode === 'place'
      ? { footL: pasAvant(c, img(T - 0.32), img(T - 0.02), g.footL, suite) }
      : mode === 'avance'
        ? {
            footL: [{ t: 0, pied: c.depart.footL }, { t: img(T - (passive ? 0.36 : 0.3)), pied: c.depart.footL }, { t: img(T - 0.02), pied: impact.footL }, { t: img(T + 0.36), pied: fini.footL }],
            footR: [{ t: 0, pied: c.depart.footR }, { t: img(T - 0.24), pied: c.depart.footR }, { t: T, pied: impact.footR }, { t: img(T + 0.08), pied: impact.footR }, { t: img(T + 0.36), pied: fini.footR }],
          }
        : {
            footR: [{ t: 0, pied: c.depart.footR }, { t: img(T - 0.32), pied: c.depart.footR }, { t: img(T - 0.03), pied: impact.footR }, { t: img(T + 0.36), pied: fini.footR }],
            footL: [{ t: 0, pied: c.depart.footL }, { t: img(T - 0.2), pied: c.depart.footL }, { t: T, pied: impact.footL }, { t: img(T + 0.1), pied: impact.footL }, { t: img(T + 0.38), pied: fini.footL }],
          }

  return {
    id: 'direct-avant',
    titre: 'Direct du bras avant (jab)',
    duree: fin,
    reglages: ['depart', 'hauteur'],
    variantes: [DEPLACEMENT, PROTECTION],
    acteurs: [
      pratiquant(
        [
          { t: 0, pose: c.depart },
          { t: 0.25, pose: c.depart },
          // le corps part, le poing suit et passe devant : il arrive à pleine vitesse
          { t: img(T - 0.1), pose: proteger(avecRoll(chaine(c.depart, impact, { pieds: 0.5, bassin: 0.5, buste: 0.35, bras }), 'handL', 5), c, 'R', 0.85) },
          { t: T, pose: impact },
          { t: img(T + 0.05), pose: impact },
          ...passage(T + 0.22, impact, fini, 0.5, c, 'R'),
          { t: img(T + 0.36), pose: fini },
          { t: fin, pose: fini },
        ],
        appuis,
      ),
      mode === 'recule' ? quiAvance(court, T, fin, dz * corps) : partenaire(patte(court), fin, PARTENAIRE_Z + dz * corps - (mode === 'avance' ? 0.04 : 0)),
    ],
    etapes: [
      texteDepart(c),
      {
        t: img(T - (mode === 'place' ? 0.12 : 0.24)),
        titre: mode === 'place' ? 'Départ' : mode === 'avance' ? 'Le pied avant tire' : 'Le pied arrière recule',
        texte:
          mode === 'place'
            ? 'Le poing avant part en premier, en ligne droite, sans armer. Le pied arrière pousse dans le sol (talon qui se lève) pour lancer le corps vers l’avant.'
            : mode === 'avance'
              ? 'Le pied avant avance le premier et tire le corps : c’est lui qui donne la portée. Le poing part en même temps, en ligne droite, sans armer.'
              : 'L’autre avance : le pied arrière recule le premier pour garder la distance, et le poing part en même temps, en ligne droite.',
      },
      {
        t: T,
        titre: 'Impact',
        texte: `La hanche et l’épaule avant ont tourné vers la cible pour allonger le coup, le buste se penche un peu derrière. Bras presque tendu, paume vers le sol, menton derrière l’épaule avant ; l’autre main protège la tête.${
          mode === 'avance' ? ' Le poing arrive avec le pied avant.' : mode === 'recule' ? ' Le poing l’arrête pendant qu’on recule.' : ''
        }`,
      },
      ...(mode === 'place'
        ? []
        : [
            {
              t: img(T + 0.14),
              titre: mode === 'avance' ? 'Le pied arrière suit' : 'Le pied avant suit',
              texte: `Il se déplace de la même distance : on retrouve la même garde, sans croiser ni rapprocher les pieds${mode === 'recule' && passive ? ' (ici il est déjà en place)' : ''}.`,
            },
          ]),
      texteRetour(c, img(T + (mode === 'place' ? 0.2 : 0.34)), 'Le poing revient en garde par le même chemin, aussi vite qu’il est parti.'),
    ],
    traces: [{ acteur: 'pratiquant', membre: 'handL' }],
    contacts: [touche],
    regles: [
      contactAtteint(touche, 'Le poing arrive sur la patte, avec les premières phalanges'),
      mentonRentre('pratiquant', T - 0.02, T + 0.18),
      ...reglesProtection(c, 'R', T - 0.03, T + 0.12),
      ...(mode === 'recule' ? [] : [talonLeve('pratiquant', 'R', 15, T - 0.02, T + 0.06, 'Le pied arrière pousse : talon levé')]),
      ...(mode === 'place' ? [] : [premierPied('pratiquant', mode === 'avance' ? 'L' : 'R', T + 0.4, T + 0.5)]),
    ],
  }
}

/** Partenaire qui avance d'un pas vers nous, pied avant d'abord ; il s'arrête sur le poing. */
function quiAvance(court: number, T: number, fin: number, recul: number): ActorTrack {
  const p0 = patte(court)
  const p1 = decaler(p0, 0, PAS)
  const arrive: Pose = { ...decaler(p0, 0, PAS * 0.8), footL: p1.footL, footR: p0.footR }
  const a = partenaire(p0, fin, PARTENAIRE_Z + recul + PAS * 0.8)
  return {
    ...a,
    keys: [
      { t: 0, pose: p0 },
      { t: img(T - 0.38), pose: p0 },
      { t: T, pose: arrive },
      { t: img(T + 0.34), pose: p1 },
      { t: fin, pose: p1 },
    ],
    appuis: {
      footL: [{ t: 0, pied: p0.footL }, { t: img(T - 0.36), pied: p0.footL }, { t: img(T - 0.06), pied: p1.footL }, { t: fin, pied: p1.footL }],
      footR: [{ t: 0, pied: p0.footR }, { t: img(T + 0.04), pied: p0.footR }, { t: img(T + 0.32), pied: p1.footR }, { t: fin, pied: p1.footR }],
    },
  }
}
