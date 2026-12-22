import { RAYON } from '../corps'
import { pied } from '../gardes'
import { etatObjet, orienterObjet } from '../objets'
import { distancePointSegment, regle, resteLoin } from '../regles'
import type { ActorTrack, FootPose, Objet, Pose } from '../types'
import { POING, type Ctx } from './outils'

/*
 * Commun aux défenses contre bâton : l'attaquant droitier et son bâton, et la distance de départ.
 */

export const ID_BATON = 'baton'
export const BATON: Objet = { id: ID_BATON, type: 'baton', porteurs: [{ t: 0, acteur: 'attaquant', main: 'R' }] }

/**
 * Debout, surpris, on ne traverse pas un mètre en un bond : l'attaquant est alors plus près au
 * départ (distance de discussion). Renvoie ce rapprochement (m) et l'instant où l'on réagit (s).
 */
export function surprise(c: Ctx): { pres: number; reaction: number } {
  switch (c.cfg.depart) {
    case 'passive':
      return { pres: 0.2, reaction: 0.36 }
    case 'semi-passive':
      return { pres: 0.03, reaction: 0.4 }
    default:
      return { pres: 0, reaction: 0.42 }
  }
}

/** Appuis de l'attaquant (repère de l'attaquant), avant du pied au sol. */
export const PIEDS_ATTAQUANT = {
  gauche: pied(0.15, 0.17, 4),
  droit: pied(-0.17, -0.12, -28, 8),
} satisfies Record<string, FootPose>

/** Attaquant prêt, bâton bas dans la main droite. */
export function attaquantPret(): Pose {
  return orienterObjet(
    {
      hips: { pos: [0, 0.91, 0], yaw: -14 },
      chest: { yaw: -12, pitch: 4 },
      head: { yaw: 11, pitch: 6 },
      handL: { pos: [0.22, 1.26, 0.38], roll: 10, elbow: [0.3, -1, 0], main: 'ouverte' },
      handR: { pos: [-0.27, 1.02, 0.2], elbow: [0.4, -1, -0.2], ...POING },
      footL: PIEDS_ATTAQUANT.gauche,
      footR: PIEDS_ATTAQUANT.droit,
    },
    'handR',
    [0.1, 0.5, 1],
  )
}

export function pisteAttaquant(z: number, keys: ActorTrack['keys'], appuis: ActorTrack['appuis']): ActorTrack {
  return { id: 'attaquant', label: 'Attaquant (bâton)', role: 'partenaire', placement: { pos: [0, 0, z], yaw: 180 }, keys, appuis }
}

export const batonLoinDeLaTete = (de: number, a: number) =>
  resteLoin(
    'baton-tete',
    'Le bâton ne touche pas la tête',
    de,
    a,
    (x) => {
      const sc = x.scene(x.t)
      const e = etatObjet(BATON, sc, x.t)!
      return distancePointSegment(sc.get('pratiquant')!.monde.head, e.dangereux.a, e.dangereux.b) - RAYON.tete
    },
    0.04,
  )

/** Distance entre les deux bassins : on rentre vraiment dans l'attaquant. */
export const onRentre = (texte: string, de: number, a: number, max: number) =>
  regle('bond', texte, de, a, (x) => {
    const sc = x.scene(x.t)
    const d = sc.get('pratiquant')!.monde.hips.distanceTo(sc.get('attaquant')!.monde.hips)
    return { ok: d <= max, detail: `à ${Math.round(d * 100)} cm de lui, bassin à bassin` }
  })
