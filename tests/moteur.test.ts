import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import { CLIP_IDS, getClip } from '../src/anim/clips'
import { distanceSegments, collisions } from '../src/anim/collisions'
import { controlerClip } from '../src/anim/controles'
import { angles, capsules, equilibre, faceAvantBras, horsLimites, repere, surface } from '../src/anim/corps'
import { gardeActive, gardePassive, pose } from '../src/anim/gardes'
import { coudeAHauteurDuPoing, etatRegle } from '../src/anim/regles'
import { mirrorClip, sequence } from '../src/anim/sample'
import { analyseContacts, lecteurScene, scene } from '../src/anim/scene'
import { solvePose } from '../src/anim/skeleton'
import type { Clip } from '../src/anim/types'

const DEPARTS = ['active', 'passive', 'semi-passive'] as const
const VARIANTES: Record<string, Record<string, string>[]> = { crochet: [{}, { poing: 'horizontal' }] }

describe('contrôle complet de toutes les démos', () => {
  it('articulations, sol, collisions, contacts, équilibre et points clés : aucun problème', () => {
    const problemes: string[] = []
    for (const id of CLIP_IDS)
      for (const v of VARIANTES[id] ?? [{}])
        for (const depart of DEPARTS)
          for (const hauteur of [0, 0.5, 1]) {
            const clip = getClip(id, { depart, hauteur }, v)!
            for (const p of controlerClip(clip, { pas: 0.03 }))
              problemes.push(`${id} ${JSON.stringify(v)} ${depart} h=${hauteur} [${p.type}] ${p.detail} (t=${p.de.toFixed(2)})`)
          }
    expect(problemes).toEqual([])
  })

  it('les versions gaucher passent aussi le contrôle', () => {
    for (const id of CLIP_IDS) expect(controlerClip(mirrorClip(getClip(id)!), { pas: 0.03, regles: false }), id).toEqual([])
  })
})

describe('modèle du corps', () => {
  it('distance entre segments', () => {
    const o = new Vector3()
    expect(distanceSegments(o, new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(1, 1, 0))).toBeCloseTo(1)
    expect(distanceSegments(o, new Vector3(1, 0, 0), new Vector3(0.5, -1, 0), new Vector3(0.5, 1, 0))).toBeCloseTo(0)
    expect(distanceSegments(o, o, new Vector3(2, 0, 0), new Vector3(3, 0, 0))).toBeCloseTo(2)
  })

  it('la garde est stable : centre de gravité au-dessus des appuis', () => {
    expect(equilibre(solvePose(gardeActive(0.5))).marge).toBeGreaterThan(0.03)
    expect(equilibre(solvePose(gardePassive())).marge).toBeGreaterThan(0.03)
    // penché loin vers l'avant sans bouger les pieds : hors d'équilibre
    const g = gardeActive(0.5)
    const penche = pose(g, { hips: { pos: [g.hips.pos[0], g.hips.pos[1], 0.45] } })
    expect(equilibre(solvePose(penche)).marge).toBeLessThan(0)
  })

  it('repères symétriques : la mâchoire gauche est à gauche, la droite à droite', () => {
    const j = solvePose(gardePassive())
    expect(repere(j, 'machoireL').x).toBeGreaterThan(0.03)
    expect(repere(j, 'machoireR').x).toBeLessThan(-0.03)
    expect(repere(j, 'menton').y).toBeLessThan(j.head.y)
    expect(() => repere(j, 'inconnuL')).toThrow()
  })

  it('faces de l’avant-bras : paume vers le haut = face musculaire vers le haut', () => {
    const g = gardeActive(0.5)
    // avant-bras horizontal devant soi, coude au corps, paume vers le haut (supination)
    const p = pose(g, { handL: { pos: [0.16, 1.15, 0.33], elbow: [0.1, -1, 0], roll: -90 } })
    const j = solvePose(p)
    const haut = new Vector3(0, 1, 0)
    expect(faceAvantBras(j, 'L', haut)).toBe('musculaire')
    expect(faceAvantBras(j, 'L', haut.clone().negate())).toBe('dos')
    expect(surface(j, 'avantBrasMusculaireL').normale.y).toBeGreaterThan(0.9)
    // en position neutre (pouce en haut), c'est l'arête du radius qui est en haut
    const n = solvePose(pose(g, { handL: { pos: [0.16, 1.15, 0.33], elbow: [0.1, -1, 0], roll: 0 } }))
    expect(faceAvantBras(n, 'L', haut)).toBe('radius')
    expect(faceAvantBras(n, 'L', haut.clone().negate())).toBe('cubitus')
  })

  it('limites articulaires : une pronation impossible est signalée', () => {
    const g = gardeActive(0.5)
    const p = pose(g, { handL: { roll: 150 } })
    expect(horsLimites(p, solvePose(p)).some((h) => h.startsWith('pronationL'))).toBe(true)
    expect(horsLimites(g, solvePose(g))).toEqual([])
    expect(angles(g, solvePose(g)).coudeL).toBeGreaterThan(60)
  })

  it('collision : une main dans la tête est détectée', () => {
    const g = gardeActive(0.5)
    const j = solvePose(g)
    const p = pose(g, { handL: { pos: [j.head.x, j.head.y - 0.02, j.head.z + 0.02] } })
    const clip: Clip = { id: 'test', titre: '', duree: 1, etapes: [], acteurs: [{ id: 'a', label: 'A', role: 'pratiquant', placement: { pos: [0, 0, 0], yaw: 0 }, keys: [{ t: 0, pose: p }] }] }
    const c = collisions(clip, scene(clip, 0), 0)
    expect(c.some((x) => x.a.volume === 'mainL' && x.b.volume === 'tete')).toBe(true)
    expect(capsules(j).length).toBe(18)
  })
})

describe('scène à plusieurs acteurs', () => {
  const g = gardeActive(0.5)
  const track = (id: string, pos: [number, number, number], yaw: number, keys: Clip['acteurs'][number]['keys']) => ({
    id,
    label: id,
    role: 'partenaire' as const,
    placement: { pos, yaw },
    keys,
  })

  it('une main accrochée au poignet d’un autre acteur le suit quand il bouge', () => {
    const autre0 = g
    const autre1 = pose(g, { handR: { pos: [-0.25, 1.3, 0.35] } })
    const clip: Clip = {
      id: 'saisie',
      titre: '',
      duree: 1,
      etapes: [],
      acteurs: [
        track('attaquant', [0, 0, 0.75], 180, [
          { t: 0, pose: autre0 },
          { t: 1, pose: autre1, ease: 'linear' },
        ]),
        track('defenseur', [0, 0, 0], 0, [{ t: 0, pose: pose(g, { handL: { pos: [0, 0, 0], sur: { acteur: 'attaquant', repere: 'poignetR' } } }) }]),
      ],
    }
    for (const t of [0, 0.5, 1]) {
      const sc = scene(clip, t)
      const main = sc.get('defenseur')!.monde.wristL
      const poignet = sc.get('attaquant')!.monde.wristR
      expect(main.distanceTo(poignet), `t=${t}`).toBeLessThan(0.02)
    }
    // l'ordre de déclaration des acteurs ne compte pas
    const inverse = { ...clip, acteurs: [...clip.acteurs].reverse() }
    expect(scene(inverse, 0.5).get('defenseur')!.monde.wristL.distanceTo(scene(clip, 0.5).get('defenseur')!.monde.wristL)).toBeLessThan(1e-9)
  })

  it('contacts des frappes : le poing arrive sur la patte, dans le sens du coup', () => {
    for (const id of ['direct-avant', 'direct-arriere', 'crochet', 'uppercut']) {
      const clip = getClip(id)!
      const [info] = [...analyseContacts(clip).values()]
      expect(info.ecart, id).toBeLessThan(0.04)
      expect(info.vitesse, id).toBeGreaterThan(1.5)
      // le poing frappe avec ses jointures : sa normale est dans le sens du mouvement
      expect(info.normale.dot(info.direction), id).toBeGreaterThan(0.3)
    }
  })

  it('la patte recule après l’impact, puis revient', () => {
    const clip = getClip('direct-avant')!
    const patte = (t: number) => scene(clip, t).get('partenaire')!.monde.wristR
    const avant = patte(0.41)
    const recul = patte(0.48)
    const info = analyseContacts(clip).get('impact')!
    expect(recul.clone().sub(avant).dot(info.direction)).toBeGreaterThan(0.03)
    expect(patte(1.1).distanceTo(avant)).toBeLessThan(0.005)
  })

  it('gaucher : contacts et repères passent de l’autre côté', () => {
    const m = mirrorClip(getClip('direct-avant')!)
    expect(m.contacts![0].de.surface).toBe('phalangesR')
    expect(m.contacts![0].sur.repere).toBe('patteL')
    expect([...analyseContacts(m).values()][0].ecart).toBeLessThan(0.04)
  })

  it('enchaînement : contacts renommés et points clés reconstruits pour chaque frappe', () => {
    const e = getClip('enchainement-directs')!
    expect(e.contacts!.map((c) => c.id)).toEqual(['0-impact', '1-impact'])
    const lu = lecteurScene(e)
    for (const r of e.regles!.filter((r) => r.id.includes('contact')))
      expect(etatRegle(r, e, lu, r.de)?.ok, r.id).toBe(true)
  })

  it('une règle détecte une erreur : coude trop bas au crochet', () => {
    const clip = getClip('crochet')!
    const faux = sequence('faux', '', [clip])
    const keys = faux.acteurs[0].keys.map((k) => (k.t === 0.45 ? { ...k, pose: pose(k.pose, { handL: { elbow: [0.4, -1, 0] } }) } : k))
    const modifie: Clip = { ...faux, acteurs: [{ ...faux.acteurs[0], keys }, ...faux.acteurs.slice(1)] }
    const r = coudeAHauteurDuPoing('pratiquant', 'L', 0.45, 0.45)
    expect(etatRegle(r, clip, lecteurScene(clip), 0.45)?.ok).toBe(true)
    expect(etatRegle(r, modifie, lecteurScene(modifie), 0.45)?.ok).toBe(false)
  })
})
