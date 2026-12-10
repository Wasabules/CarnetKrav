import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Canvas } from '@react-three/fiber'
import { CameraControls, TransformControls } from '@react-three/drei'
import type { Mesh } from 'three'
import { CLIP_IDS, getClip } from '../anim/clips'
import { controlerClip, type Probleme } from '../anim/controles'
import { angles, horsLimites, repere } from '../anim/corps'
import { ajouterCle, avecPose, deplacer, deplacerCle, EFFECTEURS, exporterCles, exporterPose, supprimerCle, type Effecteur } from '../anim/edition'
import { GARDE_DEFAUT, type GardeConfig } from '../anim/gardes'
import { samplePose } from '../anim/sample'
import { scene, versLocal, type Scene } from '../anim/scene'
import { quatYXZ, solvePose } from '../anim/skeleton'
import type { ActorTrack, Clip, Ease, FormeMain, HandPose, Pose, Vec3 } from '../anim/types'
import { GardeReglage } from '../components/GardeReglage'
import { Mannequin, PALETTES } from '../three/Mannequin'
import { Objets } from '../three/Objets'
import { Playback } from '../three/playback'
import { PointsCles } from '../three/PointsCles'
import { camDepuis, type CamPreset } from '../three/cameras'
import { CAMS, Decor, Driver } from '../three/Viewer'

/*
 * Atelier (page cachée, #/atelier) : pour régler une technique clé par clé.
 * On choisit un acteur, une clé et un effecteur (main, pied, bassin), on le déplace à la
 * souris, on règle les angles ; le moteur vérifie en direct articulations, collisions,
 * contacts et points clés. Le bouton « Copier » donne la pose en TypeScript, à coller
 * dans le fichier de la technique (src/anim/techniques/).
 */

const CAMS_ATELIER: CamPreset[] = ['trois-quarts', 'profil', 'face', 'dessus', 'gros-plan']

/** Valeur qui ne suit `v` qu'après une pause : les contrôles complets coûtent quelques dizaines de ms. */
function useDiffere<T>(v: T, delai: number): T {
  const [d, setD] = useState(v)
  useEffect(() => {
    const id = setTimeout(() => setD(v), delai)
    return () => clearTimeout(id)
  }, [v, delai])
  return d
}

const r3 = (x: number) => Math.round(x * 1000) / 1000

function Curseur({
  label,
  valeur,
  min,
  max,
  pas = 1,
  unite = '°',
  onChange,
}: {
  label: string
  valeur: number | undefined
  min: number
  max: number
  pas?: number
  unite?: string
  onChange: (v: number) => void
}) {
  const v = valeur ?? 0
  return (
    <label className="curseur">
      <span>{label}</span>
      <input type="range" min={min} max={max} step={pas} value={v} onChange={(e) => onChange(Number(e.target.value))} />
      <output>
        {pas < 1 ? v.toFixed(pas < 0.01 ? 3 : 2) : Math.round(v)}
        {unite}
      </output>
    </label>
  )
}

function Position({ pos, onChange }: { pos: Vec3; onChange: (p: Vec3) => void }) {
  return (
    <div className="atelier-pos">
      {(['x', 'y', 'z'] as const).map((a, i) => (
        <label key={a}>
          {a}
          <input
            type="number"
            step={0.01}
            value={r3(pos[i])}
            onChange={(e) => {
              const p = [...pos] as Vec3
              p[i] = Number(e.target.value)
              onChange(p)
            }}
          />
        </label>
      ))}
    </div>
  )
}

/** Cible d'un effecteur dans le repère de l'acteur (main accrochée : repère visé + décalage). */
function cibleLocale(track: ActorTrack, pose: Pose, e: Effecteur, sc: Scene): { pos: Vec3; ancre?: Vec3 } {
  const cible = pose[e]
  const sur = (cible as HandPose).sur
  if (!sur) return { pos: cible.pos }
  const autre = sc.get(sur.acteur)
  if (!autre) return { pos: cible.pos }
  const a = versLocal(track, repere(autre.monde, sur.repere))
  return { pos: [a.x + cible.pos[0], a.y + cible.pos[1], a.z + cible.pos[2]], ancre: [a.x, a.y, a.z] }
}

/** Poignée déplaçable (gizmo) sur l'effecteur choisi, dans le repère de l'acteur. */
function Poignee({ track, pos, onMove }: { track: ActorTrack; pos: Vec3; onMove: (p: Vec3) => void }) {
  // l'objet déplacé n'existe qu'une fois monté : on le garde en état pour y accrocher le gizmo
  const [obj, setObj] = useState<Mesh | null>(null)
  const q = useMemo(() => quatYXZ(track.placement.yaw), [track.placement.yaw])
  return (
    <group position={track.placement.pos} quaternion={q}>
      <mesh ref={setObj} position={pos} renderOrder={20}>
        <sphereGeometry args={[0.028, 16, 12]} />
        <meshBasicMaterial color="#f2b33d" depthTest={false} transparent opacity={0.9} />
      </mesh>
      {obj && (
        <TransformControls
          object={obj}
          mode="translate"
          space="local"
          size={0.6}
          onObjectChange={() => onMove([r3(obj.position.x), r3(obj.position.y), r3(obj.position.z)])}
        />
      )}
    </group>
  )
}

/** Petits repères cliquables sur les autres effecteurs de l'acteur. */
function Reperes({ track, pose, sc, actif, onChoix }: { track: ActorTrack; pose: Pose; sc: Scene; actif: Effecteur; onChoix: (e: Effecteur) => void }) {
  const q = useMemo(() => quatYXZ(track.placement.yaw), [track.placement.yaw])
  return (
    <group position={track.placement.pos} quaternion={q}>
      {EFFECTEURS.filter((e) => e.id !== actif).map((e) => (
        <mesh
          key={e.id}
          position={cibleLocale(track, pose, e.id, sc).pos}
          renderOrder={19}
          onClick={(ev) => {
            ev.stopPropagation()
            onChoix(e.id)
          }}
        >
          <sphereGeometry args={[0.02, 12, 10]} />
          <meshBasicMaterial color="#e7ebf2" depthTest={false} transparent opacity={0.6} />
        </mesh>
      ))}
    </group>
  )
}

function Camera({ preset }: { preset: CamPreset }) {
  const ref = useRef<CameraControls>(null)
  useEffect(() => {
    const c = CAMS[preset]
    ref.current?.setLookAt(...c.pos, ...c.target, true)
  }, [preset])
  return <CameraControls ref={ref} makeDefault minDistance={0.6} maxDistance={8} maxPolarAngle={Math.PI * 0.495} />
}

const TYPES_PROBLEME: Record<Probleme['type'], string> = {
  limite: 'Articulation',
  sol: 'Sol',
  collision: 'Collision',
  contact: 'Contact',
  equilibre: 'Équilibre',
  regle: 'Point clé',
  vitesse: 'Vitesse',
}

function Edition({ base, initial }: { base: Clip; initial: { acteur?: string; cle?: number; eff?: Effecteur; cam?: CamPreset } }) {
  const [clip, setClip] = useState(base)
  const [acteur, setActeur] = useState(initial.acteur && base.acteurs.some((a) => a.id === initial.acteur) ? initial.acteur : base.acteurs[0].id)
  const track = clip.acteurs.find((a) => a.id === acteur)!
  const [cle, setCle] = useState(Math.max(0, Math.min(Number.isInteger(initial.cle) ? initial.cle! : 0, track.keys.length - 1)))
  const [eff, setEff] = useState<Effecteur>(initial.eff ?? 'handL')
  const [cam, setCam] = useState<CamPreset>(initial.cam ?? 'trois-quarts')
  const [tout, setTout] = useState(false)
  const [copie, setCopie] = useState(false)

  const key = track.keys[Math.min(cle, track.keys.length - 1)]
  const pose = key.pose
  const playback = useMemo(() => new Playback(base.duree, key.t, false), [base])
  const snap = useSyncExternalStore(playback.subscribe, playback.getSnapshot)

  // à l'arrêt, pas de recul après impact : on voit exactement la pose qu'on règle
  const lire = useMemo(() => {
    let d: { t: number; recul: boolean; sc: Scene } | undefined
    return (t: number) => {
      const recul = playback.playing
      if (!d || d.t !== t || d.recul !== recul) d = { t, recul, sc: scene(clip, t, { recul }) }
      return d.sc
    }
  }, [clip, playback])
  const sc = lire(snap.t)

  const choisirCle = (i: number, a = acteur) => {
    const k = clip.acteurs.find((x) => x.id === a)!.keys[i]
    setCle(i)
    playback.setPlaying(false)
    playback.seek(k.t)
  }
  const maj = (f: (p: Pose) => Pose) => {
    if (Math.abs(playback.t - key.t) > 1e-6) playback.seek(key.t)
    setClip((c) => avecPose(c, acteur, cle, f(c.acteurs.find((a) => a.id === acteur)!.keys[cle].pose)))
  }
  const majPart = <K extends keyof Pose>(part: K, v: Partial<NonNullable<Pose[K]>>) =>
    maj((p) => ({ ...p, [part]: { ...(p[part] ?? {}), ...v } }))

  const stable = useDiffere(clip, 350)
  const problemes = useMemo(() => controlerClip(stable, { pas: 0.02 }), [stable])
  const j = useMemo(() => solvePose(pose), [pose])
  const limites = useMemo(() => horsLimites(pose, j), [pose, j])
  const ang = useMemo(() => angles(pose, j), [pose, j])
  const cote = eff.endsWith('R') ? 'R' : 'L'
  const cible = cibleLocale(track, pose, eff, sc)
  const modifie = clip !== base
  const texte = tout ? exporterCles(track.keys) : exporterPose(pose)

  const main = eff === 'handL' || eff === 'handR' ? (pose[eff] as HandPose) : undefined
  const pied = eff === 'footL' || eff === 'footR' ? pose[eff] : undefined

  return (
    <div className="atelier">
      <div className="viewer">
        <div className="viewer-canvas">
          <Canvas shadows dpr={[1, 2]} camera={{ fov: 38, position: CAMS[cam].pos }} gl={{ preserveDrawingBuffer: true }}>
            <Decor />
            <Driver playback={playback} />
            {clip.acteurs.map((a) => (
              <Mannequin key={a.id} track={a} playback={playback} scene={lire} palette={PALETTES[a.role === 'pratiquant' ? 'pratiquant' : 'partenaire']} />
            ))}
            {clip.objets && <Objets objets={clip.objets} playback={playback} scene={lire} />}
            {!snap.playing && (
              <>
                <Poignee
                  key={`${acteur}-${cle}-${eff}`}
                  track={track}
                  pos={cible.pos}
                  onMove={(p) => {
                    const a = cible.ancre
                    maj((x) => deplacer(x, eff, a ? [r3(p[0] - a[0]), r3(p[1] - a[1]), r3(p[2] - a[2])] : p))
                  }}
                />
                <Reperes track={track} pose={pose} sc={sc} actif={eff} onChoix={setEff} />
              </>
            )}
            <Camera preset={cam} />
          </Canvas>
        </div>
        <PointsCles clip={stable} t={snap.t} />
        <div className="viewer-controls">
          <div className="row">
            <button className="btn primary" onClick={() => playback.setPlaying(!snap.playing)} aria-label={snap.playing ? 'Pause' : 'Lecture'}>
              {snap.playing ? '❚❚' : '▶'}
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
            <span className="small muted">{snap.t.toFixed(2)} s</span>
          </div>
          <div className="row wrap">
            <div className="seg" role="group" aria-label="Caméra">
              {CAMS_ATELIER.map((k) => (
                <button key={k} className={cam === k ? 'on' : ''} onClick={() => setCam(k)}>
                  {CAMS[k].label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="atelier-panneau">
        <section>
          <h3>Acteur et clé</h3>
          <div className="seg" role="radiogroup" aria-label="Acteur">
            {clip.acteurs.map((a) => (
              <button
                key={a.id}
                role="radio"
                aria-checked={a.id === acteur}
                className={a.id === acteur ? 'on' : ''}
                onClick={() => {
                  setActeur(a.id)
                  choisirCle(0, a.id)
                }}
              >
                {a.label}
              </button>
            ))}
          </div>
          <div className="atelier-cles" role="radiogroup" aria-label="Clés">
            {track.keys.map((k, i) => (
              <button key={`${i}-${k.t}`} role="radio" aria-checked={i === cle} className={`btn${i === cle ? ' on' : ''}`} onClick={() => choisirCle(i)}>
                {k.t.toFixed(2)}
              </button>
            ))}
          </div>
          <div className="row wrap">
            <label className="small">
              Instant{' '}
              <input
                type="number"
                step={0.01}
                value={key.t}
                onChange={(e) => {
                  setClip((c) => deplacerCle(c, acteur, cle, Number(e.target.value)))
                }}
                style={{ width: '5.5em' }}
              />
            </label>
            <label className="small">
              Arrivée{' '}
              <select
                value={key.ease ?? 'inOut'}
                onChange={(e) => setClip((c) => ({ ...c, acteurs: c.acteurs.map((a) => (a.id !== acteur ? a : { ...a, keys: a.keys.map((k, i) => (i === cle ? { ...k, ease: e.target.value as Ease } : k)) })) }))}
              >
                <option value="inOut">progressive</option>
                <option value="out">rapide puis freinée</option>
                <option value="in">lente puis rapide</option>
                <option value="linear">linéaire (frappe)</option>
              </select>
            </label>
            <button
              className="btn"
              title="Ajoute une clé à l’instant affiché, avec la pose interpolée"
              onClick={() => {
                const r = ajouterCle(clip, acteur, Math.round(snap.t * 100) / 100, samplePose(track.keys, snap.t))
                setClip(r.clip)
                setCle(r.index)
              }}
            >
              + Clé ici
            </button>
            <button className="btn" disabled={track.keys.length <= 1} onClick={() => {
              setClip((c) => supprimerCle(c, acteur, cle))
              setCle((i) => Math.max(0, i - 1))
            }}>
              Supprimer
            </button>
            <button className="btn" disabled={!modifie} onClick={() => setClip(base)}>
              Annuler tout
            </button>
          </div>
        </section>

        <section>
          <h3>Effecteur</h3>
          <div className="seg" role="radiogroup" aria-label="Effecteur">
            {EFFECTEURS.map((e) => (
              <button key={e.id} role="radio" aria-checked={e.id === eff} className={e.id === eff ? 'on' : ''} onClick={() => setEff(e.id)}>
                {e.label}
              </button>
            ))}
          </div>
          <Position pos={pose[eff].pos} onChange={(p) => maj((x) => deplacer(x, eff, p))} />
          {main?.sur && (
            <p className="small muted">
              Accrochée à {main.sur.acteur} · {main.sur.repere} : la position est un décalage par rapport à ce repère.
            </p>
          )}
          {main && (
            <>
              <div className="seg" role="radiogroup" aria-label="Forme de la main">
                {(['poing', 'ouverte', 'saisie'] as FormeMain[]).map((f) => (
                  <button key={f} className={(main.main ?? 'poing') === f ? 'on' : ''} onClick={() => majPart(eff as 'handL', { main: f })}>
                    {f}
                  </button>
                ))}
              </div>
              <Curseur label="Rotation avant-bras (+ pronation)" valeur={main.roll} min={-100} max={105} onChange={(v) => majPart(eff as 'handL', { roll: v })} />
              <Curseur label="Poignet (+ extension)" valeur={main.poignet} min={-80} max={80} onChange={(v) => majPart(eff as 'handL', { poignet: v })} />
              <Curseur label="Inclinaison (+ côté pouce)" valeur={main.inclinaison} min={-40} max={30} onChange={(v) => majPart(eff as 'handL', { inclinaison: v })} />
              {(['extérieur', 'haut', 'avant'] as const).map((n, i) => (
                <Curseur
                  key={n}
                  label={`Coude : ${n}`}
                  valeur={main.elbow?.[i]}
                  min={-1}
                  max={1}
                  pas={0.05}
                  unite=""
                  onChange={(v) => {
                    const e = [...(main.elbow ?? [0.3, -1, 0])] as Vec3
                    e[i] = v
                    majPart(eff as 'handL', { elbow: e })
                  }}
                />
              ))}
              <Curseur label="Épaule montée" valeur={main.epaule?.hausse} min={-0.02} max={0.08} pas={0.005} unite=" m" onChange={(v) => majPart(eff as 'handL', { epaule: { ...main.epaule, hausse: v } })} />
              <Curseur label="Épaule avancée" valeur={main.epaule?.avance} min={-0.05} max={0.08} pas={0.005} unite=" m" onChange={(v) => majPart(eff as 'handL', { epaule: { ...main.epaule, avance: v } })} />
            </>
          )}
          {pied && (
            <>
              <Curseur label="Orientation du pied" valeur={pied.yaw} min={-100} max={100} onChange={(v) => majPart(eff as 'footL', { yaw: v })} />
              <Curseur label="Talon levé" valeur={pied.pitch} min={0} max={60} onChange={(v) => majPart(eff as 'footL', { pitch: v })} />
            </>
          )}
          {eff === 'hips' && (
            <>
              <Curseur label="Bassin : rotation" valeur={pose.hips.yaw} min={-90} max={90} onChange={(v) => majPart('hips', { yaw: v })} />
              <Curseur label="Bassin : bascule" valeur={pose.hips.pitch} min={-30} max={40} onChange={(v) => majPart('hips', { pitch: v })} />
              <Curseur label="Bassin : inclinaison" valeur={pose.hips.roll} min={-30} max={30} onChange={(v) => majPart('hips', { roll: v })} />
            </>
          )}
        </section>

        <section>
          <h3>Buste et tête</h3>
          <Curseur label="Buste : rotation" valeur={pose.chest.yaw} min={-90} max={90} onChange={(v) => majPart('chest', { yaw: v })} />
          <Curseur label="Buste : penché avant" valeur={pose.chest.pitch} min={-30} max={60} onChange={(v) => majPart('chest', { pitch: v })} />
          <Curseur label="Buste : inclinaison" valeur={pose.chest.roll} min={-40} max={40} onChange={(v) => majPart('chest', { roll: v })} />
          <Curseur label="Tête : rotation" valeur={pose.head?.yaw} min={-85} max={85} onChange={(v) => majPart('head', { yaw: v })} />
          <Curseur label="Tête : menton rentré" valeur={pose.head?.pitch} min={-40} max={60} onChange={(v) => majPart('head', { pitch: v })} />
          <Curseur label="Tête : inclinaison" valeur={pose.head?.roll} min={-40} max={40} onChange={(v) => majPart('head', { roll: v })} />
        </section>

        <section>
          <h3>Mesures ({cote === 'L' ? 'côté gauche' : 'côté droit'})</h3>
          <p className="small">
            Coude {Math.round(ang[`coude${cote}`])}° · genou {Math.round(ang[`genou${cote}`])}° · pronation {Math.round(ang[`pronation${cote}`])}° · torsion du
            buste {Math.round(ang.torsionBuste)}°
          </p>
          {limites.length > 0 && (
            <ul className="atelier-problemes">
              {limites.map((l) => (
                <li key={l}>Hors limite : {l}</li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <h3>Contrôle du clip {problemes.length === 0 ? '✓' : `(${problemes.length})`}</h3>
          {problemes.length === 0 ? (
            <p className="small muted">Articulations, sol, collisions, contacts, équilibre et points clés : rien à signaler.</p>
          ) : (
            <ul className="atelier-problemes">
              {problemes.map((p, i) => (
                <li key={i}>
                  <button
                    className="lien"
                    onClick={() => {
                      playback.setPlaying(false)
                      playback.seek(p.de)
                    }}
                  >
                    {p.de.toFixed(2)} s
                  </button>{' '}
                  <strong>{TYPES_PROBLEME[p.type]}</strong> : {p.detail}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <h3>Export TypeScript</h3>
          <div className="row wrap">
            <div className="seg" role="radiogroup" aria-label="Que copier">
              <button className={!tout ? 'on' : ''} onClick={() => setTout(false)}>
                Cette pose
              </button>
              <button className={tout ? 'on' : ''} onClick={() => setTout(true)}>
                Toutes les clés de l’acteur
              </button>
            </div>
            <button
              className="btn"
              onClick={() => {
                void navigator.clipboard?.writeText(texte).then(() => {
                  setCopie(true)
                  setTimeout(() => setCopie(false), 1500)
                })
              }}
            >
              {copie ? 'Copié ✓' : 'Copier'}
            </button>
          </div>
          <textarea className="atelier-export" readOnly value={texte} rows={10} spellCheck={false} />
        </section>
      </div>
    </div>
  )
}

export default function Atelier() {
  const [sp] = useSearchParams()
  const [clipId, setClipId] = useState(() => (CLIP_IDS.includes(sp.get('clip') ?? '') ? sp.get('clip')! : CLIP_IDS[0]))
  const [garde, setGarde] = useState<GardeConfig>(GARDE_DEFAUT)
  const [variantes, setVariantes] = useState<Record<string, string>>({})
  const base = useMemo(() => getClip(clipId, garde, variantes)!, [clipId, garde, variantes])
  const initial = useMemo(
    () => ({
      acteur: sp.get('acteur') ?? undefined,
      cle: sp.get('cle') ? Number(sp.get('cle')) : undefined,
      eff: (EFFECTEURS.some((e) => e.id === sp.get('eff')) ? sp.get('eff') : undefined) as Effecteur | undefined,
      cam: camDepuis(sp.get('cam')),
    }),
    [sp],
  )
  return (
    <>
      <nav className="crumbs">
        <Link to="/techniques">Techniques</Link> › Atelier
      </nav>
      <h1>Atelier des animations</h1>
      <p className="small muted">
        Outil de réglage : déplacez la main, le pied ou le bassin à la souris, réglez les angles, puis copiez la pose dans le fichier de la
        technique. Les modifications ne sont pas enregistrées.
      </p>
      <div className="row wrap">
        <label>
          Technique{' '}
          <select
            value={clipId}
            onChange={(e) => {
              setClipId(e.target.value)
              setVariantes({})
            }}
          >
            {CLIP_IDS.map((id) => (
              <option key={id} value={id}>
                {id}
              </option>
            ))}
          </select>
        </label>
        {base.variantes?.map((v) => (
          <label key={v.id}>
            {v.label}{' '}
            <select value={variantes[v.id] ?? v.options[0].id} onChange={(e) => setVariantes((x) => ({ ...x, [v.id]: e.target.value }))}>
              {v.options.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
      {base.reglages && base.reglages.length > 0 && <GardeReglage value={garde} onChange={setGarde} depart={base.reglages.includes('depart')} />}
      {/* nouvelle édition (et retour à zéro) quand on change de technique ou de garde */}
      <Edition key={`${clipId}|${garde.depart}|${garde.hauteur}|${JSON.stringify(variantes)}`} base={base} initial={initial} />
    </>
  )
}
