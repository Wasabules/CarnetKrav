import { sequence } from '../sample'
import type { Clip } from '../types'
import { directArriere } from './direct-arriere'
import { directAvant } from './direct-avant'
import { enGarde, type Ctx } from './outils'
import { uppercut } from './uppercut'

export function enchainementDirects(c: Ctx): Clip {
  const clip = sequence(
    'enchainement-directs',
    'Enchaînement direct avant – direct arrière',
    [directAvant(c), directArriere(enGarde(c))],
    0.45,
  )
  return { ...clip, reglages: ['depart', 'hauteur'] }
}

export function enchainementTrois(c: Ctx): Clip {
  const clip = sequence(
    'enchainement-direct-direct-uppercut',
    'Enchaînement direct avant – direct arrière – uppercut',
    [directAvant(c), directArriere(enGarde(c)), uppercut(enGarde(c))],
    0.45,
  )
  return { ...clip, reglages: ['depart', 'hauteur'] }
}
