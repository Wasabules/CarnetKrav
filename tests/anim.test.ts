import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import { CLIP_IDS, CLIPS, GARDE, getClip } from '../src/anim/clips'
import { GARDE_DEFAUT, gardeActive, gardePassive, gardeSemiPassive, poseDepart, TYPES_GARDE } from '../src/anim/gardes'
import { mirrorClip, mirrorPose } from '../src/anim/sample'
import { scene } from '../src/anim/scene'
import { sequence } from '../src/anim/sequence'
import { DIM, pointBalle, solvePose, twoBone, v } from '../src/anim/skeleton'
import type { Clip, Pose } from '../src/anim/types'

/** Instant de l'impact d'une frappe. */
const impact = (clip: Clip) => clip.contacts!.find((c) => c.type === 'frappe')!.t
/** Pose réellement jouée par le pratiquant (pas la pose clé écrite). */
const jouee = (clip: Clip, t: number): Pose => scene(clip, t).get('pratiquant')!.pose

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

  for (const [id, membre] of [
    ['direct-avant', 'L'],
    ['direct-arriere', 'R'],
  ] as const) {
    it(`${id} : bras presque tendu à l'impact, coude jamais verrouillé`, () => {
      const clip = CLIPS[id]
      const j = solvePose(jouee(clip, impact(clip)))
      const shoulder = membre === 'L' ? j.shoulderL : j.shoulderR
      const wrist = membre === 'L' ? j.wristL : j.wristR
      const reach = shoulder.distanceTo(wrist)
      expect(reach).toBeGreaterThan(0.54)
      expect(reach).toBeLessThan(DIM.upperArm + DIM.foreArm - 0.002)
      // le poing frappe devant le pratiquant, à hauteur de visage
      expect(wrist.z).toBeGreaterThan(0.7)
      expect(wrist.y).toBeGreaterThan(1.4)
    })
  }

  it('uppercut : coude sous le poing à l’impact', () => {
    const j = solvePose(jouee(CLIPS['uppercut'], impact(CLIPS['uppercut'])))
    expect(j.elbowR.y).toBeLessThan(j.wristR.y - 0.15)
  })
})

describe('miroir', () => {
  it('est une involution', () => {
    const p = jouee(CLIPS['direct-arriere'], impact(CLIPS['direct-arriere']))
    const j1 = solvePose(p)
    const j2 = solvePose(mirrorPose(mirrorPose(p)))
    for (const k of ['wristL', 'wristR', 'elbowL', 'elbowR', 'kneeL', 'kneeR', 'head'] as const) expect(j1[k].distanceTo(j2[k]), k).toBeLessThan(1e-9)
  })

  it('le jab gaucher frappe avec la main droite', () => {
    const m = mirrorClip(CLIPS['direct-avant'])
    const j = solvePose(jouee(m, impact(m)))
    expect(j.wristR.z).toBeGreaterThan(0.7)
    expect(j.wristL.z).toBeLessThan(0.4)
    expect(m.traces?.[0].membre).toBe('handR')
  })
})

describe('enchaînements', () => {
  it('les parties se suivent sans trou, et chaque acteur a ses clés dans l’ordre', () => {
    const [a, b] = [CLIPS['direct-avant'], CLIPS['direct-arriere']]
    const seq = sequence('t', 't', [a, b], 0.45)
    expect(seq.duree).toBeCloseTo(a.duree - 0.45 + b.duree, 5)
    for (const acteur of seq.acteurs)
      for (let i = 1; i < acteur.keys.length; i++) expect(acteur.keys[i].t, acteur.id).toBeGreaterThan(acteur.keys[i - 1].t)
    expect(seq.contacts!.map((c) => c.t)).toEqual([impact(a), a.duree - 0.45 + impact(b)].map((t) => expect.closeTo(t, 6)))
  })

  it('le partenaire tient sa place jusqu’à la première frappe', () => {
    const seq = CLIPS['enchainement-directs']
    const pied = (t: number) => scene(seq, t).get('partenaire')!.monde.balleL
    for (const t of [0.1, 0.3, impact(seq)]) expect(pied(t).distanceTo(pied(0))).toBeLessThan(0.002)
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

  it('toutes les démos, pour toutes les gardes : chaque pose écrite est à portée des bras (le moteur ajuste le reste)', () => {
    for (const depart of DEPARTS)
      for (const hauteur of HAUTEURS)
        for (const id of CLIP_IDS) {
          const clip = getClip(id, { depart, hauteur })!
          for (const acteur of clip.acteurs)
            for (const k of acteur.keys) {
              const p = scene(clip, k.t, { voulu: true }).get(acteur.id)!.pose
              const j = solvePose(p)
              const ctx = `${id} ${acteur.id} ${depart} h=${hauteur} t=${k.t}`
              expect(j.wristL.distanceTo(v(p.handL.pos)), ctx).toBeLessThan(0.05)
              expect(j.wristR.distanceTo(v(p.handR.pos)), ctx).toBeLessThan(0.05)
              // (les pieds suivent leurs appuis et le bassin s'y adapte : contrôlé sur le mouvement joué)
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
      expect(solvePose(jouee(clip, 0)).mainL).toBe('ouverte')
      const j = solvePose(jouee(clip, impact(clip)))
      expect(j.mainL).toBe('poing')
      expect(j.shoulderL.distanceTo(j.wristL)).toBeGreaterThan(0.53)
    }
  })

  it('la main tourne sans à-coup quand le bras monte depuis la position neutre', () => {
    for (const id of ['direct-avant', 'uppercut']) {
      const clip = getClip(id, { depart: 'passive', hauteur: 0.5 })!
      let prev = solvePose(jouee(clip, 0))
      for (let t = 0.01; t <= clip.duree; t += 0.01) {
        const j = solvePose(jouee(clip, t))
        expect(prev.qFistL.angleTo(j.qFistL), `${id} main gauche t=${t.toFixed(3)}`).toBeLessThan(0.35)
        expect(prev.qFistR.angleTo(j.qFistR), `${id} main droite t=${t.toFixed(3)}`).toBeLessThan(0.35)
        prev = j
      }
    }
  })
})

describe('mécanique des frappes (pivot et rotation)', () => {
  const at = (id: string, t: number) => jouee(CLIPS[id], t)
  const T = (id: string) => impact(CLIPS[id])
  /** Rotation (degrés) depuis la garde, au moment de l'impact ou un peu avant. */
  const tour = (id: string, part: 'hips' | 'chest', t: number) => Math.abs((at(id, t)[part].yaw ?? 0) - (at(id, 0)[part].yaw ?? 0))

  it('le pied pivote sur l’avant du pied : la plante reste au sol, le talon tourne', () => {
    for (const [id, pied] of [
      ['direct-arriere', 'footR'],
      ['crochet', 'footL'],
    ] as const) {
      const [t0, t1] = [T(id) - 0.3, T(id) + 0.05]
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
    const id = 'direct-arriere'
    const [g, i] = [at(id, 0), at(id, T(id))]
    expect(i.footR.yaw! - g.footR.yaw!).toBeGreaterThanOrEqual(40)
    expect(i.footR.pitch!).toBeGreaterThanOrEqual(25)
    expect(tour(id, 'hips', T(id))).toBeGreaterThanOrEqual(38)
    expect(tour(id, 'chest', T(id))).toBeGreaterThanOrEqual(48)
  })

  it('chaîne cinétique : le bassin devance les épaules, qui devancent le poing', () => {
    for (const [id, main] of [
      ['direct-arriere', 'handR'],
      ['uppercut', 'handR'],
    ] as const) {
      const [t, tm] = [T(id), T(id) - 0.07]
      const part = (p: 'hips' | 'chest') => tour(id, p, tm) / tour(id, p, t)
      const d = (x: number) => v(at(id, x)[main].pos)
      const depart = id === 'uppercut' ? t - 0.23 : 0.25
      const poing = d(tm).distanceTo(d(depart)) / d(t).distanceTo(d(depart))
      expect(part('hips'), id).toBeGreaterThan(part('chest'))
      expect(part('chest'), id).toBeGreaterThan(poing)
    }
  })

  it('crochet : pied avant pivoté, coude à hauteur du poing, trajectoire en arc', () => {
    const t = T('crochet')
    const [g, i] = [at('crochet', 0), at('crochet', t)]
    expect(g.footL.yaw! - i.footL.yaw!).toBeGreaterThanOrEqual(45)
    expect(tour('crochet', 'hips', t)).toBeGreaterThanOrEqual(20)
    const j = solvePose(i)
    expect(Math.abs(j.elbowL.y - j.wristL.y)).toBeLessThan(0.08)
    expect(j.elbowL.y).toBeGreaterThan(j.shoulderL.y - 0.05)
    const bras = (j.elbowL.clone().sub(j.shoulderL).angleTo(j.wristL.clone().sub(j.elbowL)) * 180) / Math.PI
    expect(bras).toBeGreaterThan(75)
    expect(bras).toBeLessThan(110)
    // le poing passe par l'extérieur avant de revenir vers la cible
    let maxX = -Infinity
    for (let x = t - 0.2; x <= t; x += 0.01) maxX = Math.max(maxX, solvePose(at('crochet', x)).wristL.x)
    expect(maxX).toBeGreaterThan(j.wristL.x + 0.08)
  })
})

describe('orientation du poing (rotation du poignet)', () => {
  /** Paume et pouce dans le monde `dt` secondes après l'impact, pour la main gauche (L) ou droite (R). */
  const main = (id: string, dt: number, cote: 'L' | 'R', v = {}) => {
    const clip = getClip(id, GARDE_DEFAUT, v)!
    const j = solvePose(jouee(clip, impact(clip) + dt))
    const q = cote === 'L' ? j.qFistL : j.qFistR
    const paume = new Vector3(cote === 'L' ? -1 : 1, 0, 0).applyQuaternion(q)
    return { paume, pouce: new Vector3(0, 1, 0).applyQuaternion(q), j }
  }

  it('directs : poing horizontal à l’impact (jointures à plat, paume vers le sol)', () => {
    for (const [id, cote] of [
      ['direct-avant', 'L'],
      ['direct-arriere', 'R'],
    ] as const) {
      const { paume, pouce } = main(id, 0, cote)
      // la ligne des jointures (perpendiculaire à la paume et à l'avant-bras) reste à plat
      expect(Math.abs(paume.y), id).toBeGreaterThan(0.8)
      expect(paume.y, id).toBeLessThan(0)
      expect(Math.abs(pouce.y), id).toBeLessThan(0.1)
    }
  })

  it('uppercut : paume tournée vers soi', () => {
    const { paume, j } = main('uppercut', 0, 'R')
    const versSoi = j.chest.clone().sub(j.wristR).normalize()
    expect(paume.dot(versSoi)).toBeGreaterThan(0.5)
  })

  it('crochet « pinte » par défaut : pouce en haut, paume vers soi, pendant l’arc et à l’impact', () => {
    const { paume, pouce, j } = main('crochet', 0, 'L')
    expect(pouce.y).toBeGreaterThan(0.9)
    expect(Math.abs(paume.y)).toBeLessThan(0.3)
    const versSoi = j.chest.clone().sub(j.wristL).normalize()
    expect(paume.dot(versSoi)).toBeGreaterThan(0.3)
    // le poing reste vertical pendant l'arc, sans vissage de dernier moment
    for (let dt = -0.06; dt <= 0; dt += 0.01) expect(main('crochet', dt, 'L').pouce.y).toBeGreaterThan(0.85)
    // en anatomie : coude levé, le poing vertical demande une supination de l'avant-bras (dans sa plage)
    const roll = jouee(CLIPS['crochet'], impact(CLIPS['crochet'])).handL.roll!
    expect(roll).toBeLessThan(-60)
    expect(roll).toBeGreaterThanOrEqual(-95)
  })

  it('crochet « montre » : paume vers le sol, même bras et même pivot', () => {
    const h = main('crochet', 0, 'L', { poing: 'horizontal' })
    expect(h.paume.y).toBeLessThan(-0.9)
    const v = main('crochet', 0, 'L')
    expect(h.j.wristL.distanceTo(v.j.wristL)).toBeLessThan(0.02)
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
