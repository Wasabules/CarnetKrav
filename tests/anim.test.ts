import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import { CLIPS, GARDE } from '../src/anim/clips'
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
