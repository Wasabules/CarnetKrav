/*
 * Courbes du mouvement : passage par les clés sans à-coup, lissages, et le petit système
 * linéaire qui sert à l'équilibre. Tout est calculé sur des suites de nombres.
 */

/** Images par seconde du mouvement calculé, et durée d'une image (s). */
export const CADENCE = 100
export const PAS = 1 / CADENCE

export const borner = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x)
export const melange = (a: number, b: number, u: number) => a + (b - a) * u

/** Passage progressif de 0 à 1, vitesse nulle aux deux bouts. */
export const doux = (u: number) => {
  const x = borner(u, 0, 1)
  return x * x * (3 - 2 * x)
}

/** Geste naturel d'un point à un autre (à-coup minimal) : départ et arrivée arrêtés, sans secousse. */
export const geste = (u: number) => {
  const x = borner(u, 0, 1)
  return x * x * x * (10 + x * (6 * x - 15))
}

/**
 * Courbe qui passe par les points (ts, xs) sans les dépasser (Fritsch–Carlson) : la vitesse n'est
 * nulle qu'aux deux bouts, aux changements de sens et quand deux points de suite sont égaux.
 * `chocs` : instants où le mouvement est arrêté net (un poing sur sa cible) : la vitesse d'arrivée
 * est gardée jusqu'au bout au lieu de freiner avant.
 */
export function courbe(ts: number[], xs: number[], chocs: number[] = []): (t: number) => number {
  const n = ts.length
  if (n === 1) return () => xs[0]
  const h: number[] = []
  const pente: number[] = []
  for (let i = 0; i < n - 1; i++) {
    h.push(ts[i + 1] - ts[i])
    pente.push((xs[i + 1] - xs[i]) / h[i])
  }
  const entree = Array<number>(n).fill(0)
  const sortie = Array<number>(n).fill(0)
  for (let i = 1; i < n - 1; i++) {
    const a = pente[i - 1]
    const b = pente[i]
    if (chocs.some((c) => Math.abs(c - ts[i]) < 1e-6)) {
      entree[i] = a * 1.15
      sortie[i] = 0
    } else if (a * b > 0) {
      const w1 = 2 * h[i] + h[i - 1]
      const w2 = h[i] + 2 * h[i - 1]
      entree[i] = sortie[i] = (w1 + w2) / (w1 / a + w2 / b)
    }
  }
  return (t) => {
    if (t <= ts[0]) return xs[0]
    if (t >= ts[n - 1]) return xs[n - 1]
    let i = 0
    while (ts[i + 1] < t) i++
    const u = (t - ts[i]) / h[i]
    const u2 = u * u
    const u3 = u2 * u
    return (
      (2 * u3 - 3 * u2 + 1) * xs[i] + (u3 - 2 * u2 + u) * h[i] * sortie[i] + (3 * u2 - 2 * u3) * xs[i + 1] + (u3 - u2) * h[i] * entree[i + 1]
    )
  }
}

/** Lissage gaussien (σ en images). Aux bords, la suite est prolongée par sa valeur extrême. */
export function lisser(x: number[], sigma: number): number[] {
  if (sigma <= 0 || x.length < 2) return x.slice()
  const r = Math.ceil(3 * sigma)
  const k: number[] = []
  let somme = 0
  for (let i = -r; i <= r; i++) {
    const w = Math.exp((-i * i) / (2 * sigma * sigma))
    k.push(w)
    somme += w
  }
  const n = x.length
  return x.map((_, i) => {
    let s = 0
    for (let j = -r; j <= r; j++) s += k[j + r] * x[borner(i + j, 0, n - 1)]
    return s / somme
  })
}

/**
 * Lissage d'un geste arrêté par des chocs : chaque morceau est lissé à part, et prolongé par symétrie
 * à ses bouts, ce qui garde sa position et sa vitesse à l'instant du choc.
 */
export function lisserEntreChocs(x: number[], sigma: number, chocs: number[]): number[] {
  const bords = [0, ...chocs.map((c) => Math.round(c * CADENCE)).filter((i) => i > 0 && i < x.length - 1), x.length - 1].sort((a, b) => a - b)
  const out = x.slice()
  const r = Math.ceil(3 * sigma)
  for (let k = 0; k + 1 < bords.length; k++) {
    const [a, b] = [bords[k], bords[k + 1]]
    if (b - a < 3) continue
    const lire = (i: number) => (i < a ? 2 * x[a] - x[Math.min(b, 2 * a - i)] : i > b ? 2 * x[b] - x[Math.max(a, 2 * b - i)] : x[i])
    const morceau = Array.from({ length: b - a + 1 + 2 * r }, (_, i) => lire(a - r + i))
    const l = lisser(morceau, sigma)
    for (let i = a; i <= b; i++) out[i] = l[i - a + r]
  }
  return out
}

/**
 * Enveloppe douce au-dessus d'une suite de besoins (par ex. la hauteur dont il faut lever un
 * talon) : jamais en dessous du besoin, et sans à-coup (elle s'y prend à l'avance).
 */
export function couvrir(x: number[], sigma: number): number[] {
  if (!x.some((v) => v > 0)) return x.slice()
  const n = x.length
  const r = Math.ceil(3 * sigma)
  const large = x.map((_, i) => {
    let m = 0
    for (let j = Math.max(0, i - r); j <= Math.min(n - 1, i + r); j++) if (x[j] > m) m = x[j]
    return m
  })
  return lisser(large, sigma)
}

/**
 * Résout k·c − a·(accélération de c) = e, sans vitesse aux deux bouts : le déplacement `c` du bassin
 * qui déplace la poussée du sol de `e`. Le système (tridiagonal, symétrique) est factorisé une fois.
 */
export function solveurAppui(n: number, k: number, a: number): (e: Float64Array, c: Float64Array) => void {
  const cp = new Float64Array(n)
  const inv = new Float64Array(n)
  for (let i = 0; i < n; i++) {
    const m = k + (i === 0 || i === n - 1 ? a : 2 * a) + (i > 0 ? a * cp[i - 1] : 0)
    inv[i] = 1 / m
    cp[i] = i < n - 1 ? -a / m : 0
  }
  return (e, c) => {
    c[0] = e[0] * inv[0]
    for (let i = 1; i < n; i++) c[i] = (e[i] + a * c[i - 1]) * inv[i]
    for (let i = n - 2; i >= 0; i--) c[i] -= cp[i] * c[i + 1]
  }
}

/** Point le plus proche dans un polygone convexe [x0, z0, x1, z1…] ; écrit dans `out`. */
export function projeter(poly: Float64Array, x: number, z: number, out: { x: number; z: number }) {
  const n = poly.length / 2
  let dedans = true
  let signe = 0
  let best = Infinity
  out.x = x
  out.z = z
  let bx = x
  let bz = z
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    const ax = poly[2 * i]
    const az = poly[2 * i + 1]
    const dx = poly[2 * j] - ax
    const dz = poly[2 * j + 1] - az
    const croix = dx * (z - az) - dz * (x - ax)
    if (Math.abs(croix) > 1e-12) {
      if (signe && Math.sign(croix) !== signe) dedans = false
      signe ||= Math.sign(croix)
    }
    const l = dx * dx + dz * dz
    const u = l > 1e-12 ? borner(((x - ax) * dx + (z - az) * dz) / l, 0, 1) : 0
    const px = ax + u * dx
    const pz = az + u * dz
    const d = (px - x) ** 2 + (pz - z) ** 2
    if (d < best) {
      best = d
      bx = px
      bz = pz
    }
  }
  if (dedans && n > 2) return
  out.x = bx
  out.z = bz
}

/**
 * Meilleur déplacement du bassin : la poussée du sol reste dans les pieds à chaque instant, et le
 * bassin est aussi près que possible de ce que demande la technique, surtout là où `poids` est
 * grand (au moment des contacts). Le corps anticipe : il bascule avant un pas, il se rattrape après.
 *
 * `p` : poussée actuelle, `poly` : surfaces d'appui (null : pas d'appui à cet instant), `c` : écart
 * actuel du bassin à la technique. Renvoie le déplacement à ajouter (gradient projeté accéléré).
 */
export function anticiper(p: [Float64Array, Float64Array], poly: (Float64Array | null)[], c: [Float64Array, Float64Array], poids: Float64Array, k: number, a: number, tours: number): [Float64Array, Float64Array] {
  const n = poids.length
  const resoudre = solveurAppui(n, k, a)
  const f = () => new Float64Array(n)
  const q: [Float64Array, Float64Array] = [f(), f()] // poussée voulue
  const y: [Float64Array, Float64Array] = [f(), f()] // point d'extrapolation
  const out = { x: 0, z: 0 }
  const borne = (i: number, x: number, z: number) => {
    out.x = x
    out.z = z
    const s = poly[i]
    if (s) projeter(s, x, z, out)
  }
  for (let i = 0; i < n; i++) {
    borne(i, p[0][i], p[1][i])
    q[0][i] = y[0][i] = out.x
    q[1][i] = y[1][i] = out.z
  }
  const e = f()
  const d = f()
  const g: [Float64Array, Float64Array] = [f(), f()]
  let max = 0
  for (const w of poids) max = Math.max(max, w)
  const pas = (k * k) / max
  let t = 1
  for (let tour = 0; tour < tours; tour++) {
    for (const m of [0, 1] as const) {
      for (let i = 0; i < n; i++) e[i] = y[m][i] - p[m][i]
      resoudre(e, d)
      for (let i = 0; i < n; i++) e[i] = poids[i] * (c[m][i] + d[i])
      resoudre(e, g[m])
    }
    const t1 = (1 + Math.sqrt(1 + 4 * t * t)) / 2
    const u = (t - 1) / t1
    t = t1
    for (let i = 0; i < n; i++) {
      borne(i, y[0][i] - pas * g[0][i], y[1][i] - pas * g[1][i])
      const [x0, z0] = [q[0][i], q[1][i]]
      q[0][i] = out.x
      q[1][i] = out.z
      y[0][i] = out.x + u * (out.x - x0)
      y[1][i] = out.z + u * (out.z - z0)
    }
  }
  // la force des jambes ne passe pas d'un bord à l'autre des pieds d'un coup
  const r: [Float64Array, Float64Array] = [f(), f()]
  for (const m of [0, 1] as const) {
    for (let i = 0; i < n; i++) e[i] = 0.25 * q[m][Math.max(0, i - 1)] + 0.5 * q[m][i] + 0.25 * q[m][Math.min(n - 1, i + 1)] - p[m][i]
    resoudre(e, r[m])
  }
  return r
}
