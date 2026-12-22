import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { RoundedBox } from '@react-three/drei'
import { BoxGeometry, CylinderGeometry, LatheGeometry, Object3D, Quaternion, SphereGeometry, TorusGeometry, Vector2, Vector3 } from 'three'
import { capsules, PATTE, RAYON } from '../anim/corps'
import { gardePassive } from '../anim/gardes'
import type { Scene } from '../anim/scene'
import { DIM, quatYXZ, solvePose, type Joints } from '../anim/skeleton'
import type { ActorTrack } from '../anim/types'
import type { Playback } from './playback'
import { creerTronc, poserTronc } from './tronc'

export interface Palette {
  corps: string
  articulations: string
  visage: string
}

export const PALETTES: Record<'pratiquant' | 'partenaire', Palette> = {
  pratiquant: { corps: '#5b8def', articulations: '#2d4f8f', visage: '#16213a' },
  partenaire: { corps: '#e98a4f', articulations: '#93451c', visage: '#3a1d0d' },
}

const Y = new Vector3(0, 1, 0)
const tmp = new Vector3()

type Refs = Record<string, Object3D | null>

/** Place un segment (capsule) entre deux articulations. */
function between(o: Object3D | null, a: Vector3, b: Vector3) {
  if (!o) return
  o.position.copy(a).add(b).multiplyScalar(0.5)
  o.quaternion.setFromUnitVectors(Y, tmp.copy(b).sub(a).normalize())
}

function at(o: Object3D | null, p: Vector3, q?: Quaternion, offset?: Vector3) {
  if (!o) return
  o.position.copy(p)
  if (q) {
    o.quaternion.copy(q)
    if (offset) o.position.add(tmp.copy(offset).applyQuaternion(q))
  }
}

/**
 * Volume effilé (rayon r1 en bas, r2 en haut), aux bouts arrondis : exactement la forme que
 * teste le moteur de collisions.
 */
function fuselage(r1: number, r2: number, longueur: number, tours = 18) {
  const p: Vector2[] = []
  const N = 7
  for (let i = 0; i <= N; i++) {
    const a = -Math.PI / 2 + (i / N) * (Math.PI / 2)
    p.push(new Vector2(Math.max(1e-4, r1 * Math.cos(a)), -longueur / 2 + r1 * Math.sin(a)))
  }
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * (Math.PI / 2)
    p.push(new Vector2(Math.max(1e-4, r2 * Math.cos(a)), longueur / 2 + r2 * Math.sin(a)))
  }
  return new LatheGeometry(p, tours)
}

/** Volumes dessinés tels quels ; le tronc, les mains et les pieds ont leur propre dessin. */
const dessine = (id: string) => /^(tete|cou|bras|avantBras|cuisse|jambe)[LR]?$/.test(id)

/** Doigts : place de la première articulation dans la main, et longueur des deux parties. */
const DOIGTS = 0.088
const PHALANGE1 = 0.042
const PHALANGE2 = 0.036

const HAUT_PIED = new Vector3(0, -0.047, 0.036)
const HAUT_ORTEILS = new Vector3(0, 0.016, 0.026)
const VISOR_OFFSET = new Vector3(0, 0.012, 0.072)
const Q_BELT = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2)
const BELT_OFFSET = new Vector3(0, 0.07, 0)
const KNOT_OFFSET = new Vector3(0, 0.07, 0.108)

/** Couleurs des axes de rotation (bassin, épaules). */
export const COULEUR_AXE_BASSIN = '#f2b33d'
export const COULEUR_AXE_EPAULES = '#5eead4'
/** Arête osseuse de l'avant-bras (cubitus). */
export const COULEUR_OS = '#efe6d2'
const AXE_BASSIN = 0.56
const AXE_EPAULES = 0.7
const AVANT = 0.24
const Z = new Vector3(0, 0, 1)
const tmp2 = new Vector3()

/** Place un segment de longueur donnée, centré sur `centre`, dans la direction `dir`. */
function axe(o: Object3D | null, centre: Vector3, dir: Vector3, longueur: number) {
  if (!o) return
  o.position.copy(centre)
  o.quaternion.setFromUnitVectors(Y, dir)
  o.scale.set(1, longueur, 1)
}

function apply(r: Refs, j: Joints) {
  for (const c of capsules(j)) if (dessine(c.id)) between(r[c.id], c.a, c.b)
  if (r.belt) {
    r.belt.position.copy(j.hips).add(tmp.copy(BELT_OFFSET).applyQuaternion(j.qHips))
    r.belt.quaternion.copy(j.qHips).multiply(Q_BELT)
  }
  if (r.knot) at(r.knot, tmp2.copy(j.hips).add(tmp.copy(KNOT_OFFSET).applyQuaternion(j.qHips)), j.qHips)

  // axes de rotation : ligne des hanches et ligne des épaules, avec un repère vers l'avant
  if (r.axeBassin) {
    const c = tmp2.copy(j.hipL).add(j.hipR).multiplyScalar(0.5)
    axe(r.axeBassin, c, tmp.copy(j.hipL).sub(j.hipR).normalize(), AXE_BASSIN)
    const avant = tmp.copy(Z).applyQuaternion(j.qHips)
    axe(r.avantBassin, c.clone().addScaledVector(avant, AVANT / 2), avant, AVANT)
  }
  if (r.axeEpaules) {
    const c = tmp2.copy(j.shoulderL).add(j.shoulderR).multiplyScalar(0.5)
    axe(r.axeEpaules, c, tmp.copy(j.shoulderL).sub(j.shoulderR).normalize(), AXE_EPAULES)
    const avant = tmp.copy(Z).applyQuaternion(j.qChest)
    axe(r.avantEpaules, c.clone().addScaledVector(avant, AVANT / 2), avant, AVANT)
  }
  if (r.epaules) {
    between(r.epaules, j.shoulderL, j.shoulderR)
    r.epaules.scale.set(1, j.shoulderL.distanceTo(j.shoulderR), 1)
  }
  at(r.visor, j.head, j.qHead, VISOR_OFFSET)

  for (const s of ['L', 'R'] as const) {
    const sh = s === 'L' ? j.shoulderL : j.shoulderR
    const el = s === 'L' ? j.elbowL : j.elbowR
    const wr = s === 'L' ? j.wristL : j.wristR
    const qf = s === 'L' ? j.qFistL : j.qFistR
    const qa = s === 'L' ? j.qForeArmL : j.qForeArmR
    const ferme = s === 'L' ? j.fermetureL : j.fermetureR
    const kn = s === 'L' ? j.kneeL : j.kneeR
    const an = s === 'L' ? j.ankleL : j.ankleR
    const qft = s === 'L' ? j.qFootL : j.qFootR
    const pad = s === 'L' ? j.padL : j.padR
    // l'avant-bras suit sa rotation propre (pronation / supination) : son arête osseuse se voit
    at(r[`os${s}`], tmp2.copy(el).add(wr).multiplyScalar(0.5), qa)
    at(r[`elbow${s}`], el)
    at(r[`shoulder${s}`], sh)
    at(r[`hand${s}`], wr, qf)
    // doigts et pouce : tendus, repliés autour de ce qu'ils tiennent, ou fermés en poing
    const sens = s === 'L' ? -1 : 1
    if (r[`doigts${s}`]) r[`doigts${s}`]!.rotation.y = sens * ferme * 1.5
    if (r[`phalanges${s}`]) r[`phalanges${s}`]!.rotation.y = sens * ferme * 1.75
    // en fin de fermeture, les doigts remplissent la paume et le pouce se couche en travers, par-dessus
    const poing = Math.min(1, Math.max(0, (ferme - 0.65) / 0.35))
    const pouce = r[`pouce${s}`]
    if (pouce) {
      pouce.rotation.set(-0.75 * (1 - ferme) + 1.25 * poing, sens * (0.25 + 0.75 * ferme) * (1 - poing), 0)
      pouce.position.set(sens * (0.014 + 0.036 * poing), 0.036 - 0.004 * poing, 0.03 + 0.03 * poing)
    }
    const creux = r[`creux${s}`]
    if (creux) {
      creux.visible = poing > 0.02
      creux.scale.setScalar(Math.max(0.02, poing))
    }
    at(r[`knee${s}`], kn)
    at(r[`cheville${s}`], an)
    at(r[`foot${s}`], an, qft, HAUT_PIED)
    at(r[`orteils${s}`], s === 'L' ? j.balleL : j.balleR, s === 'L' ? j.qOrteilsL : j.qOrteilsR, HAUT_ORTEILS)
    const padObj = r[`pad${s}`]
    if (padObj) {
      padObj.visible = !!pad
      if (pad) {
        padObj.position.copy(pad.pos).addScaledVector(pad.normal, PATTE.ecart)
        padObj.quaternion.setFromUnitVectors(Y, pad.normal)
      }
    }
  }
}

interface Props {
  track: ActorTrack
  playback: Playback
  /** Scène résolue (tous les acteurs, cibles relatives et reculs compris) à l'instant donné. */
  scene: (t: number) => Scene
  palette: Palette
  ceinture?: string
  /** Affiche les axes des hanches et des épaules (pour voir la rotation). */
  axes?: boolean
  /** Rendu semi-transparent (quand l'acteur masque l'autre dans la vue choisie). */
  fantome?: boolean
}

export function Mannequin({ track, playback, scene, palette, ceinture, axes, fantome }: Props) {
  const r = useRef<Refs>({})
  const set = (k: string) => (o: Object3D | null) => {
    r.current[k] = o
  }

  const geo = useMemo(
    () => ({
      // chaque volume testé par le moteur, avec ses rayons et sa longueur
      corps: capsules(solvePose(gardePassive()))
        .filter((c) => dessine(c.id))
        .map((c) => ({ id: c.id, geo: fuselage(c.r, c.r2, c.a.distanceTo(c.b)) })),
      epaules: new CylinderGeometry(RAYON.epaules, RAYON.epaules, 1, 18),
      // arête du cubitus (côté auriculaire) : la partie osseuse qu'on ne présente pas au coup
      cubitus: new BoxGeometry(0.012, 0.008, DIM.foreArm * 0.72).rotateX(-0.045),
      tronc: creerTronc(),
      joint: new SphereGeometry(1, 16, 12),
      pad: new CylinderGeometry(PATTE.rayon, PATTE.rayon, PATTE.epaisseur, 24),
      belt: new TorusGeometry(0.137, 0.02, 8, 28),
      axe: new CylinderGeometry(0.008, 0.008, 1, 8),
    }),
    [],
  )

  const placement = useMemo(
    () => ({ pos: track.placement.pos, q: quatYXZ(track.placement.yaw) }),
    [track.placement],
  )

  useFrame(() => {
    const a = scene(playback.t).get(track.id)
    if (!a) return
    apply(r.current, a.local)
    poserTronc(geo.tronc, a.local)
  })

  const transparence = fantome ? { transparent: true, opacity: 0.28, depthWrite: false } : {}
  const corps = <meshStandardMaterial color={palette.corps} roughness={0.55} metalness={0.05} {...transparence} />
  const sombre = <meshStandardMaterial color={palette.articulations} roughness={0.6} {...transparence} />

  const side = (s: 'L' | 'R') => (
    <group key={s}>
      <group ref={set(`os${s}`)}>
        <mesh geometry={geo.cubitus} position={[0, -0.034, 0.012]}>
          <meshStandardMaterial color={COULEUR_OS} roughness={0.7} {...transparence} />
        </mesh>
      </group>
      <mesh ref={set(`elbow${s}`)} geometry={geo.joint} scale={0.0425} castShadow>
        {sombre}
      </mesh>
      <mesh ref={set(`shoulder${s}`)} geometry={geo.joint} scale={0.057} castShadow>
        {corps}
      </mesh>
      <group ref={set(`hand${s}`)}>
        {/* paume */}
        <RoundedBox args={[0.032, 0.08, 0.1]} radius={0.014} smoothness={3} position={[0, 0, 0.045]} castShadow>
          {sombre}
        </RoundedBox>
        {/* doigts : deux parties articulées, côté paume */}
        <group ref={set(`doigts${s}`)} position={[0, 0, DOIGTS]}>
          <RoundedBox args={[0.025, 0.078, PHALANGE1 + 0.012]} radius={0.011} smoothness={2} position={[0, 0, PHALANGE1 / 2]} castShadow>
            {sombre}
          </RoundedBox>
          <group ref={set(`phalanges${s}`)} position={[0, 0, PHALANGE1]}>
            <RoundedBox args={[0.022, 0.076, PHALANGE2 + 0.012]} radius={0.01} smoothness={2} position={[0, 0, PHALANGE2 / 2]} castShadow>
              {sombre}
            </RoundedBox>
          </group>
        </group>
        {/* creux de la main, rempli quand le poing est fermé */}
        <group ref={set(`creux${s}`)} position={[(s === 'L' ? -1 : 1) * 0.027, 0, 0.072]}>
          <RoundedBox args={[0.042, 0.074, 0.062]} radius={0.012} smoothness={2} castShadow>
            {sombre}
          </RoundedBox>
        </group>
        {/* pouce : on voit si le poing est vertical, horizontal ou paume vers soi */}
        <group ref={set(`pouce${s}`)} position={[(s === 'L' ? -1 : 1) * 0.014, 0.036, 0.03]}>
          <RoundedBox args={[0.024, 0.022, 0.066]} radius={0.01} smoothness={2} position={[0, 0, 0.026]} castShadow>
            {corps}
          </RoundedBox>
        </group>
      </group>
      <mesh ref={set(`knee${s}`)} geometry={geo.joint} scale={0.0555} castShadow>
        {sombre}
      </mesh>
      <mesh ref={set(`cheville${s}`)} geometry={geo.joint} scale={0.039} castShadow>
        {sombre}
      </mesh>
      {/* pied en deux parties : les orteils restent à plat quand le talon se lève */}
      <group ref={set(`foot${s}`)}>
        <RoundedBox args={[0.086, 0.064, 0.19]} radius={0.026} smoothness={3} castShadow>
          {sombre}
        </RoundedBox>
      </group>
      <group ref={set(`orteils${s}`)}>
        <RoundedBox args={[0.086, 0.032, 0.074]} radius={0.014} smoothness={3} castShadow>
          {sombre}
        </RoundedBox>
      </group>
      <mesh ref={set(`pad${s}`)} geometry={geo.pad} castShadow visible={false}>
        <meshStandardMaterial color="#c0392b" roughness={0.7} {...(fantome ? { transparent: true, opacity: 0.55 } : {})} />
      </mesh>
    </group>
  )

  return (
    <group position={placement.pos} quaternion={placement.q}>
      {geo.corps.map((c) => (
        <mesh key={c.id} ref={set(c.id)} geometry={c.geo} castShadow>
          {corps}
        </mesh>
      ))}
      {/* la peau du tronc change de forme : ses limites ne sont pas recalculées, elle reste affichée */}
      <mesh geometry={geo.tronc} castShadow frustumCulled={false}>
        {corps}
      </mesh>
      <mesh ref={set('epaules')} geometry={geo.epaules} castShadow>
        {corps}
      </mesh>
      {ceinture && (
        <mesh ref={set('belt')} geometry={geo.belt} scale={[1.08, 0.76, 1]}>
          <meshStandardMaterial color={ceinture} roughness={0.8} />
        </mesh>
      )}
      {ceinture && (
        // nœud de ceinture : indique vers où regardent les hanches
        <group ref={set('knot')}>
          <RoundedBox args={[0.05, 0.036, 0.026]} radius={0.01} smoothness={2}>
            <meshStandardMaterial color={ceinture} roughness={0.8} />
          </RoundedBox>
          <mesh position={[0.016, -0.055, 0.006]} rotation={[0, 0, 0.2]}>
            <boxGeometry args={[0.022, 0.09, 0.01]} />
            <meshStandardMaterial color={ceinture} roughness={0.8} />
          </mesh>
          <mesh position={[-0.016, -0.055, 0.006]} rotation={[0, 0, -0.2]}>
            <boxGeometry args={[0.022, 0.09, 0.01]} />
            <meshStandardMaterial color={ceinture} roughness={0.8} />
          </mesh>
        </group>
      )}
      {axes &&
        (
          [
            ['axeBassin', COULEUR_AXE_BASSIN],
            ['avantBassin', COULEUR_AXE_BASSIN],
            ['axeEpaules', COULEUR_AXE_EPAULES],
            ['avantEpaules', COULEUR_AXE_EPAULES],
          ] as const
        ).map(([k, couleur]) => (
          <mesh key={k} ref={set(k)} geometry={geo.axe} renderOrder={10}>
            <meshBasicMaterial color={couleur} depthTest={false} transparent opacity={0.95} />
          </mesh>
        ))}
      <group ref={set('visor')}>
        <RoundedBox args={[0.125, 0.042, 0.04]} radius={0.015} smoothness={2}>
          <meshStandardMaterial color={palette.visage} roughness={0.3} {...transparence} />
        </RoundedBox>
      </group>
      {side('L')}
      {side('R')}
    </group>
  )
}
