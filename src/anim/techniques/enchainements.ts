import { sansAttente, sequence } from '../sequence'
import type { Clip } from '../types'
import { directArriere } from './direct-arriere'
import { directAvant } from './direct-avant'
import { enGarde, type Ctx } from './outils'
import { uppercut } from './uppercut'

/** Dans un enchaînement, le coup suivant part dès que la main précédente revient (s). */
const ATTENTE = 0.22

export function enchainementDirects(c: Ctx): Clip {
  const clip = sequence(
    'enchainement-directs',
    'Enchaînement direct avant – direct arrière',
    [directAvant(c), sansAttente(directArriere(enGarde(c)), ATTENTE)],
    0.45,
  )
  return { ...clip, reglages: ['depart', 'hauteur'] }
}

export function enchainementTrois(c: Ctx): Clip {
  const clip = sequence(
    'enchainement-direct-direct-uppercut',
    'Enchaînement direct avant – direct arrière – uppercut',
    [directAvant(c), sansAttente(directArriere(enGarde(c)), ATTENTE), sansAttente(uppercut(enGarde(c)), ATTENTE)],
    0.45,
  )
  return { ...clip, reglages: ['depart', 'hauteur'] }
}
