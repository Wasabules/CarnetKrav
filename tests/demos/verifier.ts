import { describe, expect, it } from 'vitest'
import { getClip } from '../../src/anim/clips'
import { controlerClip } from '../../src/anim/controles'
import { TYPES_GARDE } from '../../src/anim/gardes'
import { mirrorClip } from '../../src/anim/sample'
import type { Variantes } from '../../src/anim/types'

/*
 * Contrôle complet d'une démo, toutes les 10 ms : articulations, sol, pieds plantés, équilibre en
 * mouvement, collisions, contacts, vitesses et points clés. Un fichier par démo : elles se
 * vérifient en parallèle.
 */
export function verifierDemo(id: string) {
  const clip0 = getClip(id)!
  const choix: Variantes[] = [{}]
  for (const v of clip0.variantes ?? []) for (const o of v.options.slice(1)) choix.push({ [v.id]: o.id })
  const hauteurs = clip0.reglages?.includes('hauteur') ? [0, 0.5, 1] : [0.5]
  const lister = (clip: ReturnType<typeof getClip>, regles = true) =>
    controlerClip(clip!, { regles }).map((p) => `[${p.type}] ${p.de.toFixed(2)}–${p.a.toFixed(2)} s : ${p.detail}`)

  describe(`démo ${id}`, () => {
    for (const { id: depart } of TYPES_GARDE)
      for (const hauteur of hauteurs)
        for (const v of choix)
          it(`${depart}, hauteur ${hauteur}${Object.values(v).map((x) => `, ${x}`)}`, () => {
            expect(lister(getClip(id, { depart, hauteur }, v))).toEqual([])
          }, 60_000)

    it('version gaucher', () => {
      expect(lister(mirrorClip(clip0), false)).toEqual([])
    }, 60_000)
  })
}
