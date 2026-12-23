import { describe, expect, it } from 'vitest'
import { getClip } from '../src/anim/clips'
import { controlerClip, type TypeProbleme } from '../src/anim/controles'
import { decaler } from '../src/anim/bassin'
import { fixerMouvement, mouvement } from '../src/anim/mouvement'
import type { Clip, Pose, Vec3 } from '../src/anim/types'

/*
 * Les contrôles voient-ils vraiment les fautes ? On part d'un mouvement correct, on y met une faute
 * à la main, et le contrôle correspondant doit la signaler. (Le moteur corrige les poses clés : la
 * faute est donc mise dans le mouvement calculé, pas dans les clés.)
 */

const plus = (p: Vec3, dx: number, dy: number, dz: number): Vec3 => [p[0] + dx, p[1] + dy, p[2] + dz]

function avecFaute(id: string, acteur: string, faute: (p: Pose, t: number) => void, depart: 'active' | 'passive' = 'active'): Clip {
  const bon = getClip(id, { depart, hauteur: 0.5 })!
  const poses = new Map([...mouvement(bon).poses].map(([k, l]) => [k, l.map((p) => structuredClone(p))]))
  poses.get(acteur)!.forEach((p, i) => faute(p, i / 100))
  const clip = { ...bon }
  fixerMouvement(clip, poses)
  return clip
}

/** Points clés non respectés, par leur texte. */
const pointsManques = (clip: Clip) => controlerClip(clip).filter((p) => p.type === 'regle').map((p) => p.detail).join('\n')

const types = (clip: Clip, de = 0, a = Infinity): TypeProbleme[] => [...new Set(controlerClip(clip, { regles: false }).filter((p) => p.a >= de && p.de <= a).map((p) => p.type))]

/** Progression de 0 à 1 entre `de` et `a`. */
const rampe = (t: number, de: number, a: number) => Math.min(1, Math.max(0, (t - de) / (a - de)))

function toutDecaler(p: Pose, dx: number, dy: number, dz: number) {
  decaler(p, dx, dy, dz)
  p.footL = { ...p.footL, pos: plus(p.footL.pos, dx, dy, dz) }
  p.footR = { ...p.footR, pos: plus(p.footR.pos, dx, dy, dz) }
}

describe('les contrôles voient les fautes', () => {
  it('témoin : sans faute, rien à signaler', () => {
    expect(types(avecFaute('garde', 'pratiquant', () => {}))).toEqual([])
    expect(types(avecFaute('defense-baton-haut', 'pratiquant', () => {}))).toEqual([])
  }, 60_000)

  it('la main opposée qui quitte le visage pendant le coup', () => {
    expect(pointsManques(avecFaute('direct-avant', 'pratiquant', () => {}))).toBe('')
    const c = avecFaute('direct-avant', 'pratiquant', (p, t) => (p.handR = { ...p.handR, pos: plus(p.handR.pos, 0, -0.15 * rampe(t, 0.2, 0.4), 0) }))
    expect(pointsManques(c)).toContain('Main opposée collée au visage')
  })

  it('un pas en avant qui part du pied arrière', () => {
    const bon = mouvement(getClip('deplacements', { depart: 'active', hauteur: 0.5 })!).poses.get('pratiquant')!
    // le pied avant part 0,4 s trop tard : l'arrière est parti avant lui
    const c = avecFaute('deplacements', 'pratiquant', (p, t) => {
      if (t < 1.7) p.footL = structuredClone(bon[Math.max(0, Math.round(t * 100) - 40)].footL)
    })
    expect(pointsManques(c)).toContain('Pour avancer, le pied avant part le premier')
  })

  it('un pied posé qui glisse de 3 cm', () => {
    const c = avecFaute('direct-arriere', 'pratiquant', (p, t) => (p.footL = { ...p.footL, pos: plus(p.footL.pos, 0, 0, 0.03 * rampe(t, 0.1, 0.4)) }))
    expect(types(c)).toContain('glissement')
  })

  it('tout le corps qui patine comme sur des roulettes', () => {
    const c = avecFaute('garde', 'pratiquant', (p, t) => toutDecaler(p, 0, 0, 0.2 * rampe(t, 0.5, 1.5)))
    expect(types(c)).toContain('glissement')
  })

  it('un corps penché de 20 cm hors de ses appuis', () => {
    const c = avecFaute('garde', 'pratiquant', (p, t) => decaler(p, 0, 0, 0.2 * rampe(t, 0.5, 2)))
    expect(types(c)).toContain('equilibre')
  })

  it('un corps lancé et arrêté trop vite pour ses jambes', () => {
    const c = avecFaute('garde', 'pratiquant', (p, t) => decaler(p, 0, 0, 0.08 * rampe(t, 1, 1.12)))
    expect(types(c)).toContain('equilibre')
  })

  it('un corps qui flotte au-dessus du sol', () => {
    const c = avecFaute('garde', 'pratiquant', (p, t) => toutDecaler(p, 0, 0.05 * rampe(t, 0.5, 1), 0))
    expect(types(c)).toContain('appui')
  })

  it('un pied sous le sol', () => {
    const c = avecFaute('garde', 'pratiquant', (p) => (p.footL = { ...p.footL, pos: plus(p.footL.pos, 0, -0.03, 0) }))
    expect(types(c)).toContain('sol')
  })

  it('un bras qui traverse la tête de l’autre', () => {
    const c = avecFaute('defense-baton-haut', 'pratiquant', (p, t) => {
      const u = rampe(t, 2.7, 2.8) - rampe(t, 2.9, 3)
      p.handR = { ...p.handR, pos: plus(p.handR.pos, 0.2 * u, 0.05 * u, 0.2 * u) }
    })
    expect(types(c, 2.7, 3)).toContain('collision')
  }, 60_000)

  it('un poing qui s’arrête à 5 cm de la cible', () => {
    const c = avecFaute('direct-avant', 'pratiquant', (p) => decaler(p, 0, 0, -0.05))
    expect(types(c)).toContain('contact')
  })

  it('un poignet tenu qui échappe à la main', () => {
    const c = avecFaute('defense-baton-circulaire', 'pratiquant', (p, t) => (p.handL = { ...p.handL, pos: plus(p.handL.pos, 0, -0.08 * rampe(t, 1.8, 2.2), 0) }))
    expect(types(c, 1.8)).toContain('contact')
  }, 60_000)

  it('une main qui saute d’une image à l’autre', () => {
    const c = avecFaute('garde', 'pratiquant', (p, t) => (p.handL = { ...p.handL, pos: plus(p.handL.pos, t > 1 ? 0.15 : 0, 0, 0) }))
    expect(types(c)).toContain('vitesse')
  })

  it('un coude qui claque : tout le bras se tend en un centième de seconde', () => {
    const c = avecFaute('garde', 'pratiquant', (p, t) => (p.handL = { ...p.handL, pos: plus(p.handL.pos, 0, 0.03 * rampe(t, 1, 1.02), 0.4 * rampe(t, 1, 1.02)) }))
    expect(controlerClip(c, { regles: false }).some((x) => x.type === 'vitesse' && x.detail.includes('claque'))).toBe(true)
  })

  it('une main demandée hors de portée du bras', () => {
    const c = avecFaute('garde', 'pratiquant', (p, t) => (p.handL = { ...p.handL, pos: plus(p.handL.pos, 0, 0, 0.5 * rampe(t, 0.5, 2)) }))
    expect(types(c)).toContain('portee')
  })

  it('une tête tournée plus loin que le cou ne le permet', () => {
    const c = avecFaute('garde', 'pratiquant', (p) => (p.head = { ...p.head, yaw: 110 }))
    expect(types(c)).toContain('limite')
  })
})
