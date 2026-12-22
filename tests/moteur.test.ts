import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import { getClip } from '../src/anim/clips'
import { distanceSegments, collisions } from '../src/anim/collisions'
import { controlerClip } from '../src/anim/controles'
import { angles, capsules, equilibre, faceAvantBras, horsLimites, repere, surface } from '../src/anim/corps'
import { gardeActive, gardePassive, gardeSemiPassive, pose } from '../src/anim/gardes'
import { coudeAHauteurDuPoing, etatRegle } from '../src/anim/regles'
import { fixerMouvement } from '../src/anim/mouvement'
import { mirrorClip } from '../src/anim/sample'
import { analyseContacts, lecteurScene, scene } from '../src/anim/scene'
import { orienterObjet } from '../src/anim/objets'
import { solvePose } from '../src/anim/skeleton'
import type { Clip } from '../src/anim/types'

// Le contrôle complet de chaque démo est dans tests/demos/ (un fichier par démo, en parallèle).

describe('modèle du corps', () => {
  it('distance entre segments', () => {
    const o = new Vector3()
    expect(distanceSegments(o, new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(1, 1, 0))).toBeCloseTo(1)
    expect(distanceSegments(o, new Vector3(1, 0, 0), new Vector3(0.5, -1, 0), new Vector3(0.5, 1, 0))).toBeCloseTo(0)
    expect(distanceSegments(o, o, new Vector3(2, 0, 0), new Vector3(3, 0, 0))).toBeCloseTo(2)
  })

  it('les gardes écrites ne se croisent pas : bras contre le corps, pas dedans', () => {
    for (const p of [0, 0.25, 0.4, 0.5, 0.6, 0.75, 0.9, 1].map(gardeActive).concat(gardePassive(), gardeSemiPassive())) {
      const clip: Clip = { id: 'garde', titre: '', duree: 1, etapes: [], acteurs: [{ id: 'a', label: 'A', role: 'pratiquant', placement: { pos: [0, 0, 0], yaw: 0 }, keys: [{ t: 0, pose: p }] }] }
      expect(collisions(clip, scene(clip, 0, { voulu: true }), 0)).toEqual([])
    }
  })

  it('la garde est stable : centre de gravité au-dessus des appuis', () => {
    // talon arrière levé, l'appui est une bande étroite entre les deux pieds
    expect(equilibre(solvePose(gardeActive(0.5))).marge).toBeGreaterThan(0.02)
    expect(equilibre(solvePose(gardePassive())).marge).toBeGreaterThan(0.03)
    // penché loin vers l'avant sans bouger les pieds : hors d'équilibre
    const g = gardeActive(0.5)
    const penche = pose(g, { hips: { pos: [g.hips.pos[0], g.hips.pos[1], 0.45] } })
    expect(equilibre(solvePose(penche)).marge).toBeLessThan(0)
  })

  it('repères symétriques : la mâchoire gauche est à gauche, la droite à droite', () => {
    const j = solvePose(gardePassive())
    expect(repere(j, 'machoireL').x - j.head.x).toBeGreaterThan(0.03)
    expect(repere(j, 'machoireR').x - j.head.x).toBeLessThan(-0.03)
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
    // dans la pose écrite la main est dans la tête ; dans le mouvement joué, le moteur l'en a sortie
    const dedans = (voulu: boolean) => collisions(clip, scene(clip, 0, { voulu }), 0).some((x) => [x.a.volume, x.b.volume].sort().join() === 'mainL,tete')
    expect(dedans(true)).toBe(true)
    expect(dedans(false)).toBe(false)
    // chaque segment du corps a son volume, une seule fois
    const ids = capsules(j).map((x) => x.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const id of ['tete', 'mainL', 'avantBrasL', 'brasL', 'cuisseL', 'jambeL', 'piedL', 'orteilsL']) expect(ids).toContain(id)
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

  it('une main qui saisit un poignet le tient pendant qu’il bouge', () => {
    const autre = pose(g, { handR: { pos: [-0.25, 1.3, 0.35] } })
    const clip: Clip = {
      id: 'saisie',
      titre: '',
      duree: 1,
      etapes: [],
      acteurs: [
        track('attaquant', [0, 0, 0.75], 180, [{ t: 0, pose: g }, { t: 1, pose: autre }]),
        track('defenseur', [0, 0, 0], 0, [{ t: 0, pose: pose(g, { handL: { pos: [0.12, 1.35, 0.4], main: 'saisie' } }) }]),
      ],
      contacts: [{ id: 'prise', t: 0.1, jusqua: 0.9, type: 'saisie', de: { acteur: 'defenseur', surface: 'paumeL' }, sur: { acteur: 'attaquant', repere: 'poignetR' } }],
    }
    const poignet = (t: number) => scene(clip, t).get('attaquant')!.monde.wristR
    expect(poignet(0.1).distanceTo(poignet(0.9))).toBeGreaterThan(0.05)
    expect(controlerClip(clip, { regles: false }).filter((x) => x.type === 'contact' || x.type === 'collision')).toEqual([])
  })

  it('contacts des frappes : le poing arrive sur la patte, dans le sens du coup', () => {
    for (const id of ['direct-avant', 'direct-arriere', 'crochet', 'uppercut']) {
      const clip = getClip(id)!
      const [info] = [...analyseContacts(clip).values()]
      expect(info.ecart, id).toBeLessThan(0.012)
      expect(info.vitesse, id).toBeGreaterThan(1.5)
      // le poing frappe avec ses jointures : sa normale est dans le sens du mouvement
      expect(info.normale.dot(info.direction), id).toBeGreaterThan(0.3)
    }
  })

  it('la patte recule après l’impact, puis revient', () => {
    const clip = getClip('direct-avant')!
    const patte = (t: number) => scene(clip, t).get('partenaire')!.monde.wristR
    const info = analyseContacts(clip).get('impact')!
    const t = info.contact.t
    const avant = patte(t - 0.01)
    expect(patte(t + 0.06).sub(avant).dot(info.direction)).toBeGreaterThan(0.03)
    expect(patte(clip.duree).distanceTo(avant)).toBeLessThan(0.02)
  })

  it('gaucher : contacts et repères passent de l’autre côté', () => {
    const m = mirrorClip(getClip('direct-avant')!)
    expect(m.contacts![0].de.surface).toBe('phalangesR')
    expect(m.contacts![0].sur.repere).toBe('patteL')
    expect([...analyseContacts(m).values()][0].ecart).toBeLessThan(0.012)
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
    const t = clip.contacts![0].t
    const [p0, ...autres] = clip.acteurs
    const keys = p0.keys.map((k) => (Math.abs(k.t - t) < 0.06 ? { ...k, pose: pose(k.pose, { handL: { elbow: [0.4, -1, 0] } }) } : k))
    const modifie: Clip = { ...clip, acteurs: [{ ...p0, keys }, ...autres] }
    const r = coudeAHauteurDuPoing('pratiquant', 'L', t, t)
    expect(etatRegle(r, clip, lecteurScene(clip), t)?.ok).toBe(true)
    expect(etatRegle(r, modifie, lecteurScene(modifie), t)?.ok).toBe(false)
  })
})

describe('mobilité réelle du corps', () => {
  const g = gardeActive(0.5)
  const acteur = (id: string, pos: [number, number, number], yaw: number, keys: Clip['acteurs'][number]['keys']) => ({
    id,
    label: id,
    role: 'partenaire' as const,
    placement: { pos, yaw },
    keys,
  })

  it('un coude demandé à un endroit impossible est replacé à la place permise la plus proche', () => {
    // coude droit vers la gauche et derrière le dos : aucune épaule ne fait ça
    const p = pose(g, { handR: { pos: [-0.1, 1.3, 0.35], elbow: [1, 0, -1] } })
    const j = solvePose(p)
    expect(j.horsConeR).toBeLessThanOrEqual(1e-6)
    expect(Math.abs(j.rotationBrasR)).toBeLessThanOrEqual(100)
    expect(j.wristR.distanceTo(new Vector3(-0.1, 1.3, 0.35))).toBeLessThan(0.01)
  })

  it('entre deux clés, le coude tourne sans se retourner', () => {
    const a = pose(g, { handR: { pos: [-0.15, 1.45, 0.3], elbow: [-1, -0.2, 0] } })
    const b = pose(g, { handR: { pos: [-0.15, 1.45, 0.3], elbow: [0.2, -1, 0.3] } })
    const clip: Clip = { id: 'coude', titre: '', duree: 1, etapes: [], acteurs: [acteur('a', [0, 0, 0], 0, [{ t: 0, pose: a }, { t: 1, pose: b }])] }
    let avant = scene(clip, 0).get('a')!.monde.elbowR
    let pire = 0
    for (let i = 1; i <= 100; i++) {
      const c = scene(clip, i / 100).get('a')!.monde.elbowR
      pire = Math.max(pire, c.distanceTo(avant))
      avant = c
    }
    // 100 pas pour un quart de tour environ : quelques millimètres par pas, jamais un saut
    expect(pire).toBeLessThan(0.01)
  })

  it('deux bras qui se croisent s’écartent au lieu de se traverser', () => {
    // la main droite de A passe en plein dans l'avant-bras gauche de B
    const passe = pose(g, { handR: { pos: [-0.12, 1.32, 0.5], elbow: [-0.3, -1, 0] } })
    const clip: Clip = {
      id: 'croiser',
      titre: '',
      duree: 1.2,
      etapes: [],
      acteurs: [acteur('b', [0, 0, 0.95], 180, [{ t: 0, pose: g }]), acteur('a', [0, 0, 0], 0, [{ t: 0, pose: g }, { t: 0.6, pose: passe }, { t: 1.2, pose: g }])],
    }
    const pire = (voulu: boolean) => {
      let m = 0
      for (let t = 0; t <= clip.duree; t += 0.02) for (const c of collisions(clip, scene(clip, t, { voulu }), t)) m = Math.max(m, c.enfoncement)
      return m
    }
    expect(pire(true)).toBeGreaterThan(0.02)
    expect(pire(false)).toBe(0)
  })

  it('un bâton rapide qui traverse un membre entre deux instants contrôlés est vu quand même', () => {
    const cote = (x: number) => orienterObjet(pose(g, { handR: { pos: [x, 1.55, 0.15], elbow: [-1, -0.5, 0] } }), 'handR', [0, -0.2, 1])
    const clip: Clip = {
      id: 'balayage',
      titre: '',
      duree: 0.1,
      etapes: [],
      acteurs: [acteur('b', [0, 0, 0], 0, [{ t: 0, pose: g }]), acteur('a', [-0.3, 0, 0.7], 180, [{ t: 0, pose: cote(0.2) }, { t: 0.1, pose: cote(-0.1) }])],
      objets: [{ id: 'baton', type: 'baton', porteurs: [{ t: 0, acteur: 'a', main: 'R' }] }],
    }
    // mouvement imposé : ici on juge le contrôle, pas le moteur (qui écarterait la main)
    const images = Array.from({ length: 11 }, (_, i) => i / 10)
    fixerMouvement(clip, new Map([['b', images.map(() => g)], ['a', images.map((u) => cote(0.2 - 0.3 * u))]]))
    const touche = (t: number) => collisions(clip, scene(clip, t), t).some((c) => c.a.volume === 'baton' && c.b.acteur === 'b')
    // aux deux instants contrôlés le bâton ne touche rien ; entre les deux, il passe à travers la main de B
    expect(touche(0)).toBe(false)
    expect(touche(0.1)).toBe(false)
    expect([0.02, 0.04, 0.05, 0.06, 0.08].some(touche)).toBe(true)
    const p = controlerClip(clip, { pas: 0.1, regles: false })
    expect(p.some((x) => x.type === 'collision' && x.detail.includes('objet.baton dans b.'))).toBe(true)
  })

  it('un coup mal visé est amené sur sa cible ; hors de portée, il est signalé', () => {
    const viser = (z: number): Clip => ({
      id: 'viser',
      titre: '',
      duree: 1,
      etapes: [],
      acteurs: [
        acteur('b', [0, 0, z], 180, [{ t: 0, pose: g }]),
        acteur('a', [0, 0, 0], 0, [{ t: 0, pose: g }, { t: 0.5, pose: pose(g, { handR: { pos: [-0.05, 1.45, 0.5], elbow: [-0.3, -1, 0] } }) }, { t: 1, pose: g }]),
      ],
      contacts: [{ id: 'coup', t: 0.5, type: 'frappe', de: { acteur: 'a', surface: 'phalangesR' }, sur: { acteur: 'b', repere: 'menton' } }],
    })
    const ecart = (c: Clip) => analyseContacts(c).get('coup')!.ecart
    expect(ecart(viser(0.75))).toBeLessThan(0.012)
    const loin = viser(1.3)
    expect(ecart(loin)).toBeGreaterThan(0.1)
    expect(controlerClip(loin, { regles: false }).some((x) => x.type === 'contact')).toBe(true)
  })

  it('le coude garde toujours quelques degrés de flexion, même vers une cible trop loin', () => {
    const j = solvePose(pose(g, { handL: { pos: [0.1, 1.4, 1.5] } }))
    expect(angles(g, j).coudeL).toBeGreaterThanOrEqual(5.9)
  })
})
