import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import { CLIP_IDS, CLIPS, GARDE, getClip } from '../src/anim/clips'
import { GARDE_DEFAUT, gardeActive, gardePassive, gardeSemiPassive, poseDepart, TYPES_GARDE } from '../src/anim/gardes'
import { mirrorClip, mirrorPose, samplePose, sequence } from '../src/anim/sample'
import { scene } from '../src/anim/scene'
import { DIM, pointBalle, solvePose, twoBone, v } from '../src/anim/skeleton'

const close = (a: number, b: number, eps = 1e-6) => Math.abs(a - b) < eps

describe('cinématique inverse', () => {
  it('conserve la longueur des segments', () => {
    const root = new Vector3(0, 1.4, 0)
    const { mid, end } = twoBone(root, new Vector3(0.1, 1.3, 0.4), 0.3, 0.27, new Vector3(0, 0, 1))
    expect(close(mid.distanceTo(root), 0.3, 1e-5)).toBe(true)
    expect(close(mid.distanceTo(end), 0.27, 1e-5)).toBe(true)
  })

  it('atteint une cible à portée', () => {
    const root = new Vector3(0, 0, 0)
    const target = new Vector3(0.2, -0.2, 0.3)
    const { end } = twoBone(root, target, 0.3, 0.27, new Vector3(0, -1, 0))
    expect(end.distanceTo(target)).toBeLessThan(1e-6)
  })

  it('tend le membre vers une cible hors de portée', () => {
    const { end } = twoBone(new Vector3(), new Vector3(0, 0, 2), 0.3, 0.27, new Vector3(0, -1, 0))
    expect(end.z).toBeGreaterThan(0.56)
    expect(end.z).toBeLessThan(0.57)
  })
})

describe('poses de démonstration', () => {
  it('garde : les deux mains et les deux pieds atteignent leur cible', () => {
    const j = solvePose(GARDE)
    expect(j.wristL.distanceTo(v(GARDE.handL.pos))).toBeLessThan(1e-6)
    expect(j.wristR.distanceTo(v(GARDE.handR.pos))).toBeLessThan(1e-6)
    expect(j.ankleL.distanceTo(v(GARDE.footL.pos))).toBeLessThan(1e-6)
    expect(j.ankleR.distanceTo(v(GARDE.footR.pos))).toBeLessThan(1e-6)
  })

  it('garde : genoux fléchis et coudes sous les mains', () => {
    const j = solvePose(GARDE)
    const legL = j.hipL.distanceTo(j.ankleL)
    expect(legL).toBeLessThan(DIM.thigh + DIM.shin - 0.03)
    expect(j.elbowL.y).toBeLessThan(j.wristL.y)
    expect(j.elbowR.y).toBeLessThan(j.wristR.y)
  })

  for (const [id, membre, tImpact] of [
    ['direct-avant', 'L', 0.42],
    ['direct-arriere', 'R', 0.48],
  ] as const) {
    it(`${id} : bras quasi tendu à l'impact, sans dépasser la portée`, () => {
      const clip = CLIPS[id]
      const j = solvePose(samplePose(clip.acteurs[0].keys, tImpact))
      const shoulder = membre === 'L' ? j.shoulderL : j.shoulderR
      const wrist = membre === 'L' ? j.wristL : j.wristR
      const reach = shoulder.distanceTo(wrist)
      expect(reach).toBeGreaterThan(0.53)
      expect(reach).toBeLessThan(DIM.upperArm + DIM.foreArm)
      // le poing frappe devant le pratiquant, à hauteur de visage
      expect(wrist.z).toBeGreaterThan(0.7)
      expect(wrist.y).toBeGreaterThan(1.4)
    })
  }

  it('uppercut : coude sous le poing à l’impact', () => {
    const j = solvePose(samplePose(CLIPS['uppercut'].acteurs[0].keys, 0.78))
    expect(j.elbowR.y).toBeLessThan(j.wristR.y - 0.15)
  })
})

describe('miroir', () => {
  it('est une involution', () => {
    const p = samplePose(CLIPS['direct-arriere'].acteurs[0].keys, 0.48)
    expect(mirrorPose(mirrorPose(p))).toEqual(mirrorPose(mirrorPose(p)))
    const j1 = solvePose(p)
    const j2 = solvePose(mirrorPose(mirrorPose(p)))
    expect(j1.wristR.distanceTo(j2.wristR)).toBeLessThan(1e-9)
  })

  it('le jab gaucher frappe avec la main droite', () => {
    const m = mirrorClip(CLIPS['direct-avant'])
    const j = solvePose(samplePose(m.acteurs[0].keys, 0.42))
    expect(j.wristR.z).toBeGreaterThan(0.7)
    expect(j.wristL.z).toBeLessThan(0.4)
    expect(m.traces?.[0].membre).toBe('handR')
  })
})

describe('enchaînements', () => {
  it('le partenaire ne bouge pas pendant la frappe précédente', () => {
    const seq = sequence('t', 't', [CLIPS['direct-avant'], CLIPS['direct-arriere']], 0.45)
    const partner = seq.acteurs.find((a) => a.id === 'partenaire')!
    const a = solvePose(samplePose(partner.keys, 0.3))
    const b = solvePose(samplePose(partner.keys, 0.5))
    expect(a.wristR.distanceTo(b.wristR)).toBeLessThan(1e-9)
    expect(seq.duree).toBeCloseTo(0.75 + 1.4, 5)
    for (let i = 1; i < partner.keys.length; i++) expect(partner.keys[i].t).toBeGreaterThan(partner.keys[i - 1].t)
  })
})

describe('gardes paramétrées', () => {
  const HAUTEURS = [0, 0.25, 0.5, 0.75, 1]
  const DEPARTS = TYPES_GARDE.map((t) => t.id)

  it('garde active : cibles atteintes, genoux fléchis, coudes sous les poings, à toutes les hauteurs', () => {
    for (const h of HAUTEURS) {
      const g = gardeActive(h)
      const j = solvePose(g)
      expect(j.wristL.distanceTo(v(g.handL.pos)), `h=${h}`).toBeLessThan(1e-6)
      expect(j.wristR.distanceTo(v(g.handR.pos)), `h=${h}`).toBeLessThan(1e-6)
      expect(j.elbowL.y, `h=${h}`).toBeLessThan(j.wristL.y)
      expect(j.elbowR.y, `h=${h}`).toBeLessThan(j.wristR.y)
      expect(j.hipL.distanceTo(j.ankleL)).toBeLessThan(DIM.thigh + DIM.shin - 0.03)
    }
  })

  it('la hauteur des poings suit le réglage : poitrine < épaules < visage', () => {
    const y = (h: number) => solvePose(gardeActive(h)).wristL.y
    expect(y(0)).toBeLessThan(y(0.5))
    expect(y(0.5)).toBeLessThan(y(1))
    // « épaules » : poings à la hauteur des épaules, à quelques centimètres près
    const j = solvePose(gardeActive(0.5))
    expect(Math.abs(j.wristL.y - j.shoulderL.y)).toBeLessThan(0.04)
    expect(Math.abs(j.wristR.y - j.shoulderR.y)).toBeLessThan(0.04)
    // « visage » : poings au-dessus des épaules, au niveau du menton
    expect(solvePose(gardeActive(1)).wristL.y).toBeGreaterThan(j.shoulderL.y + 0.08)
  })

  it('passive : mains basses et ouvertes ; semi-passive : mains ouvertes devant la poitrine', () => {
    const p = solvePose(gardePassive())
    expect(p.wristL.y).toBeLessThan(1.0)
    expect(p.mainL).toBe('ouverte')
    const s = solvePose(gardeSemiPassive())
    expect(s.mainL).toBe('ouverte')
    expect(s.wristL.y).toBeLessThan(s.shoulderL.y)
    expect(s.wristL.y).toBeGreaterThan(1.15)
    expect(s.wristL.z).toBeGreaterThan(0.35)
  })

  it('toutes les démos, pour toutes les gardes : membres à portée à chaque clé', () => {
    for (const depart of DEPARTS)
      for (const hauteur of HAUTEURS)
        for (const id of CLIP_IDS) {
          const clip = getClip(id, { depart, hauteur })!
          for (const acteur of clip.acteurs)
            for (const k of acteur.keys) {
              // cibles accrochées à un autre acteur : résolues dans la scène avant de vérifier la portée
              const p = scene(clip, k.t, { recul: false }).get(acteur.id)!.pose
              const j = solvePose(p)
              const ctx = `${id} ${acteur.id} ${depart} h=${hauteur} t=${k.t}`
              expect(j.wristL.distanceTo(v(p.handL.pos)), ctx).toBeLessThan(1e-3)
              expect(j.wristR.distanceTo(v(p.handR.pos)), ctx).toBeLessThan(1e-3)
              expect(j.ankleL.distanceTo(v(p.footL.pos)), ctx).toBeLessThan(1e-3)
              expect(j.ankleR.distanceTo(v(p.footR.pos)), ctx).toBeLessThan(1e-3)
            }
        }
  })

  it('une frappe part de la position de départ et finit en garde active à la hauteur réglée', () => {
    for (const depart of DEPARTS)
      for (const id of ['direct-avant', 'direct-arriere', 'uppercut']) {
        const cfg = { depart, hauteur: 0.5 }
        const keys = getClip(id, cfg)!.acteurs[0].keys
        expect(keys[0].pose, `${id} ${depart}`).toEqual(poseDepart(cfg))
        expect(keys[keys.length - 1].pose, `${id} ${depart}`).toEqual(gardeActive(0.5))
      }
  })

  it('depuis une garde mains ouvertes, la main est fermée à l’impact', () => {
    for (const depart of ['passive', 'semi-passive'] as const) {
      const clip = getClip('direct-avant', { depart, hauteur: 0.5 })!
      expect(solvePose(samplePose(clip.acteurs[0].keys, 0)).mainL).toBe('ouverte')
      const j = solvePose(samplePose(clip.acteurs[0].keys, 0.42))
      expect(j.mainL).toBe('poing')
      expect(j.shoulderL.distanceTo(j.wristL)).toBeGreaterThan(0.53)
    }
  })

  it('la main tourne sans à-coup quand le bras monte depuis la position neutre', () => {
    for (const id of ['direct-avant', 'uppercut']) {
      const keys = getClip(id, { depart: 'passive', hauteur: 0.5 })!.acteurs[0].keys
      let prev = solvePose(samplePose(keys, 0))
      for (let t = 0.005; t <= 1.0; t += 0.005) {
        const j = solvePose(samplePose(keys, t))
        expect(prev.qFistL.angleTo(j.qFistL), `${id} main gauche t=${t.toFixed(3)}`).toBeLessThan(0.35)
        expect(prev.qFistR.angleTo(j.qFistR), `${id} main droite t=${t.toFixed(3)}`).toBeLessThan(0.35)
        prev = j
      }
    }
  })
})

describe('mécanique des frappes (pivot et rotation)', () => {
  const keysOf = (id: string, depart: 'passive' | 'semi-passive' | 'active' = 'active') =>
    getClip(id, { depart, hauteur: 0.5 })!.acteurs.find((a) => a.role === 'pratiquant')!.keys
  const at = (id: string, t: number) => samplePose(keysOf(id), t)

  it('le pied pivote sur l’avant du pied : la plante reste au sol, le talon tourne', () => {
    for (const [id, pied, t0, t1] of [
      ['direct-arriere', 'footR', 0.25, 0.58],
      ['crochet', 'footL', 0.25, 0.53],
    ] as const) {
      const ref = pointBalle(at(id, t0)[pied])
      let maxEcart = 0
      for (let t = t0; t <= t1; t += 0.01) {
        const b = pointBalle(at(id, t)[pied])
        maxEcart = Math.max(maxEcart, Math.hypot(b[0] - ref[0], b[1] - ref[1], b[2] - ref[2]))
      }
      expect(maxEcart, id).toBeLessThan(0.003)
      // le talon, lui, s'est déplacé
      const a0 = at(id, t0)[pied].pos
      const a1 = at(id, t1)[pied].pos
      expect(Math.hypot(a1[0] - a0[0], a1[2] - a0[2]), id).toBeGreaterThan(0.05)
    }
  })

  it('direct arrière : rotation complète du pied arrière, des hanches et des épaules', () => {
    const g = at('direct-arriere', 0)
    const i = at('direct-arriere', 0.48)
    expect(i.footR.yaw! - g.footR.yaw!).toBeGreaterThanOrEqual(40)
    expect(i.footR.pitch!).toBeGreaterThanOrEqual(30)
    expect(i.hips.yaw! - g.hips.yaw!).toBeGreaterThanOrEqual(40)
    expect(i.chest.yaw! - g.chest.yaw!).toBeGreaterThanOrEqual(50)
  })

  it('chaîne cinétique : le bassin devance les épaules, qui devancent le poing', () => {
    for (const [id, main, t, tImpact, tDepart] of [
      ['direct-arriere', 'handR', 0.41, 0.48, 0.25],
      ['uppercut', 'handR', 0.72, 0.78, 0.55],
    ] as const) {
      const a = at(id, tDepart)
      const b = at(id, tImpact)
      const m = at(id, t)
      const prog = (x: number, x0: number, x1: number) => (x - x0) / (x1 - x0)
      const bassin = prog(m.hips.yaw!, a.hips.yaw!, b.hips.yaw!)
      const buste = prog(m.chest.yaw!, a.chest.yaw!, b.chest.yaw!)
      const d = (p: typeof a) => v(p[main].pos)
      const poing = d(m).distanceTo(d(a)) / d(b).distanceTo(d(a))
      expect(bassin, id).toBeGreaterThan(buste)
      expect(buste, id).toBeGreaterThan(poing)
    }
  })

  it('crochet : pied avant pivoté, coude à hauteur du poing, trajectoire en arc', () => {
    const g = at('crochet', 0)
    const i = at('crochet', 0.45)
    expect(g.footL.yaw! - i.footL.yaw!).toBeGreaterThanOrEqual(45)
    expect(g.hips.yaw! - i.hips.yaw!).toBeGreaterThanOrEqual(20)
    const j = solvePose(i)
    expect(Math.abs(j.elbowL.y - j.wristL.y)).toBeLessThan(0.08)
    expect(j.elbowL.y).toBeGreaterThan(j.shoulderL.y - 0.05)
    const bras = (j.elbowL.clone().sub(j.shoulderL).angleTo(j.wristL.clone().sub(j.elbowL)) * 180) / Math.PI
    expect(bras).toBeGreaterThan(75)
    expect(bras).toBeLessThan(110)
    // le poing passe par l'extérieur avant de revenir vers la cible
    let maxX = -Infinity
    for (let t = 0.25; t <= 0.45; t += 0.01) maxX = Math.max(maxX, solvePose(at('crochet', t)).wristL.x)
    expect(maxX).toBeGreaterThan(j.wristL.x + 0.08)
  })
})

describe('orientation du poing (rotation du poignet)', () => {
  const pratiquant = (id: string, v = {}) => getClip(id, GARDE_DEFAUT, v)!.acteurs.find((a) => a.role === 'pratiquant')!.keys
  /** Paume et pouce dans le monde, pour la main gauche (L) ou droite (R). */
  const main = (id: string, t: number, cote: 'L' | 'R', v = {}) => {
    const j = solvePose(samplePose(pratiquant(id, v), t))
    const q = cote === 'L' ? j.qFistL : j.qFistR
    const paume = new Vector3(cote === 'L' ? -1 : 1, 0, 0).applyQuaternion(q)
    return { paume, pouce: new Vector3(0, 1, 0).applyQuaternion(q), j }
  }

  it('directs : poing horizontal à l’impact (jointures à plat, paume vers le sol)', () => {
    for (const [id, t, cote] of [
      ['direct-avant', 0.42, 'L'],
      ['direct-arriere', 0.48, 'R'],
    ] as const) {
      const { paume } = main(id, t, cote)
      // la ligne des jointures (perpendiculaire à la paume et à l'avant-bras) reste à plat
      expect(Math.abs(paume.y), id).toBeGreaterThan(0.8)
      expect(paume.y, id).toBeLessThan(0)
      const q = cote === 'L' ? main(id, t, cote).j.qFistL : main(id, t, cote).j.qFistR
      expect(Math.abs(new Vector3(0, 1, 0).applyQuaternion(q).y), id).toBeLessThan(0.12)
    }
  })

  it('uppercut : paume tournée vers soi', () => {
    const { paume, j } = main('uppercut', 0.78, 'R')
    const versSoi = j.chest.clone().sub(j.wristR).normalize()
    expect(paume.dot(versSoi)).toBeGreaterThan(0.5)
  })

  it('crochet « pinte » par défaut : pouce en haut, paume vers soi, pendant l’arc et à l’impact', () => {
    const { paume, pouce, j } = main('crochet', 0.45, 'L')
    expect(pouce.y).toBeGreaterThan(0.9)
    expect(Math.abs(paume.y)).toBeLessThan(0.3)
    const versSoi = j.chest.clone().sub(j.wristL).normalize()
    expect(paume.dot(versSoi)).toBeGreaterThan(0.3)
    // le poing reste vertical pendant l'arc, sans vissage de dernier moment
    for (let t = 0.39; t <= 0.45; t += 0.01) expect(main('crochet', t, 'L').pouce.y).toBeGreaterThan(0.85)
    // en anatomie : coude levé, le poing vertical demande une supination de l'avant-bras (dans sa plage)
    const roll = samplePose(pratiquant('crochet'), 0.45).handL.roll!
    expect(roll).toBeLessThan(-60)
    expect(roll).toBeGreaterThanOrEqual(-95)
  })

  it('crochet « montre » : paume vers le sol, même bras et même pivot', () => {
    const h = main('crochet', 0.45, 'L', { poing: 'horizontal' })
    expect(h.paume.y).toBeLessThan(-0.9)
    const v = main('crochet', 0.45, 'L')
    expect(h.j.wristL.distanceTo(v.j.wristL)).toBeLessThan(1e-6)
    expect(getClip('crochet', GARDE_DEFAUT, { poing: 'inconnu' })!.etapes).toEqual(getClip('crochet')!.etapes)
  })

  it('crochet « montre » : membres dans l’allonge pour toutes les gardes', () => {
    for (const depart of ['passive', 'semi-passive', 'active'] as const)
      for (const hauteur of [0, 0.5, 1]) {
        const keys = getClip('crochet', { depart, hauteur }, { poing: 'horizontal' })!.acteurs[0].keys
        for (const k of keys) {
          const j = solvePose(k.pose)
          expect(j.wristL.distanceTo(v(k.pose.handL.pos))).toBeLessThan(1e-3)
        }
      }
  })
})
