import { describe, expect, it } from 'vitest'
import { getClip } from '../src/anim/clips'
import { ajouterCle, avecPose, deplacer, deplacerCle, exporterCles, exporterPose, supprimerCle } from '../src/anim/edition'
import { samplePose } from '../src/anim/sample'
import type { Key, Pose } from '../src/anim/types'

const lire = <T,>(texte: string): T => new Function(`return ${texte}`)() as T

describe('atelier : édition des clés', () => {
  const clip = getClip('direct-avant')!
  const keys = clip.acteurs[0].keys

  it('modifier une pose ne touche ni le clip d’origine ni les autres clés', () => {
    const p = deplacer(keys[1].pose, 'handL', [0.1, 1.4, 0.5])
    const c = avecPose(clip, 'pratiquant', 1, p)
    expect(c.acteurs[0].keys[1].pose.handL.pos).toEqual([0.1, 1.4, 0.5])
    expect(c.acteurs[0].keys[1].pose.handL.roll).toBe(keys[1].pose.handL.roll)
    expect(keys[1].pose.handL.pos).not.toEqual([0.1, 1.4, 0.5])
    expect(c.acteurs[0].keys[0]).toBe(keys[0])
    expect(c.acteurs[1]).toBe(clip.acteurs[1])
  })

  it('ajouter une clé la range à sa place ; en supprimer une garde l’ordre', () => {
    const t = (keys[1].t + keys[2].t) / 2
    const { clip: c, index } = ajouterCle(clip, 'pratiquant', t, samplePose(keys, t))
    expect(index).toBe(2)
    const ts = c.acteurs[0].keys.map((k) => k.t)
    expect(ts).toEqual([...ts].sort((a, b) => a - b))
    expect(supprimerCle(c, 'pratiquant', index).acteurs[0].keys.map((k) => k.t)).toEqual(keys.map((k) => k.t))
  })

  it('une clé déplacée ne double pas ses voisines', () => {
    const c = deplacerCle(clip, 'pratiquant', 1, 99)
    expect(c.acteurs[0].keys[1].t).toBeLessThan(keys[2].t)
    expect(deplacerCle(clip, 'pratiquant', 1, -5).acteurs[0].keys[1].t).toBeGreaterThan(keys[0].t)
  })

  it('l’export TypeScript se relit à l’identique (au mm et au dixième de degré près)', () => {
    for (const k of keys) {
      const relu = lire<Pose>(exporterPose(k.pose))
      expect(relu.handL.pos[0]).toBeCloseTo(k.pose.handL.pos[0], 3)
      expect(relu.hips.yaw ?? 0).toBeCloseTo(k.pose.hips.yaw ?? 0, 1)
      expect(relu.handL.main).toBe(k.pose.handL.main)
      expect(Object.keys(relu)).toEqual(Object.keys(k.pose).sort((a, b) => ORDRE.indexOf(a) - ORDRE.indexOf(b)))
    }
    const toutes = lire<Key[]>(exporterCles(keys))
    expect(toutes.map((k) => k.t)).toEqual(keys.map((k) => k.t))
    expect(toutes.map((k) => k.ease)).toEqual(keys.map((k) => k.ease))
  })
})

const ORDRE = ['hips', 'chest', 'head', 'handL', 'handR', 'footL', 'footR']
