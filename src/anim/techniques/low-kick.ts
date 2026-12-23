import { anglesJambe } from '../corps'
import { contactAtteint, mentonRentre, pivotPied, regle, rotationHanches } from '../regles'
import { mixPose } from '../sample'
import type { ActorTrack, Clip, Contact, FootPose, Pose } from '../types'
import { type Ctx, decaler, img, passage, pied, pivot, PIVOT, POING, pose, pratiquant, PROTECTION, proteger, reglesProtection, texteDepart, texteRetour } from './outils'

/*
 * Low kick de la jambe arrière, sur l'extérieur de la cuisse avant.
 *
 * Principes demandés par l'utilisateur : fluide, tout le bassin engagé, léger pivot puis pied
 * d'appui qui tourne, jamais d'« aile de pigeon » (compris ici comme : le genou s'ouvre sur le côté
 * avant que la hanche ne tourne ; à faire valider). Les étapes suivent les descriptions de la boxe
 * thaïe citées dans la fiche : pas en biais, appui qui pivote, hanche avant la jambe, bas du tibia.
 */

const PARTENAIRE = 1.36

/** Partenaire en garde, sans patte : il encaisse sur la cuisse avant, jambe souple. */
function encaisseur(): Pose {
  return {
    hips: { pos: [0, 0.89, 0.02], yaw: -14 },
    chest: { yaw: -10, pitch: 6 },
    head: { yaw: 8, pitch: 8 },
    handL: { pos: [0.13, 1.42, 0.36], roll: 0, elbow: [0.2, -1, 0.3], ...POING },
    handR: { pos: [-0.09, 1.42, 0.27], roll: 25, elbow: [0.3, -1, 0.3], ...POING },
    footL: pied(0.13, 0.27, 4),
    footR: pied(-0.15, -0.1, -28, 8),
  }
}

export function lowKick(c: Ctx): Clip {
  const g = c.garde
  const passive = c.cfg.depart === 'passive'
  const retard = { passive: 0.5, 'semi-passive': 0.1, active: 0 }[c.cfg.depart]
  const T = img(1.07 + retard) // impact
  const P = img(T - 0.59) // le pied avant est posé
  const fin = img(T + 1.1)

  // pas en biais : le pied avant se pose devant et vers l'extérieur, déjà un peu ouvert
  const pose1 = pied(0.18, 0.46, 24)
  const appui = pivot(pose1, 84, 6)
  const pas = proteger(
    pose(g, {
      hips: { pos: [0.14, 0.915, 0.27], yaw: -10, pitch: 9 },
      chest: { yaw: -4, pitch: 9 },
      head: { yaw: 2, pitch: 10 },
      // la main droite quitte déjà la garde, coude bas : elle va descendre en balancier
      handR: { pos: [-0.05, 1.33, 0.5], roll: 25, elbow: [0.3, -1, 0.1], ...POING },
      footL: pose1,
    }),
    c,
    'L',
    0.5,
  )
  const montee = pose(mixPose(c.depart, pas, 0.4), {
    handL: { pos: [0.1, 1.2, 0.16], roll: 0, elbow: [0.3, -1, -0.2], main: 'ouverte' },
    handR: { pos: [-0.2, 1.16, 0.18], roll: 10, elbow: [0.4, -1, -0.3], main: 'ouverte' },
  })
  // la hanche tourne d'abord ; le genou monte devant, la jambe reste pliée et suit
  const arme = proteger(
    pose(g, {
      hips: { pos: [0.165, 0.925, 0.36], yaw: 24, pitch: 6, roll: -6 },
      chest: { yaw: 24, pitch: 9, roll: -2 },
      head: { yaw: -20, pitch: 10 },
      handR: { pos: [-0.16, 1.16, 0.56], roll: 15, elbow: [0.25, -1, -0.3], ...POING },
      footL: appui,
    }),
    c,
    'L',
  )
  // toute la hanche passe : le tibia arrive presque à plat sur la cuisse, le bras droit descend en balancier
  const impact = proteger(
    pose(g, {
      hips: { pos: [0.1, 0.94, 0.4], yaw: 56, pitch: 6, roll: -22 },
      chest: { yaw: 58, pitch: 10, roll: -6 },
      head: { yaw: -50, pitch: 10 },
      handR: { pos: [-0.22, 0.98, 0.45], roll: 5, elbow: [0.35, -1, -0.6], ...POING },
      footL: appui,
    }),
    c,
    'L',
  )
  // la jambe revient par le même chemin : genou plié, puis pied reposé derrière
  const retour = proteger(pose(mixPose(impact, pas, 0.6), { hips: { pos: [0.09, 0.91, 0.34], yaw: 22, pitch: 6, roll: -5 }, handR: { pos: [-0.14, 1.2, 0.5], roll: 15, elbow: [0.6, -1, -0.1], ...POING } }), c, 'L', 0.95)
  // (en garde, mais encore un pas devant : les mains avancent avec le corps)
  const repose = pose(decaler(g, 0.04, 0.2), { hips: { pos: [0.03, 0.89, 0.2], yaw: -14, pitch: 3 }, chest: { yaw: -14, pitch: 8 }, footL: pivot(pose1, 0, 0), footR: g.footR })

  const touche: Contact = {
    id: 'impact',
    t: T,
    type: 'frappe',
    de: { acteur: 'pratiquant', surface: 'tibiaR' },
    sur: { acteur: 'partenaire', repere: 'cuisseL' },
    tolerance: 0.02,
    approche: 0.16,
    retrait: 0.16,
  }

  const enLair = (x: number, y: number, z: number, yaw: number, pointe = 35): FootPose => ({ pos: [x, y, z], yaw, pitch: 30, pointe })
  const p0 = encaisseur()
  // la cuisse est chassée : le genou plie et le poids passe sur l'autre jambe
  const plie = pose(p0, { hips: { pos: [-0.05, 0.84, -0.02], yaw: -20, pitch: 6, roll: 4 }, chest: { yaw: -12, pitch: 12, roll: 3 }, head: { yaw: 8, pitch: 10 } })
  const partenaire: ActorTrack = {
    id: 'partenaire',
    label: 'Partenaire',
    role: 'partenaire',
    placement: { pos: [0, 0, PARTENAIRE], yaw: 180 },
    keys: [
      { t: 0, pose: p0 },
      { t: T, pose: p0 },
      { t: img(T + 0.2), pose: plie },
      { t: img(T + 0.34), pose: plie },
      { t: img(T + 0.75), pose: p0 },
      { t: fin, pose: p0 },
    ],
  }

  return {
    id: 'low-kick',
    titre: 'Coup de pied circulaire bas (low kick)',
    duree: fin,
    reglages: ['depart', 'hauteur'],
    variantes: [PROTECTION],
    acteurs: [
      pratiquant(
        [
          { t: 0, pose: c.depart },
          { t: 0.22, pose: c.depart },
          // debout, mains basses : elles montent devant le corps, pas le long des côtes
          ...(passive ? [{ t: 0.56, pose: montee }] : []),
          { t: img(P + 0.02), pose: pas },
          { t: img(T - 0.19), pose: arme },
          { t: T, pose: impact },
          { t: img(T + 0.03), pose: impact },
          { t: img(T + 0.26), pose: retour },
          ...passage(T + 0.42, retour, repose, 0.5, c, 'L'),
          { t: img(T + 0.56), pose: repose },
          { t: img(T + 0.86), pose: g },
          { t: fin, pose: g },
        ],
        {
          footL: [
            { t: 0, pied: c.depart.footL },
            { t: passive ? 0.44 : 0.22, pied: c.depart.footL },
            { t: P, pied: pose1 },
            { t: img(P + 0.12), pied: pose1 },
            { t: img(T - 0.02), pied: appui },
            { t: img(T + 0.1), pied: appui },
            { t: img(T + 0.48), pied: pivot(pose1, 0, 0) },
            { t: img(T + 0.58), pied: pivot(pose1, 0, 0) },
            { t: img(T + 0.84), pied: g.footL },
            { t: fin, pied: g.footL },
          ],
          footR: [
            { t: 0, pied: c.depart.footR },
            { t: img(P - 0.08), pied: c.depart.footR },
            { t: img(P + 0.07), pied: pivot(c.depart.footR, -10, 30) },
            { t: img(T - 0.19), pied: enLair(-0.2, 0.4, 0.42, 40), enLair: true },
            { t: T, pied: enLair(-0.26, 0.58, 1.24, 80), enLair: true },
            { t: img(T + 0.24), pied: enLair(-0.24, 0.36, 0.42, 45), enLair: true },
            { t: img(T + 0.5), pied: pivot(g.footR, -12, 20) },
            { t: img(T + 0.84), pied: g.footR },
            { t: fin, pied: g.footR },
          ],
        },
      ),
      partenaire,
    ],
    etapes: [
      texteDepart(c),
      { t: 0.24, titre: 'Pas en biais', texte: 'Le pied avant se pose devant et vers l’extérieur, déjà un peu ouvert : on sort de l’axe et on libère la hanche.' },
      { t: img(T - 0.4), titre: 'La hanche d’abord', texte: 'Le pied d’appui pivote et tout le bassin tourne. Le genou monte devant et suit la hanche : il ne s’ouvre pas sur le côté.' },
      { t: T, titre: 'Impact', texte: 'Le bas du tibia frappe l’extérieur de la cuisse. Talon d’appui tourné vers la cible, bras du côté qui frappe en balancier, main opposée devant la tête.' },
      texteRetour(c, img(T + 0.2), 'La jambe revient pliée, par le même chemin ; le pied se repose derrière, puis on ressort.'),
    ],
    traces: [
      { acteur: 'pratiquant', membre: 'footR' },
      { acteur: 'pratiquant', membre: 'footL', couleur: PIVOT },
    ],
    contacts: [touche],
    regles: [
      contactAtteint(touche, 'Le bas du tibia frappe l’extérieur de la cuisse'),
      regle('hanche-avant-genou', 'La hanche tourne avant que le genou s’ouvre', P + 0.1, T, (x) => {
        const j = x.scene(x.t).get('pratiquant')!
        const ouvert = anglesJambe(j.local, 'R').hancheEcartR
        const tourne = (j.pose.hips.yaw ?? 0) - (g.hips.yaw ?? 0)
        return { ok: ouvert < 25 || tourne > 50, detail: `genou ouvert de ${Math.round(ouvert)}°, bassin tourné de ${Math.round(tourne)}°` }
      }),
      pivotPied('pratiquant', 'L', 70, g.footL.yaw ?? 0, T - 0.01, T + 0.06, 'Pied d’appui pivoté, talon vers la cible'),
      rotationHanches('pratiquant', 75, g.hips.yaw ?? 0, T - 0.01, T + 0.04, 'Tout le bassin est engagé'),
      ...reglesProtection(c, 'L', T - 0.1, T + 0.12),
      mentonRentre('pratiquant', T - 0.1, T + 0.3),
    ],
  }
}
