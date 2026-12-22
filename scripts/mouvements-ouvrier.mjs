import { parentPort, workerData } from 'node:worker_threads'
import { runnerImport } from 'vite'

// Un des fils qui préparent les mouvements (voir mouvements.ts) : il en demande un, le calcule, le rend.
const { module } = await runnerImport(workerData.source, { configFile: false, logLevel: 'error' })
const liste = module.mouvementsPrepares()
parentPort.on('message', (i) => {
  if (i >= liste.length) return parentPort.close()
  parentPort.postMessage({ i, fichier: liste[i].fichier, contenu: JSON.stringify(module.preparer(liste[i])) })
})
parentPort.postMessage({ total: liste.length })
