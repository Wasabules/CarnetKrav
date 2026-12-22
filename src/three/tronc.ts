import { BufferAttribute, BufferGeometry, Quaternion, Vector3 } from 'three'
import { DEMI_LARGEUR, RAYON } from '../anim/corps'
import type { Joints } from '../anim/skeleton'

/*
 * Peau du tronc : une seule enveloppe continue, du bassin à la base du cou, tendue sur les volumes
 * que teste le moteur (bassin, taille, abdomen, côtes, thorax). Elle plie et vrille avec la colonne.
 */

/** Section du tronc : centre, orientation, demi-largeur et demi-épaisseur (m). */
type Section = (j: Joints) => [origine: Vector3, q: Quaternion, y: number, largeur: number, epaisseur: number]

const L = DEMI_LARGEUR
const SECTIONS: Section[] = [
  (j) => [j.hips, j.qHips, -0.1, 0.05, 0.045],
  (j) => [j.hips, j.qHips, -0.07, 0.125, 0.085],
  (j) => [j.hips, j.qHips, 0.02, L.bassin + RAYON.bassin, RAYON.bassin],
  (j) => [j.waist, j.qHips, 0, L.taille + RAYON.taille - 0.004, RAYON.taille],
  (j) => [j.waist, j.qSpineMid, 0.095, L.abdomen + RAYON.abdomen, RAYON.abdomen],
  (j) => [j.chest, j.qChest, -0.21, L.cotes + RAYON.cotes, RAYON.cotes],
  (j) => [j.chest, j.qChest, -0.11, L.thorax + RAYON.thorax, RAYON.thorax],
  (j) => [j.chest, j.qChest, -0.03, 0.142, 0.086],
  (j) => [j.chest, j.qChest, 0.03, 0.072, 0.056],
  (j) => [j.chest, j.qChest, 0.05, 0.03, 0.03],
]

const TOUR = 28
/** Anneaux dessinés entre deux sections. */
const FINESSE = 4
const ANNEAUX = (SECTIONS.length - 1) * FINESSE + 1
/** Plus grand que 2 : section un peu carrée, comme un vrai torse. */
const CARRURE = 2.35

const contour = Array.from({ length: TOUR }, (_, k) => {
  const a = (2 * Math.PI * k) / TOUR
  const p = (x: number) => Math.sign(x) * Math.abs(x) ** (2 / CARRURE)
  return [p(Math.cos(a)), p(Math.sin(a))] as const
})

export function creerTronc(): BufferGeometry {
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(ANNEAUX * TOUR * 3), 3))
  g.setAttribute('normal', new BufferAttribute(new Float32Array(ANNEAUX * TOUR * 3), 3))
  const faces: number[] = []
  for (let i = 0; i + 1 < ANNEAUX; i++)
    for (let k = 0; k < TOUR; k++) {
      const a = i * TOUR + k
      const b = i * TOUR + ((k + 1) % TOUR)
      faces.push(a, a + TOUR, b, b, a + TOUR, b + TOUR)
    }
  g.setIndex(faces)
  return g
}

const points = SECTIONS.map(() => Array.from({ length: TOUR }, () => new Vector3()))

/** Replace la peau sur les articulations. */
export function poserTronc(g: BufferGeometry, j: Joints) {
  SECTIONS.forEach((s, i) => {
    const [o, q, y, largeur, epaisseur] = s(j)
    contour.forEach(([x, z], k) => points[i][k].set(x * largeur, y, z * epaisseur).applyQuaternion(q).add(o))
  })
  const pos = g.getAttribute('position') as BufferAttribute
  const n = SECTIONS.length
  for (let a = 0; a < ANNEAUX; a++) {
    const i = Math.min(Math.floor(a / FINESSE), n - 2)
    const u = a / FINESSE - i
    // courbe lisse qui passe par les sections (Catmull-Rom)
    const w = [((2 - u) * u - 1) * u * 0.5, ((3 * u - 5) * u * u + 2) * 0.5, ((4 - 3 * u) * u + 1) * u * 0.5, (u - 1) * u * u * 0.5]
    const p = [points[Math.max(0, i - 1)], points[i], points[i + 1], points[Math.min(n - 1, i + 2)]]
    for (let k = 0; k < TOUR; k++) {
      let x = 0
      let y = 0
      let z = 0
      for (let m = 0; m < 4; m++) {
        x += w[m] * p[m][k].x
        y += w[m] * p[m][k].y
        z += w[m] * p[m][k].z
      }
      pos.setXYZ(a * TOUR + k, x, y, z)
    }
  }
  pos.needsUpdate = true
  g.computeVertexNormals()
}
