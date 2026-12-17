import { createId } from './date';
import { apiHeaders } from './api';
import { MUSCLE_LABELS, getExerciseMuscleInfo, type MuscleId } from '../components/MuscleDiagram';
import type { GeneratedProgramTemplate, OnboardingInput } from './programGenerator';
import type { ExerciseMode, ProgramExercise, UserProfile, WorkoutProgram, WorkoutSession } from '../types';

/* Types renvoyés par le serveur (server/coach.ts) */
export interface CoachExercise {
  name: string;
  mode: ExerciseMode;
  muscles: MuscleId[];
  sets: number;
  reps: string;
  rir: string;
  restSeconds: number;
  startWeightKg: number;
  tempo: string;
  notes: string;
  progression: string;
  alternatives: string[];
}

export interface CoachPlanMeta {
  splitName: string;
  rationale: string;
  blockPlan: string;
  progressionRule: string;
  weeklyVolume: Partial<Record<MuscleId, number>>;
  generatedAt: string;
}

export interface AdaptedSession {
  title: string;
  sport: string;
  focus: string;
  explanation: string;
  estimatedMinutes: number;
  weekAdjustment: string;
  exercises: CoachExercise[];
}

export type AdaptReason = 'injury' | 'no_equipment' | 'short_time' | 'fatigue' | 'other';

export const BLOCK_WEEKS = 6;

/* ------------------------------------------------------------------ */

type CoachBody = Record<string, unknown> & { error?: string; jobId?: string; status?: string; result?: unknown };

async function readJSON(response: Response): Promise<CoachBody | null> {
  const text = await response.text().catch(() => '');
  try {
    return JSON.parse(text.trim()) as CoachBody;
  } catch {
    return null;
  }
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const JOB_MAX_MS = 5 * 60 * 1000;

/**
 * Le serveur lance la génération en arrière-plan et renvoie un jobId ;
 * on vient chercher le résultat toutes les 3 s (chaque requête est courte).
 */
async function pollJob<T>(jobId: string): Promise<T> {
  const started = Date.now();
  let networkErrors = 0;
  while (Date.now() - started < JOB_MAX_MS) {
    await wait(3000);
    let response: Response;
    try {
      response = await fetch(`/api/coach/job/${encodeURIComponent(jobId)}`, {
        headers: await apiHeaders(),
        cache: 'no-store',
      });
    } catch {
      if (++networkErrors >= 5) throw new Error('Connexion perdue pendant la génération. Vérifie ta connexion internet.');
      continue;
    }
    const data = await readJSON(response);
    if (!data) {
      if (++networkErrors >= 5) throw new Error(`Le coach IA ne répond plus (erreur ${response.status}). Réessaie.`);
      continue;
    }
    networkErrors = 0;
    if (!response.ok) throw new Error(data.error || `Le coach IA est indisponible (erreur ${response.status}).`);
    if (data.status === 'pending') continue;
    if (data.status === 'done') return data.result as T;
    throw new Error(data.error || 'Le coach IA a rencontré une erreur. Réessaie.');
  }
  throw new Error('Le coach IA a mis plus de 5 minutes à répondre. Réessaie.');
}

async function postJSON<T>(url: string, body: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: await apiHeaders(),
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error('Connexion impossible. Vérifie ta connexion internet.');
  }
  const data = await readJSON(response);
  if (!data) {
    throw new Error(`Le coach IA est indisponible (erreur ${response.status}). Réessaie dans un instant.`);
  }
  if (!response.ok || data.error) {
    throw new Error(data.error || `Le coach IA est indisponible (erreur ${response.status}).`);
  }
  if (typeof data.jobId === 'string') return pollJob<T>(data.jobId);
  return data as unknown as T;
}

/** Remplace les identifiants techniques de muscles (ex : "lower_back") par leur nom français. */
export function humanizeFocus(text: string): string {
  return text.replace(/\b[a-z]+(?:_[a-z]+)*\b/g, (word) => MUSCLE_LABELS[word as MuscleId] ?? word);
}

export function summarizeWorkouts(workouts: WorkoutSession[], limit = 10) {
  return workouts.slice(0, limit).map((w) => ({
    programName: w.programName,
    dateKey: w.dateKey,
    totalVolumeKg: w.totalVolumeKg,
    exercises: w.exercises
      .map((ex) => {
        const done = ex.sets.filter((s) => s.completed);
        if (done.length === 0) return null;
        const best = done.reduce((a, b) => (b.weightKg * b.reps > a.weightKg * a.reps ? b : a));
        return { name: ex.name, maxWeightKg: best.weightKg, bestReps: best.reps, sets: done.length };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x)),
  }));
}

function profilePayload(p: Pick<
  UserProfile,
  'age' | 'weightKg' | 'heightCm' | 'level' | 'primaryGoal' | 'sessionsPerWeek' | 'sessionDurationMin' | 'equipment' | 'limitations'
> & { sports?: UserProfile['sports']; trainingDays?: number[] }) {
  return {
    age: p.age,
    weightKg: p.weightKg,
    heightCm: p.heightCm,
    level: p.level,
    primaryGoal: p.primaryGoal,
    sessionsPerWeek: p.sessionsPerWeek,
    sessionDurationMin: p.sessionDurationMin,
    equipment: p.equipment,
    limitations: p.limitations,
    sports: (p.sports || []).map((s) => ({
      id: s.id,
      name: s.name,
      tracked: s.tracked,
      sessionsPerWeek: s.sessionsPerWeek,
      level: s.level,
      goal: s.goal,
    })),
    trainingDays: p.trainingDays || [],
  };
}

/** Convertit un exercice du coach au format stocké dans Firestore (aucune valeur undefined). */
export function coachExerciseToProgramExercise(ex: CoachExercise, sport = 'musculation'): ProgramExercise {
  const muscles = ex.muscles.length > 0 ? ex.muscles : getExerciseMuscleInfo(ex.name).primary;
  return {
    id: createId('ex'),
    name: ex.name,
    targetSets: ex.sets,
    targetReps: ex.reps,
    defaultWeightKg: ex.startWeightKg,
    restSeconds: ex.restSeconds,
    muscleGroups: muscles.map((m) => MUSCLE_LABELS[m]).filter(Boolean),
    muscles,
    mode: ex.mode || 'weight',
    sport,
    notes: ex.notes,
    rir: ex.rir,
    tempo: ex.tempo,
    progression: ex.progression,
    alternatives: ex.alternatives,
  };
}

export async function fetchCoachProgram(
  input: OnboardingInput,
  options: { focusNote?: string; recentWorkouts?: WorkoutSession[] } = {}
): Promise<{ programs: GeneratedProgramTemplate[]; meta: CoachPlanMeta }> {
  const data = await postJSON<{
    splitName: string;
    rationale: string;
    blockPlan: string;
    progressionRule: string;
    weeklyVolume: Partial<Record<MuscleId, number>>;
    sessions: Array<{
      name: string;
      sport: string;
      focus: string;
      dayLabel: string;
      estimatedMinutes: number;
      exercises: CoachExercise[];
    }>;
  }>('/api/generate-program', {
    profile: profilePayload(input),
    focusNote: options.focusNote || '',
    recentWorkouts: summarizeWorkouts(options.recentWorkouts || [], 12),
  });

  const programs: GeneratedProgramTemplate[] = data.sessions.map((s, idx) => ({
    id: createId(`prog_${idx}`),
    name: s.name,
    subtitle: `${humanizeFocus(s.focus)} · ~${s.estimatedMinutes} min`.slice(0, 120),
    dayLabel: s.dayLabel,
    order: idx,
    exercises: s.exercises.map((ex) => coachExerciseToProgramExercise(ex, s.sport)),
  }));

  return {
    programs,
    meta: {
      splitName: data.splitName,
      rationale: data.rationale,
      blockPlan: data.blockPlan,
      progressionRule: data.progressionRule,
      weeklyVolume: data.weeklyVolume || {},
      generatedAt: new Date().toISOString(),
    },
  };
}

export async function fetchAdaptedSession(params: {
  profile: UserProfile;
  reason: AdaptReason;
  details: string;
  availableMinutes?: number;
  plannedSession: WorkoutProgram;
  weekProgram: WorkoutProgram[];
  workouts: WorkoutSession[];
}): Promise<AdaptedSession> {
  const toPlanned = (p: WorkoutProgram) => ({
    name: p.name,
    subtitle: p.subtitle,
    dayLabel: p.dayLabel,
    exercises: p.exercises.map((e) => ({
      name: e.name,
      targetSets: e.targetSets,
      targetReps: e.targetReps,
      muscleGroups: e.muscleGroups,
    })),
  });
  return postJSON<AdaptedSession>('/api/adapt-session', {
    profile: profilePayload(params.profile),
    reason: params.reason,
    details: params.details,
    availableMinutes: params.availableMinutes,
    plannedSession: toPlanned(params.plannedSession),
    weekProgram: params.weekProgram.map(toPlanned),
    recentWorkouts: summarizeWorkouts(params.workouts, 8),
  });
}

/* ------------------------------------------------------------------ */
/* Métadonnées du bloc (stockées sur l'appareil)                       */
/* ------------------------------------------------------------------ */

const metaKey = (uid: string) => `lifetracker_coach_meta_${uid}`;

export function loadCoachMeta(uid: string): CoachPlanMeta | null {
  try {
    const raw = localStorage.getItem(metaKey(uid));
    return raw ? (JSON.parse(raw) as CoachPlanMeta) : null;
  } catch {
    return null;
  }
}

const errorKey = (uid: string) => `lifetracker_coach_error_${uid}`;
const modeKey = (uid: string) => `lifetracker_program_mode_${uid}`;

/** 'manual' = programme créé ou modifié par l'utilisateur lui-même. */
export type ProgramMode = 'ai' | 'manual';

export function loadProgramMode(uid: string): ProgramMode | null {
  try {
    const v = localStorage.getItem(modeKey(uid));
    return v === 'ai' || v === 'manual' ? v : null;
  } catch {
    return null;
  }
}

export function saveProgramMode(uid: string, mode: ProgramMode) {
  try {
    localStorage.setItem(modeKey(uid), mode);
  } catch {
    // stockage indisponible : ignoré
  }
}

/** Dernière erreur du coach (programme de secours affiché à la place). */
export function loadCoachError(uid: string): string | null {
  try {
    return localStorage.getItem(errorKey(uid));
  } catch {
    return null;
  }
}

const noteKey = (uid: string) => `lifetracker_coach_note_${uid}`;

/** Dernière demande particulière envoyée au coach : réutilisée à chaque nouvelle génération. */
export function loadCoachNote(uid: string): string {
  try {
    return localStorage.getItem(noteKey(uid)) || '';
  } catch {
    return '';
  }
}

export function saveCoachNote(uid: string, note: string) {
  try {
    const clean = note.trim().slice(0, 1000);
    if (clean) localStorage.setItem(noteKey(uid), clean);
    else localStorage.removeItem(noteKey(uid));
  } catch {
    // stockage indisponible : ignoré
  }
}

export function saveCoachError(uid: string, message: string | null) {
  try {
    if (message) localStorage.setItem(errorKey(uid), message.slice(0, 300));
    else localStorage.removeItem(errorKey(uid));
  } catch {
    // stockage indisponible : ignoré
  }
}

export function saveCoachMeta(uid: string, meta: CoachPlanMeta) {
  saveCoachError(uid, null);
  saveProgramMode(uid, 'ai');
  try {
    localStorage.setItem(metaKey(uid), JSON.stringify(meta));
  } catch {
    // stockage indisponible (navigation privée) : on ignore
  }
}

/** Volume hebdomadaire calculé depuis les séances enregistrées (fonctionne aussi sans métadonnées). */
export function computeProgramVolume(programs: WorkoutProgram[]): Array<{ muscle: MuscleId; label: string; sets: number }> {
  const totals = new Map<MuscleId, number>();
  for (const p of programs) {
    for (const ex of p.exercises) {
      if (ex.mode === 'time' || ex.mode === 'distance') continue;
      const muscles = (ex.muscles as MuscleId[] | undefined)?.length
        ? (ex.muscles as MuscleId[])
        : getExerciseMuscleInfo(ex.name).primary;
      for (const m of muscles) totals.set(m, (totals.get(m) || 0) + (ex.targetSets || 0));
    }
  }
  return (Object.keys(MUSCLE_LABELS) as MuscleId[])
    .map((m) => ({ muscle: m, label: MUSCLE_LABELS[m], sets: totals.get(m) || 0 }))
    .filter((x) => x.sets > 0)
    .sort((a, b) => b.sets - a.sets);
}

/** Recommandation de volume hebdomadaire selon le niveau (séries dures par muscle). */
export function volumeTarget(level: UserProfile['level']): { min: number; max: number } {
  if (level === 'beginner') return { min: 8, max: 12 };
  if (level === 'advanced') return { min: 12, max: 20 };
  return { min: 10, max: 16 };
}

function toMillis(value: unknown): number | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as { toMillis?: () => number; seconds?: number };
  if (typeof v.toMillis === 'function') return v.toMillis();
  if (typeof v.seconds === 'number') return v.seconds * 1000;
  return null;
}

/** Semaine courante du bloc, calculée depuis la date de création du programme. */
export function currentBlockWeek(programs: WorkoutProgram[]): number {
  const starts = programs.map((p) => toMillis(p.createdAt)).filter((x): x is number => x !== null);
  if (starts.length === 0) return 1;
  const start = Math.min(...starts);
  const week = Math.floor((Date.now() - start) / (7 * 24 * 3600 * 1000)) + 1;
  return Math.max(1, week);
}

/* ------------------------------------------------------------------ */
/* Semaine en cours                                                    */
/* ------------------------------------------------------------------ */

/** Date (AAAA-MM-JJ) du lundi de la semaine en cours. */
export function weekStartKey(date: Date = new Date()): string {
  const d = new Date(date);
  const day = (d.getDay() + 6) % 7; // lundi = 0
  d.setDate(d.getDate() - day);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${dd}`;
}

export function workoutsThisWeek(workouts: WorkoutSession[]): WorkoutSession[] {
  const start = weekStartKey();
  return workouts.filter((w) => w.dateKey >= start);
}

/** Prochaine séance : la première du programme pas encore faite cette semaine. */
export function nextProgramForWeek(
  programs: WorkoutProgram[],
  workouts: WorkoutSession[]
): WorkoutProgram | null {
  if (programs.length === 0) return null;
  const doneIds = new Set(workoutsThisWeek(workouts).map((w) => w.programId));
  return programs.find((p) => !doneIds.has(p.id)) || programs[0];
}

/** Sport d'une séance (stocké sur ses exercices). */
export function programSport(p: Pick<WorkoutProgram, 'exercises'>): string {
  return p.exercises.find((e) => e.sport)?.sport || 'musculation';
}
