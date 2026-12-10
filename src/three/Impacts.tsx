import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { ConeGeometry, CylinderGeometry, Group, Mesh, MeshBasicMaterial, Quaternion, SphereGeometry, TorusGeometry, Vector3 } from 'three'
import { analyseContacts, type InfoContact } from '../anim/scene'
import type { Clip } from '../anim/types'
import type { Playback } from './playback'

/*
 * Impacts : un éclair au point touché, un anneau qui s'élargit et une flèche dans le sens
 * du coup, juste après l'instant du contact. Les points viennent de l'analyse des contacts
 * déclarés par la technique (moteur), pas d'un réglage à la main.
 */

const COULEURS: Record<string, string> = { frappe: '#ffd166', blocage: '#5eead4', saisie: '#c4b5fd' }

/** Intensité de l'éclair : monte en 20 ms, s'éteint en ~0,3 s. */
export function intensiteImpact(dt: number): number {
  if (dt < -0.02 || dt > 0.35) return 0
  if (dt < 0) return 1 + dt / 0.02
  return Math.exp(-dt / 0.09)
}

/** Ralenti autour des impacts : jusqu'à ×0,2 au moment du contact, vitesse normale ailleurs. */
export function ralentiAuxImpacts(clip: Clip): (t: number) => number {
  const instants = (clip.contacts ?? []).filter((c) => c.type !== 'saisie').map((c) => c.t)
  return (t) => {
    let k = 0
    for (const c of instants) k = Math.max(k, Math.exp(-(((t - c) / 0.1) ** 2)))
    return 1 - 0.8 * k
  }
}

const Y = new Vector3(0, 1, 0)
const LONGUEUR_FLECHE = 0.2

function Impact({ info, playback }: { info: InfoContact; playback: Playback }) {
  const groupe = useRef<Group>(null)
  const eclair = useRef<Mesh>(null)
  const anneau = useRef<Mesh>(null)
  const fleche = useRef<Group>(null)
  const couleur = COULEURS[info.contact.type] ?? COULEURS.frappe
  const mat = useMemo(
    () => ({
      eclair: new MeshBasicMaterial({ color: couleur, transparent: true, depthWrite: false }),
      anneau: new MeshBasicMaterial({ color: couleur, transparent: true, depthWrite: false }),
      fleche: new MeshBasicMaterial({ color: couleur, transparent: true, depthWrite: false, depthTest: false }),
    }),
    [couleur],
  )
  // la flèche arrive sur le point touché, dans le sens du mouvement
  const orientation = useMemo(() => new Quaternion().setFromUnitVectors(Y, info.direction), [info])
  const depart = useMemo(() => info.cible.clone().addScaledVector(info.direction, -LONGUEUR_FLECHE - 0.05), [info])

  useFrame(() => {
    const k = intensiteImpact(playback.t - info.contact.t)
    if (groupe.current) groupe.current.visible = k > 0.01
    if (k <= 0.01) return
    const dt = Math.max(0, playback.t - info.contact.t)
    // petit éclair : il ne doit pas cacher le poing (orientation visible au gros plan)
    eclair.current?.scale.setScalar(0.015 + 0.025 * k)
    mat.eclair.opacity = 0.55 * k
    anneau.current?.scale.setScalar(0.05 + dt * 0.9)
    mat.anneau.opacity = 0.7 * k
    mat.fleche.opacity = Math.min(1, 1.4 * k)
  })

  return (
    <group ref={groupe} visible={false}>
      <mesh ref={eclair} position={info.cible} material={mat.eclair} geometry={GEO.sphere} renderOrder={11} />
      <mesh ref={anneau} position={info.cible} quaternion={orientation} material={mat.anneau} geometry={GEO.anneau} renderOrder={11} />
      <group ref={fleche} position={depart} quaternion={orientation} renderOrder={12}>
        <mesh position={[0, LONGUEUR_FLECHE * 0.4, 0]} material={mat.fleche} geometry={GEO.tige} renderOrder={12} />
        <mesh position={[0, LONGUEUR_FLECHE * 0.86, 0]} material={mat.fleche} geometry={GEO.pointe} renderOrder={12} />
      </group>
    </group>
  )
}

const GEO = {
  sphere: new SphereGeometry(1, 16, 12),
  // anneau couché dans le plan perpendiculaire au coup
  anneau: new TorusGeometry(1, 0.06, 6, 32).rotateX(Math.PI / 2),
  tige: new CylinderGeometry(0.008, 0.008, LONGUEUR_FLECHE * 0.8, 8),
  pointe: new ConeGeometry(0.024, LONGUEUR_FLECHE * 0.28, 12),
}

export function Impacts({ clip, playback }: { clip: Clip; playback: Playback }) {
  const infos = useMemo(() => [...analyseContacts(clip).values()].filter((i) => i.contact.type !== 'saisie'), [clip])
  return (
    <>
      {infos.map((i) => (
        <Impact key={i.contact.id} info={i} playback={playback} />
      ))}
    </>
  )
}
