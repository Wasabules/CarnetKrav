import { Component, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { CameraControls, Grid, Line } from '@react-three/drei'
import { useClipPret } from '../anim/charger'
import { getClip } from '../anim/clips'
import { isGardeConfig, type GardeConfig } from '../anim/gardes'
import { GardeReglage } from '../components/GardeReglage'
import { gardeDe, setGarde, useProgression } from '../progress/store'
import { currentStep, mirrorClip } from '../anim/sample'
import { lecteurScene, tracePoints } from '../anim/scene'
import type { Clip, Variante, Variantes } from '../anim/types'
import { Impacts, ralentiAuxImpacts } from './Impacts'
import { COULEUR_AXE_BASSIN, COULEUR_AXE_EPAULES, Mannequin, PALETTES } from './Mannequin'
import { Objets } from './Objets'
import { Playback } from './playback'
import { PointsCles } from './PointsCles'

import type { CamPreset } from './cameras'
export type { CamPreset }

export const CAMS: Record<CamPreset, { label: string; pos: [number, number, number]; target: [number, number, number] }> = {
  'trois-quarts': { label: '3/4', pos: [3.1, 1.6, 2.25], target: [0, 0.98, 0.6] },
  profil: { label: 'Profil', pos: [3.3, 1.2, 0.65], target: [0, 0.98, 0.65] },
  face: { label: 'Face', pos: [0.9, 1.5, 3.5], target: [0, 1.0, 0.3] },
  dessus: { label: 'Dessus', pos: [0.01, 3.7, 0.6], target: [0, 0.9, 0.6] },
  pratiquant: { label: 'Mes yeux', pos: [-0.35, 1.78, -1.05], target: [0.1, 1.3, 1.2] },
  // zone d'impact des poings, pour voir la rotation du poignet
  'gros-plan': { label: 'Gros plan', pos: [0.95, 1.85, 0.05], target: [0.03, 1.42, 0.6] },
}

/** Fond, lumières et sol communs au lecteur et à l'atelier. */
export function Decor() {
  return (
    <>
      <color attach="background" args={['#161b23']} />
      <fog attach="fog" args={['#161b23', 7, 14]} />
      <hemisphereLight args={['#dfe8ff', '#2a2f38', 0.9]} />
      <directionalLight
        position={[3, 6, 2.5]}
        intensity={1.6}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-3}
        shadow-camera-right={3}
        shadow-camera-top={3}
        shadow-camera-bottom={-3}
      />
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[12, 12]} />
        <meshStandardMaterial color="#1f2530" roughness={0.95} />
      </mesh>
      <Grid
        position={[0, 0.002, 0]}
        args={[12, 12]}
        cellSize={0.5}
        cellColor="#2b3341"
        sectionSize={1}
        sectionColor="#3a4456"
        fadeDistance={10}
        infiniteGrid={false}
      />
    </>
  )
}

const VITESSES = [0.25, 0.5, 1]

export function Driver({ playback }: { playback: Playback }) {
  useFrame((_, dt) => playback.tick(dt))
  return null
}

/** Sans partenaire, on recentre le cadrage sur le pratiquant (placé en z = 0). */
const DECALAGE_SOLO = -0.55

function Camera({ preset, solo, miroir, cadrage }: { preset: CamPreset; solo: boolean; miroir: boolean; cadrage?: Clip['cadrage'] }) {
  const ref = useRef<CameraControls>(null)
  const first = useRef(true)
  const hauteur = preset === 'pratiquant' ? 0 : (cadrage?.hauteur ?? 0)
  const recul = preset === 'pratiquant' ? 1 : (cadrage?.recul ?? 1)
  useEffect(() => {
    const c = CAMS[preset]
    const dz = solo && preset !== 'pratiquant' ? DECALAGE_SOLO : 0
    // en version gaucher, la caméra passe aussi de l'autre côté : on voit l'image miroir exacte
    const sx = miroir ? -1 : 1
    const p = c.pos.map((x, i) => c.target[i] + (x - c.target[i]) * recul)
    ref.current?.setLookAt(sx * p[0], p[1] + hauteur, p[2] + dz, sx * c.target[0], c.target[1] + hauteur, c.target[2] + dz, !first.current)
    first.current = false
  }, [preset, solo, miroir, hauteur, recul])
  return <CameraControls ref={ref} minDistance={1} maxDistance={8} maxPolarAngle={Math.PI * 0.495} />
}

class WebGLBoundary extends Component<{ children: ReactNode }, { erreur: boolean }> {
  state = { erreur: false }
  static getDerivedStateFromError() {
    return { erreur: true }
  }
  render() {
    if (this.state.erreur)
      return <div className="viewer-erreur">La 3D n’a pas pu démarrer sur cet appareil (WebGL indisponible).</div>
    return this.props.children
  }
}

interface Props {
  clipId: string
  ceinture?: string
  initial?: {
    t?: number
    cam?: CamPreset
    pause?: boolean
    miroir?: boolean
    axes?: boolean
    ralenti?: boolean
    garde?: Partial<GardeConfig>
    variantes?: Variantes
  }
}

export default function Viewer({ clipId, ceinture, initial }: Props) {
  const enregistree = gardeDe(useProgression())
  // Une garde passée dans l'adresse (captures, liens partagés) prime sur la garde enregistrée.
  const [locale, setLocale] = useState<GardeConfig | undefined>(() => {
    const g = { ...enregistree, ...initial?.garde }
    return initial?.garde && isGardeConfig(g) ? g : undefined
  })
  const garde = locale ?? enregistree
  const changerGarde = (g: GardeConfig) => {
    setLocale(undefined)
    setGarde(g)
  }
  const [variantes, setVariantes] = useState<Variantes>(() => initial?.variantes ?? {})
  const demande = useMemo(() => getClip(clipId, garde, variantes), [clipId, garde, variantes])
  if (!demande) return <div className="viewer-erreur">Animation introuvable : {clipId}</div>
  return (
    <Prepare
      demande={demande}
      ceinture={ceinture}
      initial={initial}
      garde={garde}
      onGarde={changerGarde}
      variantes={variantes}
      onVariante={(id, option) => setVariantes((v) => ({ ...v, [id]: option }))}
    />
  )
}

type PropsClip = {
  clip: Clip
  garde: GardeConfig
  onGarde: (g: GardeConfig) => void
  variantes: Variantes
  onVariante: (id: string, option: string) => void
  /** Le mouvement des nouveaux réglages est en préparation (on montre encore le précédent). */
  attend: boolean
} & Omit<Props, 'clipId'>

/** Attend que le mouvement soit prêt ; quand on change un réglage, l'ancien reste affiché en attendant. */
function Prepare({ demande, ...reste }: { demande: Clip } & Omit<PropsClip, 'clip' | 'attend'>) {
  const { clip, attend } = useClipPret(demande, 180)
  // autre technique : ne pas montrer l'ancienne
  if (!clip || clip.id !== demande.id)
    return (
      <div className="viewer">
        <div className="viewer-canvas viewer-attente" role="status">
          Préparation du mouvement…
        </div>
      </div>
    )
  return <ViewerClip clip={clip} attend={attend} {...reste} />
}

function ViewerClip({
  clip,
  attend,
  ceinture,
  initial,
  garde,
  onGarde,
  variantes,
  onVariante,
}: PropsClip) {
  const [miroir, setMiroir] = useState(initial?.miroir ?? false)
  const [partenaire, setPartenaire] = useState(true)
  const [trace, setTrace] = useState(true)
  const [axes, setAxes] = useState(initial?.axes ?? true)
  const [cam, setCam] = useState<CamPreset>(initial?.cam ?? 'trois-quarts')
  const [ralenti, setRalenti] = useState(initial?.ralenti ?? false)

  const shown = useMemo(() => (miroir ? mirrorClip(clip) : clip), [clip, miroir])
  const playback = useMemo(
    () => new Playback(clip.duree, initial?.t ?? 0, !(initial?.pause ?? initial?.t !== undefined)),
    // nouvelle lecture seulement quand on change de technique (pas quand on règle la garde)
    [clip.id, clip.duree],
  )
  const snap = useSyncExternalStore(playback.subscribe, playback.getSnapshot)
  // une seule résolution de la scène par image, partagée par tous les mannequins
  const lire = useMemo(() => lecteurScene(shown), [shown])
  const aImpacts = (shown.contacts ?? []).some((c) => c.type === 'frappe' || c.type === 'blocage')
  useEffect(() => {
    playback.ralenti = ralenti && aImpacts ? ralentiAuxImpacts(shown) : undefined
  }, [playback, shown, ralenti, aImpacts])
  const aPartenaire = shown.acteurs.some((a) => a.role === 'partenaire')

  const traces = useMemo(
    () =>
      (shown.traces ?? []).map((tr) => ({
        key: `${tr.acteur}-${tr.membre}-${tr.objet ?? ''}`,
        couleur: tr.couleur ?? '#f2b33d',
        points: tracePoints(shown, tr),
      })),
    [shown],
  )

  const stepIdx = currentStep(shown, snap.t)
  const step = shown.etapes[stepIdx]
  const goStep = (i: number) => {
    const s = shown.etapes[(i + shown.etapes.length) % shown.etapes.length]
    playback.setPlaying(false)
    playback.seek(s.t)
  }

  return (
    <div className="viewer">
      <div className="viewer-canvas">
        <WebGLBoundary>
          <Canvas shadows dpr={[1, 2]} camera={{ fov: 38, position: CAMS[cam].pos }} gl={{ preserveDrawingBuffer: true }}>
            <Decor />
            <Driver playback={playback} />
            {shown.acteurs
              .filter((a) => partenaire || a.role !== 'partenaire')
              .map((a) => (
                <Mannequin
                  key={a.id}
                  track={a}
                  playback={playback}
                  scene={lire}
                  palette={PALETTES[a.role]}
                  ceinture={a.role === 'pratiquant' ? ceinture : undefined}
                  axes={axes && a.role === 'pratiquant'}
                  fantome={cam === 'face' && a.role === 'partenaire'}
                />
              ))}
            {trace &&
              traces.map((tr) => (
                <Line key={tr.key} points={tr.points} color={tr.couleur} lineWidth={2.5} transparent opacity={0.85} />
              ))}
            {shown.objets && <Objets objets={shown.objets} playback={playback} scene={lire} />}
            {aImpacts && <Impacts clip={shown} playback={playback} />}
            <Camera preset={cam} solo={!aPartenaire || !partenaire} miroir={miroir} cadrage={clip.cadrage} />
          </Canvas>
        </WebGLBoundary>
        {attend && (
          <span className="viewer-maj" role="status">
            Préparation du mouvement…
          </span>
        )}
      </div>
      {step && (
        <div className="viewer-caption" aria-live="polite">
          <strong>
            {stepIdx + 1}/{shown.etapes.length} · {step.titre}
          </strong>
          <span>{step.texte}</span>
        </div>
      )}

      {/* points clés vérifiés sur le clip droitier (ils sont symétriques en gaucher) */}
      <PointsCles clip={clip} t={snap.t} />

      <div className="viewer-controls">
        <div className="row">
          <button className="btn primary" onClick={() => playback.setPlaying(!snap.playing)} aria-label={snap.playing ? 'Pause' : 'Lecture'}>
            {snap.playing ? '❚❚' : '▶'}
          </button>
          <button className="btn" onClick={() => goStep(stepIdx - 1)} aria-label="Étape précédente">
            ◀ Étape
          </button>
          <button className="btn" onClick={() => goStep(stepIdx + 1)} aria-label="Étape suivante">
            Étape ▶
          </button>
          <input
            className="scrub"
            type="range"
            min={0}
            max={clip.duree}
            step={0.01}
            value={snap.t}
            onChange={(e) => {
              playback.setPlaying(false)
              playback.seek(Number(e.target.value))
            }}
            aria-label="Position dans l’animation"
          />
        </div>
        <div className="row wrap">
          <div className="seg" role="group" aria-label="Vitesse">
            {VITESSES.map((s) => (
              <button key={s} className={snap.speed === s ? 'on' : ''} onClick={() => playback.setSpeed(s)}>
                {s === 1 ? '×1' : `×${s}`}
              </button>
            ))}
          </div>
          <div className="seg" role="group" aria-label="Caméra">
            {(Object.keys(CAMS) as CamPreset[]).map((k) => (
              <button key={k} className={cam === k ? 'on' : ''} onClick={() => setCam(k)}>
                {CAMS[k].label}
              </button>
            ))}
          </div>
        </div>
        {clip.reglages && clip.reglages.length > 0 && (
          <GardeReglage value={garde} onChange={onGarde} depart={clip.reglages.includes('depart')}>
            {clip.variantes?.map((v) => (
              <ChoixVariante key={v.id} variante={v} choix={variantes[v.id]} onChange={(o) => onVariante(v.id, o)} />
            ))}
          </GardeReglage>
        )}
        <div className="row wrap toggles">
          <label>
            <input type="checkbox" checked={miroir} onChange={(e) => setMiroir(e.target.checked)} /> Gaucher (garde inversée)
          </label>
          {aPartenaire && (
            <label>
              <input type="checkbox" checked={partenaire} onChange={(e) => setPartenaire(e.target.checked)} /> Partenaire
            </label>
          )}
          {traces.length > 0 && (
            <label>
              <input type="checkbox" checked={trace} onChange={(e) => setTrace(e.target.checked)} /> Trajectoire
            </label>
          )}
          {aImpacts && (
            <label title="L’animation ralentit autour de chaque impact">
              <input type="checkbox" checked={ralenti} onChange={(e) => setRalenti(e.target.checked)} /> Ralenti à l’impact
            </label>
          )}
          <label title="Ligne des hanches (orange) et des épaules (turquoise), avec un repère vers l’avant">
            <input type="checkbox" checked={axes} onChange={(e) => setAxes(e.target.checked)} /> Rotations
            <span className="legende-axes" aria-hidden="true">
              <span style={{ background: COULEUR_AXE_BASSIN }} /> hanches <span style={{ background: COULEUR_AXE_EPAULES }} /> épaules
            </span>
          </label>
        </div>
      </div>
    </div>
  )
}

/** Choix d'une variante d'exécution (la première option est celle par défaut). */
function ChoixVariante({ variante, choix, onChange }: { variante: Variante; choix?: string; onChange: (o: string) => void }) {
  const actif = variante.options.some((o) => o.id === choix) ? choix : variante.options[0].id
  const option = variante.options.find((o) => o.id === actif)!
  return (
    <div className="garde-ligne">
      <span className="garde-label">{variante.label}</span>
      <div className="seg" role="radiogroup" aria-label={variante.label}>
        {variante.options.map((o) => (
          <button
            key={o.id}
            role="radio"
            aria-checked={actif === o.id}
            className={actif === o.id ? 'on' : ''}
            title={o.titre}
            onClick={() => onChange(o.id)}
          >
            {o.label}
          </button>
        ))}
      </div>
      <span className="variante-aide">{option.titre}</span>
    </div>
  )
}
