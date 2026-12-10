/** État de lecture partagé entre la boucle 3D (60 i/s) et l'interface (rafraîchie ~15 i/s). */
export interface PlaybackSnap {
  t: number
  playing: boolean
  speed: number
  loop: boolean
}

export class Playback {
  t: number
  playing: boolean
  speed = 1
  loop = true
  duree: number
  /** Facteur de vitesse selon l'instant (ralenti autour des impacts) ; 1 par défaut. */
  ralenti?: (t: number) => number
  private listeners = new Set<() => void>()
  private snap: PlaybackSnap
  private lastEmit = 0

  constructor(duree: number, t0 = 0, playing = true) {
    this.duree = duree
    this.t = Math.min(Math.max(t0, 0), duree)
    this.playing = playing
    this.snap = this.makeSnap()
  }

  private makeSnap(): PlaybackSnap {
    return { t: this.t, playing: this.playing, speed: this.speed, loop: this.loop }
  }

  private emit(force = false) {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now()
    if (!force && now - this.lastEmit < 66) return
    this.lastEmit = now
    this.snap = this.makeSnap()
    this.listeners.forEach((l) => l())
  }

  tick(dt: number) {
    if (!this.playing) return
    this.t += Math.min(dt, 0.1) * this.speed * (this.ralenti ? this.ralenti(this.t) : 1)
    if (this.t >= this.duree) {
      if (this.loop) this.t %= this.duree
      else {
        this.t = this.duree
        this.playing = false
        this.emit(true)
        return
      }
    }
    this.emit()
  }

  seek(t: number) {
    this.t = Math.min(Math.max(t, 0), this.duree)
    this.emit(true)
  }

  setPlaying(p: boolean) {
    if (p && this.t >= this.duree - 1e-6 && !this.loop) this.t = 0
    this.playing = p
    this.emit(true)
  }

  setSpeed(s: number) {
    this.speed = s
    this.emit(true)
  }

  setLoop(l: boolean) {
    this.loop = l
    this.emit(true)
  }

  subscribe = (l: () => void) => {
    this.listeners.add(l)
    return () => {
      this.listeners.delete(l)
    }
  }

  getSnapshot = () => this.snap
}
