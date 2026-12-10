import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { RoundedBox } from '@react-three/drei'
import { BoxGeometry, CapsuleGeometry, CylinderGeometry, Object3D, Quaternion, SphereGeometry, TorusGeometry, Vector3 } from 'three'
import { PATTE, RAYON } from '../anim/corps'
import type { Scene } from '../anim/scene'
import { DIM, quatYXZ, type Joints } from '../anim/skeleton'
import type { ActorTrack } from '../anim/types'
import type { Playback } from './playback'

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

const FIST_OFFSET = new Vector3(0, 0, 0.055)
const PALM_OFFSET = new Vector3(0, 0, 0.085)
const GRIP_OFFSET = new Vector3(0, 0, 0.06)
const FOOT_OFFSET = new Vector3(0, -0.05, 0.06)
const CHEST_OFFSET = new Vector3(0, -0.14, 0)
const VISOR_OFFSET = new Vector3(0, 0.01, 0.085)
const Q_BELT = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2)
const BELT_OFFSET = new Vector3(0, 0.06, 0)
const KNOT_OFFSET = new Vector3(0, 0.06, 0.112)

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
  at(r.pelvis, j.hips, j.qHips, new Vector3(0, 0.02, 0))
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
  between(r.abdomen, j.hips, j.waist)
  between(r.lombaires, j.waist, j.spineMid)
  at(r.chest, j.chest, j.qChest, CHEST_OFFSET)
  between(r.shoulders, j.shoulderL, j.shoulderR)
  between(r.neck, j.chest, j.neck)
  at(r.head, j.head, j.qHead)
  at(r.visor, j.head, j.qHead, VISOR_OFFSET)

  for (const s of ['L', 'R'] as const) {
    const sh = s === 'L' ? j.shoulderL : j.shoulderR
    const el = s === 'L' ? j.elbowL : j.elbowR
    const wr = s === 'L' ? j.wristL : j.wristR
    const qf = s === 'L' ? j.qFistL : j.qFistR
    const qa = s === 'L' ? j.qForeArmL : j.qForeArmR
    const main = s === 'L' ? j.mainL : j.mainR
    const hip = s === 'L' ? j.hipL : j.hipR
    const kn = s === 'L' ? j.kneeL : j.kneeR
    const an = s === 'L' ? j.ankleL : j.ankleR
    const qft = s === 'L' ? j.qFootL : j.qFootR
    const pad = s === 'L' ? j.padL : j.padR
    between(r[`upperArm${s}`], sh, el)
    // l'avant-bras suit sa rotation propre (pronation / supination) : son arête osseuse se voit
    at(r[`foreArm${s}`], tmp2.copy(el).add(wr).multiplyScalar(0.5), qa)
    at(r[`elbow${s}`], el)
    at(r[`shoulder${s}`], sh)
    at(r[`fist${s}`], wr, qf, FIST_OFFSET)
    at(r[`palm${s}`], wr, qf, PALM_OFFSET)
    at(r[`grip${s}`], wr, qf, GRIP_OFFSET)
    if (r[`fist${s}`]) r[`fist${s}`]!.visible = main === 'poing'
    if (r[`palm${s}`]) r[`palm${s}`]!.visible = main === 'ouverte'
    if (r[`grip${s}`]) r[`grip${s}`]!.visible = main === 'saisie'
    between(r[`thigh${s}`], hip, kn)
    between(r[`shin${s}`], kn, an)
    at(r[`knee${s}`], kn)
    at(r[`foot${s}`], an, qft, FOOT_OFFSET)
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
      // mêmes rayons que les volumes de collision (corps.ts)
      upperArm: new CapsuleGeometry(RAYON.bras, DIM.upperArm - 0.04, 6, 12),
      // avant-bras couché sur l'axe Z de son repère (coude → poignet)
      foreArm: new CapsuleGeometry(RAYON.avantBras, DIM.foreArm - 0.04, 6, 12).rotateX(Math.PI / 2),
      // arête du cubitus (côté auriculaire) : la partie osseuse qu'on ne présente pas au coup
      cubitus: new BoxGeometry(0.014, 0.008, DIM.foreArm * 0.72),
      thigh: new CapsuleGeometry(RAYON.cuisse, DIM.thigh - 0.06, 6, 14),
      shin: new CapsuleGeometry(RAYON.jambe, DIM.shin - 0.06, 6, 12),
      abdomen: new CapsuleGeometry(RAYON.abdomen, DIM.waist, 6, 16),
      lombaires: new CapsuleGeometry(RAYON.lombaires, DIM.spine / 2, 6, 16),
      shoulders: new CapsuleGeometry(RAYON.epaules, DIM.shoulderHalf * 2 - 0.02, 6, 12),
      neck: new CapsuleGeometry(RAYON.cou, DIM.neck + 0.04, 4, 10),
      joint: new SphereGeometry(1, 16, 12),
      pad: new CylinderGeometry(PATTE.rayon, PATTE.rayon, PATTE.epaisseur, 24),
      belt: new TorusGeometry(0.14, 0.022, 8, 28),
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
    if (a) apply(r.current, a.local)
  })

  const transparence = fantome ? { transparent: true, opacity: 0.28, depthWrite: false } : {}
  const corps = <meshStandardMaterial color={palette.corps} roughness={0.55} metalness={0.05} {...transparence} />
  const sombre = <meshStandardMaterial color={palette.articulations} roughness={0.6} {...transparence} />

  const side = (s: 'L' | 'R') => (
    <group key={s}>
      <mesh ref={set(`upperArm${s}`)} geometry={geo.upperArm} castShadow>
        {corps}
      </mesh>
      <group ref={set(`foreArm${s}`)}>
        <mesh geometry={geo.foreArm} castShadow>
          {corps}
        </mesh>
        <mesh geometry={geo.cubitus} position={[0, -RAYON.avantBras + 0.002, 0.01]}>
          <meshStandardMaterial color={COULEUR_OS} roughness={0.7} {...transparence} />
        </mesh>
      </group>
      <mesh ref={set(`elbow${s}`)} geometry={geo.joint} scale={0.044} castShadow>
        {sombre}
      </mesh>
      <mesh ref={set(`shoulder${s}`)} geometry={geo.joint} scale={0.06} castShadow>
        {corps}
      </mesh>
      <group ref={set(`fist${s}`)}>
        <RoundedBox args={[0.075, 0.09, 0.1]} radius={0.025} smoothness={3} castShadow>
          {sombre}
        </RoundedBox>
        {/* pouce, replié côté paume : on voit si le poing est vertical, horizontal ou paume vers soi */}
        <RoundedBox
          args={[0.026, 0.024, 0.066]}
          radius={0.01}
          smoothness={2}
          position={[(s === 'L' ? -1 : 1) * 0.03, 0.04, 0.012]}
          castShadow
        >
          {corps}
        </RoundedBox>
      </group>
      <group ref={set(`palm${s}`)} visible={false}>
        <RoundedBox args={[0.032, 0.085, 0.17]} radius={0.014} smoothness={3} castShadow>
          {sombre}
        </RoundedBox>
      </group>
      {/* main qui saisit : paume, doigts recourbés côté paume, pouce opposé */}
      <group ref={set(`grip${s}`)} visible={false}>
        <RoundedBox args={[0.032, 0.085, 0.1]} radius={0.014} smoothness={3} castShadow>
          {sombre}
        </RoundedBox>
        <RoundedBox args={[0.05, 0.08, 0.026]} radius={0.011} smoothness={2} position={[(s === 'L' ? -1 : 1) * 0.018, 0, 0.058]} castShadow>
          {sombre}
        </RoundedBox>
        <RoundedBox args={[0.024, 0.022, 0.06]} radius={0.009} smoothness={2} position={[(s === 'L' ? -1 : 1) * 0.026, 0.048, 0.012]} castShadow>
          {corps}
        </RoundedBox>
      </group>
      <mesh ref={set(`thigh${s}`)} geometry={geo.thigh} castShadow>
        {corps}
      </mesh>
      <mesh ref={set(`shin${s}`)} geometry={geo.shin} castShadow>
        {corps}
      </mesh>
      <mesh ref={set(`knee${s}`)} geometry={geo.joint} scale={0.056} castShadow>
        {sombre}
      </mesh>
      <group ref={set(`foot${s}`)}>
        <RoundedBox args={[0.095, 0.065, 0.25]} radius={0.025} smoothness={3} castShadow>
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
      <mesh ref={set('pelvis')} geometry={geo.joint} scale={[0.15, 0.1, 0.1]} castShadow>
        {corps}
      </mesh>
      {ceinture && (
        <mesh ref={set('belt')} geometry={geo.belt} scale={[1.05, 0.75, 1]}>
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
      <mesh ref={set('abdomen')} geometry={geo.abdomen} castShadow>
        {corps}
      </mesh>
      <mesh ref={set('lombaires')} geometry={geo.lombaires} castShadow>
        {corps}
      </mesh>
      <mesh ref={set('chest')} geometry={geo.joint} scale={[0.17, 0.2, 0.11]} castShadow>
        {corps}
      </mesh>
      <mesh ref={set('shoulders')} geometry={geo.shoulders} castShadow>
        {corps}
      </mesh>
      <mesh ref={set('neck')} geometry={geo.neck} castShadow>
        {corps}
      </mesh>
      <mesh ref={set('head')} geometry={geo.joint} scale={[0.092, 0.112, 0.1]} castShadow>
        {corps}
      </mesh>
      <group ref={set('visor')}>
        <RoundedBox args={[0.13, 0.045, 0.04]} radius={0.015} smoothness={2}>
          <meshStandardMaterial color={palette.visage} roughness={0.3} {...transparence} />
        </RoundedBox>
      </group>
      {side('L')}
      {side('R')}
    </group>
  )
}
