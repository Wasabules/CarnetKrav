import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import { CLIP_IDS, CLIPS, GARDE, getClip } from '../src/anim/clips'
import { gardeActive, gardePassive, gardeSemiPassive, poseDepart, TYPES_GARDE } from '../src/anim/gardes'
import { mirrorClip, mirrorPose, samplePose, sequence } from '../src/anim/sample'
import { DIM, solvePose, twoBone, v } from '../src/anim/skeleton'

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
    expect(p.ouvertureL).toBe(1)
    const s = solvePose(gardeSemiPassive())
    expect(s.ouvertureL).toBe(1)
    expect(s.wristL.y).toBeLessThan(s.shoulderL.y)
    expect(s.wristL.y).toBeGreaterThan(1.15)
    expect(s.wristL.z).toBeGreaterThan(0.35)
  })

  it('toutes les démos, pour toutes les gardes : membres à portée à chaque clé', () => {
    for (const depart of DEPARTS)
      for (const hauteur of HAUTEURS)
        for (const id of CLIP_IDS) {
          const clip = getClip(id, { depart, hauteur })!
          const prat = clip.acteurs.find((a) => a.role === 'pratiquant')!
          for (const k of prat.keys) {
            const j = solvePose(k.pose)
            const ctx = `${id} ${depart} h=${hauteur} t=${k.t}`
            expect(j.wristL.distanceTo(v(k.pose.handL.pos)), ctx).toBeLessThan(1e-3)
            expect(j.wristR.distanceTo(v(k.pose.handR.pos)), ctx).toBeLessThan(1e-3)
            expect(j.ankleL.distanceTo(v(k.pose.footL.pos)), ctx).toBeLessThan(1e-3)
            expect(j.ankleR.distanceTo(v(k.pose.footR.pos)), ctx).toBeLessThan(1e-3)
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
      expect(solvePose(samplePose(clip.acteurs[0].keys, 0)).ouvertureL).toBe(1)
      const j = solvePose(samplePose(clip.acteurs[0].keys, 0.42))
      expect(j.ouvertureL).toBe(0)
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
