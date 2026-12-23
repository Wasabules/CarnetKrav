import { sansAttente, sequence } from '../sequence'
import type { Clip } from '../types'
import { directArriere } from './direct-arriere'
import { directAvant } from './direct-avant'
import { enGarde, PROTECTION, type Ctx } from './outils'
import { uppercut } from './uppercut'

/** Dans un enchaînement, le coup suivant part dès que la main précédente revient (s). */
const ATTENTE = 0.22

/** Dans un enchaînement, seule la protection se règle ; les frappes se donnent sur place. */
const simple = (c: Ctx): Ctx => ({ ...c, v: c.v.protection ? { protection: c.v.protection } : {} })

export function enchainementDirects(choix: Ctx): Clip {
  const c = simple(choix)
  const clip = sequence(
    'enchainement-directs',
    'Enchaînement direct avant – direct arrière',
    [directAvant(c), sansAttente(directArriere(enGarde(c)), ATTENTE)],
    0.45,
  )
  return { ...clip, reglages: ['depart', 'hauteur'], variantes: [PROTECTION] }
}

export function enchainementTrois(choix: Ctx): Clip {
  const c = simple(choix)
  const clip = sequence(
    'enchainement-direct-direct-uppercut',
    'Enchaînement direct avant – direct arrière – uppercut',
    [directAvant(c), sansAttente(directArriere(enGarde(c)), ATTENTE), sansAttente(uppercut(enGarde(c)), ATTENTE)],
    0.45,
  )
  return { ...clip, reglages: ['depart', 'hauteur'], variantes: [PROTECTION] }
}
