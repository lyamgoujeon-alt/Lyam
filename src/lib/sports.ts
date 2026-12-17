import type { SportEntry } from '../types';

export interface SportCatalogItem {
  id: string;
  name: string;
  emoji: string;
  /** Ce que le coach peut programmer pour ce sport */
  hint: string;
}

export const SPORT_CATALOG: SportCatalogItem[] = [
  { id: 'musculation', name: 'Musculation', emoji: '🏋️', hint: 'Force, hypertrophie, surcharge progressive' },
  { id: 'calisthenics', name: 'Calisthenics', emoji: '🤸', hint: 'Progressions de figures : muscle-up, front lever, handstand…' },
  { id: 'running', name: 'Course à pied', emoji: '🏃', hint: 'Endurance, fractionné, allures, plan 10 km / semi' },
  { id: 'cycling', name: 'Vélo', emoji: '🚴', hint: 'Endurance, sorties longues, intervalles' },
  { id: 'swimming', name: 'Natation', emoji: '🏊', hint: 'Technique, séries en piscine, endurance' },
  { id: 'dance', name: 'Danse', emoji: '💃', hint: 'Technique, cardio, souplesse, renforcement spécifique' },
  { id: 'football', name: 'Football', emoji: '⚽', hint: 'Prépa physique : vitesse, explosivité, endurance' },
  { id: 'basketball', name: 'Basket', emoji: '🏀', hint: 'Détente, appuis, conditionnement' },
  { id: 'racket', name: 'Tennis / Padel', emoji: '🎾', hint: 'Appuis, explosivité, prévention épaule' },
  { id: 'combat', name: 'Sports de combat', emoji: '🥊', hint: 'Boxe, MMA, judo… cardio, puissance, rounds' },
  { id: 'climbing', name: 'Escalade', emoji: '🧗', hint: 'Force de doigts, tirage, gainage' },
  { id: 'crossfit', name: 'CrossFit / HIIT', emoji: '🔥', hint: 'WOD, métabolique, haltérophilie' },
  { id: 'yoga', name: 'Yoga / Mobilité', emoji: '🧘', hint: 'Souplesse, mobilité, récupération' },
];

export function sportLabel(id: string | undefined, sports?: SportEntry[]): string {
  if (!id) return '';
  const own = sports?.find((s) => s.id === id);
  if (own) return own.name;
  return SPORT_CATALOG.find((s) => s.id === id)?.name || id;
}

export function sportEmoji(id: string | undefined): string {
  return SPORT_CATALOG.find((s) => s.id === id)?.emoji || '🏅';
}

/** Nombre total de séances suivies par le coach (au moins 1, au plus 7). */
export function trackedSessionsPerWeek(sports: SportEntry[] | undefined, fallback: number): number {
  const tracked = (sports || []).filter((s) => s.tracked);
  if (tracked.length === 0) return fallback;
  return Math.min(7, Math.max(1, tracked.reduce((a, s) => a + s.sessionsPerWeek, 0)));
}

const localKey = (uid: string) => `lifetracker_sports_${uid}`;
const daysKey = (uid: string) => `lifetracker_training_days_${uid}`;

export const WEEK_DAYS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];

export function sanitizeTrainingDays(days: unknown): number[] {
  if (!Array.isArray(days)) return [];
  return Array.from(new Set(days.map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))).sort();
}

export function loadLocalTrainingDays(uid: string): number[] | null {
  try {
    const raw = localStorage.getItem(daysKey(uid));
    return raw ? sanitizeTrainingDays(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

export function saveLocalTrainingDays(uid: string, days: number[]) {
  try {
    localStorage.setItem(daysKey(uid), JSON.stringify(days));
  } catch {
    // stockage indisponible : ignoré
  }
}

export function loadLocalSports(uid: string): SportEntry[] | null {
  try {
    const raw = localStorage.getItem(localKey(uid));
    return raw ? (JSON.parse(raw) as SportEntry[]) : null;
  } catch {
    return null;
  }
}

export function saveLocalSports(uid: string, sports: SportEntry[]) {
  try {
    localStorage.setItem(localKey(uid), JSON.stringify(sports));
  } catch {
    // stockage indisponible : ignoré
  }
}

/** Nettoie une liste de sports avant enregistrement (aucune valeur undefined pour Firestore). */
export function sanitizeSports(list: SportEntry[]): SportEntry[] {
  return list.slice(0, 12).map((s) => ({
    id: String(s.id || 'custom').slice(0, 40),
    name: String(s.name || 'Sport').trim().slice(0, 40) || 'Sport',
    tracked: Boolean(s.tracked),
    sessionsPerWeek: Math.min(7, Math.max(1, Math.round(Number(s.sessionsPerWeek) || 1))),
    level: s.level === 'beginner' || s.level === 'advanced' ? s.level : 'intermediate',
    goal: String(s.goal || '').trim().slice(0, 160),
  }));
}
