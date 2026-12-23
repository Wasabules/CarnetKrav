import { describe, expect, it } from 'vitest'
import { getClip } from '../src/anim/clips'
import { controlerClip } from '../src/anim/controles'
import { fixerMouvement, mouvement, mouvementPret } from '../src/anim/mouvement'
import { deballer, emballer } from '../src/anim/paquet'
import { mirrorClip } from '../src/anim/sample'
import { solvePose } from '../src/anim/skeleton'
import { cleDe } from '../src/anim/techniques'
import { fichierMouvement, mouvementsPrepares } from '../src/anim/techniques/prepares'

describe('mouvement préparé', () => {
  it('relu depuis son paquet, le mouvement est le même et passe les mêmes contrôles', () => {
    const clip = getClip('uppercut')!
    const paquet = JSON.parse(JSON.stringify(emballer(mouvement(clip).poses)))
    const copie = { ...clip }
    expect(mouvementPret(copie)).toBe(false)
    fixerMouvement(copie, deballer(paquet))
    expect(mouvementPret(copie)).toBe(true)
    for (const [id, poses] of mouvement(clip).poses)
      poses.forEach((p, i) => {
        const a = solvePose(p)
        const b = solvePose(mouvement(copie).poses.get(id)![i])
        for (const k of ['wristL', 'wristR', 'elbowL', 'elbowR', 'kneeL', 'kneeR', 'head'] as const) expect(a[k].distanceTo(b[k])).toBeLessThan(0.0005)
        expect(b.mainL).toBe(a.mainL)
      })
    expect(controlerClip(copie, { regles: false })).toEqual([])
  }, 60_000)

  it('un coup de pied garde sa pointe tendue une fois relu', () => {
    const poses = mouvement(getClip('low-kick')!).poses
    const relu = deballer(JSON.parse(JSON.stringify(emballer(poses)))).get('pratiquant')!
    poses.get('pratiquant')!.forEach((p, i) => {
      const [a, b] = [solvePose(p), solvePose(relu[i])]
      for (const k of ['kneeR', 'ankleR', 'balleR'] as const) expect(a[k].distanceTo(b[k]), `${k} image ${i}`).toBeLessThan(0.001)
    })
  }, 60_000)

  it('un mouvement qui ne correspond pas au clip est refusé', () => {
    const autre = mouvement(getClip('garde')!).poses
    expect(() => fixerMouvement({ ...getClip('uppercut')! }, autre)).toThrow()
  }, 60_000)

  it('chaque réglage courant a son fichier, les autres sont calculés à la demande', () => {
    const liste = mouvementsPrepares()
    expect(new Set(liste.map((p) => p.fichier)).size).toBe(liste.length)
    const cle = (hauteur: number) => cleDe(getClip('crochet', { depart: 'passive', hauteur }, { poing: 'horizontal' })!)!
    expect(fichierMouvement(cle(0.5))).toBeDefined()
    expect(fichierMouvement(cle(0.37))).toBeUndefined()
  })

  it('le mouvement du gaucher est l’image miroir exacte de celui du droitier', () => {
    const clip = getClip('direct-avant')!
    const m = mirrorClip(clip)
    const [a, b] = [mouvement(clip).poses.get('pratiquant')!, mouvement(m).poses.get('pratiquant')!]
    for (const i of [0, 45, 80]) {
      const [x, y] = [solvePose(a[i]), solvePose(b[i])]
      expect(y.wristR.x).toBeCloseTo(-x.wristL.x, 9)
      expect(y.wristR.z).toBeCloseTo(x.wristL.z, 9)
      expect(y.ankleL.x).toBeCloseTo(-x.ankleR.x, 9)
    }
  }, 60_000)
})
