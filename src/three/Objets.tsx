import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Vector3, type Group } from 'three'
import { DIMENSIONS, etatObjet } from '../anim/objets'
import type { Scene } from '../anim/scene'
import type { Objet } from '../anim/types'
import type { Playback } from './playback'

/*
 * Objets tenus en main (bâton, couteau, pistolet d'entraînement), dessinés dans le repère du
 * poing qui les tient : y = axe pouce, z = vers l'avant de la main (voir anim/objets.ts).
 */

function Baton() {
  const d = DIMENSIONS.baton
  return (
    <mesh position={[0, d.longueur / 2 - d.prise, 0]} castShadow>
      <cylinderGeometry args={[d.rayon, d.rayon * 1.1, d.longueur, 12]} />
      <meshStandardMaterial color="#9a6a3c" roughness={0.75} />
    </mesh>
  )
}

function Couteau() {
  const d = DIMENSIONS.couteau
  return (
    <>
      <mesh castShadow>
        <boxGeometry args={[0.022, d.manche, 0.03]} />
        <meshStandardMaterial color="#1d1f24" roughness={0.6} />
      </mesh>
      {/* lame d'entraînement : tranchant vers l'avant de la main */}
      <mesh position={[0, d.manche / 2 + d.lame / 2, 0.004]} castShadow>
        <boxGeometry args={[0.004, d.lame, 0.026]} />
        <meshStandardMaterial color="#c9d1db" roughness={0.3} metalness={0.4} />
      </mesh>
    </>
  )
}

function Pistolet() {
  const d = DIMENSIONS.pistolet
  // pistolet d'entraînement (bleu) : poignée dans le poing, canon au-dessus du pouce
  return (
    <>
      <mesh position={[0, 0.01, -0.005]} rotation-x={-0.25} castShadow>
        <boxGeometry args={[0.03, 0.1, 0.045]} />
        <meshStandardMaterial color="#2f62c9" roughness={0.55} />
      </mesh>
      <mesh position={[0, d.hauteur, -0.03 + d.canon / 2]} castShadow>
        <boxGeometry args={[0.03, 0.035, d.canon]} />
        <meshStandardMaterial color="#2f62c9" roughness={0.55} />
      </mesh>
    </>
  )
}

const axe = new Vector3()

const MODELES = { baton: Baton, couteau: Couteau, pistolet: Pistolet } as const

function ObjetTenu({ objet, playback, scene }: { objet: Objet; playback: Playback; scene: (t: number) => Scene }) {
  const ref = useRef<Group>(null)
  useFrame(() => {
    const g = ref.current
    if (!g) return
    const e = etatObjet(objet, scene(playback.t), playback.t)
    g.visible = !!e
    if (!e) return
    g.position.copy(e.centre)
    // bâton repris plus haut (désarmement) : il est tenu plus loin de son bout arrière
    if (objet.type === 'baton') g.position.addScaledVector(axe.copy(e.pointe).sub(e.base).normalize(), DIMENSIONS.baton.prise - e.centre.distanceTo(e.base))
    g.quaternion.copy(e.q)
  })
  const Modele = MODELES[objet.type]
  return (
    <group ref={ref}>
      <Modele />
    </group>
  )
}

export function Objets({ objets, playback, scene }: { objets: Objet[]; playback: Playback; scene: (t: number) => Scene }) {
  return (
    <>
      {objets.map((o) => (
        <ObjetTenu key={o.id} objet={o} playback={playback} scene={scene} />
      ))}
    </>
  )
}
