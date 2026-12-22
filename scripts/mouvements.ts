import { availableParallelism } from 'node:os'
import { Worker } from 'node:worker_threads'
import type { Plugin } from 'vite'

/*
 * Prépare, à la construction du site, le mouvement des démos pour les réglages courants :
 * l'animation démarre tout de suite, même sur un téléphone lent. Voir src/anim/charger.ts.
 */

const SOURCE = './src/anim/techniques/prepares.ts'

type Message = { total: number } | { i: number; fichier: string; contenu: string }

/** Calcule tous les mouvements sur plusieurs fils ; chacun prend le suivant dès qu'il a fini. */
async function preparerTout(ecrire: (fichier: string, contenu: string) => void): Promise<number> {
  let suivant = 0
  let faits = 0
  let total = 0
  const fils = Math.max(1, Math.min(4, availableParallelism() - 1))
  await Promise.all(
    Array.from({ length: fils }, () => {
      const w = new Worker(new URL('./mouvements-ouvrier.mjs', import.meta.url), { workerData: { source: SOURCE } })
      return new Promise<void>((ok, ko) => {
        w.on('message', (m: Message) => {
          if ('total' in m) total = m.total
          else {
            ecrire(m.fichier, m.contenu)
            faits++
          }
          w.postMessage(suivant++)
        })
        w.on('error', ko)
        w.on('exit', () => ok())
      })
    }),
  )
  if (!total || faits !== total) throw new Error(`mouvements préparés : ${faits} sur ${total}`)
  return faits
}

export function mouvementsPrecalcules(): Plugin {
  return {
    name: 'mouvements-precalcules',
    apply: 'build',
    async generateBundle() {
      const t0 = performance.now()
      const n = await preparerTout((fileName, source) => this.emitFile({ type: 'asset', fileName, source }))
      this.info(`${n} mouvements préparés en ${((performance.now() - t0) / 1000).toFixed(1)} s`)
    },
  }
}
