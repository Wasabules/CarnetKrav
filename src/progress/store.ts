import { useSyncExternalStore } from 'react'
import { GARDE_DEFAUT, isGardeConfig, type GardeConfig } from '../anim/gardes'
import type { Statut } from '../data/types'

/*
 * Progression stockée uniquement dans le navigateur (localStorage) : pas de compte,
 * pas de serveur. L'export / import en fichier JSON sert de sauvegarde et permet
 * de passer d'un appareil à l'autre.
 */

const KEY = 'carnet-krav.progression.v1'

export interface Parcours {
  referentiel: string
  gradeActuel?: string
}

export interface Progression {
  version: 1
  parcours?: Parcours
  exigences: Record<string, Statut>
  techniques: Record<string, Statut>
  notes: Record<string, string>
  /** Réglages personnels : la garde utilisée dans toutes les démonstrations. */
  preferences?: { garde?: GardeConfig }
  majLe?: string
}

const VIDE: Progression = { version: 1, exigences: {}, techniques: {}, notes: {} }

export const STATUTS: { id: Statut; label: string; court: string }[] = [
  { id: 'non_vu', label: 'Pas encore vu', court: '—' },
  { id: 'vu', label: 'Vu en cours', court: 'Vu' },
  { id: 'travaille', label: 'En travail', court: 'Travail' },
  { id: 'maitrise', label: 'Maîtrisé', court: 'Maîtrisé' },
]

function isProgression(x: unknown): x is Progression {
  if (!x || typeof x !== 'object') return false
  const p = x as Progression
  return p.version === 1 && typeof p.exigences === 'object' && typeof p.techniques === 'object'
}

function load(): Progression {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return VIDE
    const parsed: unknown = JSON.parse(raw)
    return isProgression(parsed) ? { ...VIDE, ...parsed } : VIDE
  } catch {
    return VIDE
  }
}

let state: Progression = typeof localStorage === 'undefined' ? VIDE : load()
const listeners = new Set<() => void>()

function commit(next: Progression) {
  state = { ...next, majLe: new Date().toISOString() }
  try {
    localStorage.setItem(KEY, JSON.stringify(state))
  } catch {
    // stockage plein ou désactivé : la progression reste en mémoire pour la session
  }
  listeners.forEach((l) => l())
}

if (typeof window !== 'undefined') {
  // synchronise les onglets ouverts en même temps
  window.addEventListener('storage', (e) => {
    if (e.key === KEY) {
      state = load()
      listeners.forEach((l) => l())
    }
  })
}

function subscribe(l: () => void) {
  listeners.add(l)
  return () => listeners.delete(l)
}

export function useProgression(): Progression {
  return useSyncExternalStore(subscribe, () => state, () => VIDE)
}

export function setStatut(kind: 'exigences' | 'techniques', id: string, statut: Statut) {
  const map = { ...state[kind] }
  if (statut === 'non_vu') delete map[id]
  else map[id] = statut
  commit({ ...state, [kind]: map })
}

export function setParcours(p: Parcours | undefined) {
  commit({ ...state, parcours: p })
}

export function setNote(id: string, texte: string) {
  const notes = { ...state.notes }
  if (texte.trim()) notes[id] = texte
  else delete notes[id]
  commit({ ...state, notes })
}

export function setGarde(garde: GardeConfig) {
  commit({ ...state, preferences: { ...state.preferences, garde } })
}

/** Garde enregistrée, ou garde par défaut (garde active, poings à hauteur des épaules). */
export function gardeDe(p: Progression): GardeConfig {
  const g = p.preferences?.garde
  return isGardeConfig(g) ? g : GARDE_DEFAUT
}

export function exportJSON(): string {
  return JSON.stringify(state, null, 2)
}

export function importJSON(texte: string): { ok: true } | { ok: false; erreur: string } {
  try {
    const parsed: unknown = JSON.parse(texte)
    if (!isProgression(parsed)) return { ok: false, erreur: 'Ce fichier n’est pas une sauvegarde du Carnet Krav.' }
    commit({ ...VIDE, ...parsed })
    return { ok: true }
  } catch {
    return { ok: false, erreur: 'Fichier illisible (JSON invalide).' }
  }
}

export function reset() {
  commit(VIDE)
}

export const POIDS: Record<Statut, number> = { non_vu: 0, vu: 0.34, travaille: 0.67, maitrise: 1 }

/** Avancement (0 à 1) d'une liste d'exigences. */
export function avancement(p: Progression, ids: string[]): number {
  if (ids.length === 0) return 0
  return ids.reduce((s, id) => s + POIDS[p.exigences[id] ?? 'non_vu'], 0) / ids.length
}
