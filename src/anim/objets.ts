import { Quaternion, Vector3 } from 'three'
import { solvePose, v } from './skeleton'
import type { Scene } from './scene'
import type { Objet, Pose, Vec3 } from './types'

/*
 * Objets tenus en main : bâton, couteau, pistolet (d'entraînement).
 *
 * L'objet est fixé dans le repère du poing (voir skeleton.ts) : y = axe pouce (le bâton
 * traverse le poing de l'auriculaire vers le pouce), z = vers l'avant de la main.
 * Il suit donc la rotation de l'avant-bras (pronation / supination) et du poignet.
 */

export const DIMENSIONS = {
  /** Bâton de 60 cm, tenu à 6 cm de son extrémité. */
  baton: { longueur: 0.6, rayon: 0.016, prise: 0.06 },
  /** Couteau : manche dans le poing, lame côté pouce (prise « marteau »). */
  couteau: { manche: 0.11, lame: 0.13, rayon: 0.012 },
  /** Pistolet : poignée dans le poing, canon dans l'axe de la main, au-dessus du pouce. */
  pistolet: { canon: 0.17, hauteur: 0.06, rayon: 0.02 },
} as const

/** Centre du poing dans le repère de la main. */
const CENTRE_POING = new Vector3(0, 0, 0.055)

export interface EtatObjet {
  objet: Objet
  porteur: { acteur: string; main: 'L' | 'R' }
  /** Centre du poing et orientation de la main qui tient l'objet (repère de la scène). */
  centre: Vector3
  q: Quaternion
  /** Extrémité arrière (pommeau du bâton, bout du manche, arrière de la culasse). */
  base: Vector3
  /** Extrémité dangereuse : bout du bâton, pointe de la lame, bouche du canon. */
  pointe: Vector3
  /** Rayon du volume utilisé par les contrôles. */
  rayon: number
  /**
   * Partie qui blesse : le bâton au-delà du pouce (le bout qui dépasse de l'auriculaire ne
   * frappe pas dans un coup circulaire), la lame du couteau, le pistolet entier.
   */
  dangereux: { a: Vector3; b: Vector3 }
}

/** Qui tient l'objet à l'instant `t` (dernier changement de main avant `t`). */
export function porteurA(o: Objet, t: number): Objet['porteurs'][number] {
  let p = o.porteurs[0]
  for (const x of o.porteurs) if (x.t <= t + 1e-9) p = x
  return p
}

export function etatObjet(o: Objet, sc: Scene, t: number): EtatObjet | undefined {
  const p = porteurA(o, t)
  const a = sc.get(p.acteur)
  if (!a) return undefined
  const j = a.monde
  const q = (p.main === 'L' ? j.qFistL : j.qFistR).clone()
  const centre = (p.main === 'L' ? j.wristL : j.wristR).clone().add(CENTRE_POING.clone().applyQuaternion(q))
  const y = new Vector3(0, 1, 0).applyQuaternion(q)
  const z = new Vector3(0, 0, 1).applyQuaternion(q)
  const porteur = { acteur: p.acteur, main: p.main }
  switch (o.type) {
    case 'baton': {
      const d = DIMENSIONS.baton
      const prise = p.prise ?? d.prise
      const pointe = centre.clone().addScaledVector(y, d.longueur - prise)
      return {
        objet: o,
        porteur,
        centre,
        q,
        base: centre.clone().addScaledVector(y, -prise),
        pointe,
        rayon: d.rayon,
        dangereux: { a: centre.clone().addScaledVector(y, 0.05), b: pointe },
      }
    }
    case 'couteau': {
      const d = DIMENSIONS.couteau
      const garde = centre.clone().addScaledVector(y, d.manche / 2)
      const pointe = garde.clone().addScaledVector(y, d.lame)
      return { objet: o, porteur, centre, q, base: centre.clone().addScaledVector(y, -d.manche / 2), pointe, rayon: d.rayon, dangereux: { a: garde, b: pointe } }
    }
    case 'pistolet': {
      const d = DIMENSIONS.pistolet
      const base = centre.clone().addScaledVector(y, d.hauteur).addScaledVector(z, -0.03)
      const pointe = base.clone().addScaledVector(z, d.canon)
      return { objet: o, porteur, centre, q, base, pointe, rayon: d.rayon, dangereux: { a: base, b: pointe } }
    }
  }
}

/** Tous les objets du clip à l'instant `t`. */
export function etatsObjets(objets: Objet[] | undefined, sc: Scene, t: number): EtatObjet[] {
  return (objets ?? []).map((o) => etatObjet(o, sc, t)).filter((e): e is EtatObjet => !!e)
}

const R2D = 180 / Math.PI
const borne = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x))

/**
 * Oriente un bâton ou un couteau tenu en main : calcule la rotation de l'avant-bras et
 * l'inclinaison du poignet pour que l'objet pointe vers `direction` (repère de l'acteur).
 * L'inclinaison reste dans les limites du poignet ; si la rotation demandée sort des
 * limites de l'avant-bras, le contrôle du clip le signalera.
 */
export function orienterObjet(p: Pose, main: 'handL' | 'handR', direction: Vec3): Pose {
  const cote = main === 'handL' ? 1 : -1
  const neutre: Pose = { ...p, [main]: { ...p[main], roll: 0, poignet: 0, inclinaison: 0 } }
  const j = solvePose(neutre)
  const qA = main === 'handL' ? j.qForeArmL : j.qForeArmR
  const axe = new Vector3(0, 0, 1).applyQuaternion(qA)
  const y0 = new Vector3(0, 1, 0).applyQuaternion(qA)
  const d = v(direction).normalize()
  const plan = d.clone().sub(axe.clone().multiplyScalar(d.dot(axe)))
  // objet dans l'axe de l'avant-bras : seule l'inclinaison compte
  const angle = plan.lengthSq() < 1e-8 ? 0 : Math.atan2(axe.dot(new Vector3().crossVectors(y0, plan.normalize())), y0.dot(plan)) * R2D
  const inclinaison = borne(-Math.asin(borne(d.dot(axe), -1, 1)) * R2D, -33, 23)
  const r1 = (x: number) => Math.round(x * 10) / 10
  // l'avant-bras ne tourne pas au-delà de ce que permettent pronation et supination
  return { ...p, [main]: { ...p[main], roll: r1(borne(angle * cote, -88, 88)), poignet: 0, inclinaison: r1(inclinaison) } }
}
