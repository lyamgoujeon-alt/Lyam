import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Ban,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Dumbbell,
  Eye,
  EyeOff,
  Info,
  Layers,
  Pencil,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useLifeTrader } from '../context/LifeTraderContext';
import { createId, formatFrenchDate, formatSecondsClock, toDateKey } from '../lib/date';
import {
  BLOCK_WEEKS,
  coachExerciseToProgramExercise,
  computeProgramVolume,
  currentBlockWeek,
  fetchAdaptedSession,
  loadCoachError,
  loadCoachNote,
  humanizeFocus,
  loadCoachMeta,
  loadProgramMode,
  saveProgramMode,
  programSport,
  volumeTarget,
  workoutsThisWeek,
  type AdaptReason,
  type AdaptedSession,
  type CoachPlanMeta,
} from '../lib/coach';
import { MuscleDiagram, getExerciseMuscleInfo } from './MuscleDiagram';
import { SportsEditor } from './SportsEditor';
import { DaysPicker } from './DaysPicker';
import { ProgramEditor, type ProgramEditorValue } from './ProgramEditor';
import { WEEK_DAYS, sportEmoji, sportLabel } from '../lib/sports';
import type {
  ExerciseMode,
  PrimaryGoal,
  ProgramExercise,
  SportEntry,
  WorkoutExerciseLog,
  WorkoutProgram,
  WorkoutSetLog,
} from '../types';

type SportSubTab = 'program' | 'history';

const GOAL_LABEL: Record<PrimaryGoal, string> = {
  muscle_gain: 'Prise de muscle',
  fat_loss: 'Perte de gras',
  strength: 'Force',
  endurance: 'Endurance',
  fitness: 'Remise en forme',
  maintenance: 'Maintien',
};

const REASONS: Array<{ id: AdaptReason; label: string; hint: string }> = [
  { id: 'injury', label: 'Douleur / blessure', hint: 'Ex : je ne peux pas utiliser les bras, mal au genou gauche…' },
  { id: 'no_equipment', label: 'Pas de matériel', hint: 'Ex : je suis à la maison sans haltères, salle fermée…' },
  { id: 'short_time', label: 'Peu de temps', hint: 'Ex : seulement 30 min ce midi' },
  { id: 'fatigue', label: 'Fatigue', hint: 'Ex : mal dormi, courbatures des jambes…' },
  { id: 'other', label: 'Autre', hint: 'Explique ta situation en une phrase' },
];

const LOWER_BODY = ['quads', 'glutes', 'hamstrings', 'calves'];

interface ExerciseMeta {
  mode?: ExerciseMode;
  restSeconds?: number;
  notes?: string;
  rir?: string;
  tempo?: string;
  targetReps?: string;
  alternatives?: string[];
  suggestion?: string;
  muscles?: string[];
}

const MODE_LABEL: Record<ExerciseMode, string> = {
  weight: 'Charge',
  bodyweight: 'Poids du corps',
  time: 'Durée',
  distance: 'Distance',
};

/** "45 s", "2 min", "30-45s" → secondes (borne haute). */
function parseTargetSeconds(target: string): number {
  const nums = (target.match(/\d+(?:[.,]\d+)?/g) || []).map((n) => Number(n.replace(',', '.')));
  if (nums.length === 0) return 60;
  const n = Math.max(...nums);
  return /min/i.test(target) ? Math.round(n * 60) : Math.round(n);
}

/** "5 km", "400 m" → kilomètres. */
function parseTargetKm(target: string): number {
  const m = target.match(/(\d+(?:[.,]\d+)?)\s*(km|m)\b/i);
  if (!m) return 0;
  const v = Number(m[1].replace(',', '.'));
  return m[2].toLowerCase() === 'm' ? Math.round((v / 1000) * 100) / 100 : v;
}

function exerciseMode(ex: { mode?: ExerciseMode }): ExerciseMode {
  return ex.mode || 'weight';
}

/** Une série au format Firestore (aucune valeur undefined). */
function makeSet(
  mode: ExerciseMode,
  id: string,
  v: { weightKg?: number; reps?: number; durationSec?: number; distanceKm?: number }
): WorkoutSetLog {
  const set: WorkoutSetLog = { id, weightKg: v.weightKg ?? 0, reps: v.reps ?? 0, completed: false };
  if (mode === 'time' || mode === 'distance') set.durationSec = v.durationSec ?? 0;
  if (mode === 'distance') set.distanceKm = v.distanceKm ?? 0;
  return set;
}

function formatSet(s: WorkoutSetLog, mode: ExerciseMode): string {
  if (mode === 'time') return formatSecondsClock(s.durationSec || 0);
  if (mode === 'distance')
    return `${s.distanceKm || 0} km${s.durationSec ? ` en ${formatSecondsClock(s.durationSec)}` : ''}`;
  if (mode === 'bodyweight') return s.weightKg > 0 ? `+${s.weightKg} kg × ${s.reps}` : `${s.reps} reps`;
  return `${s.weightKg} kg × ${s.reps}`;
}

function topOfRange(reps: string): number | null {
  const nums = (reps.match(/\d+/g) || []).map(Number);
  if (nums.length === 0 || /s\b|sec/i.test(reps)) return null;
  return Math.max(...nums);
}

const setInputCls =
  'w-full h-10 rounded-lg bg-black/40 border border-white/10 text-center text-base font-bold text-white tabular-nums focus:outline-none focus:border-white/40';

const inputCls =
  'w-full h-11 px-3 rounded-xl bg-black/40 border border-white/10 text-sm text-white placeholder-[#878787] focus:outline-none focus:border-white/40';

export const SportView: React.FC = () => {
  const {
    user,
    profile,
    programs,
    workouts,
    pendingProgramToStart,
    setPendingProgramToStart,
    pendingAdaptProgram,
    setPendingAdaptProgram,
    setShowOnboardingOverride,
    regenerateProgramWithCoach,
    saveSports,
    saveTrainingDays,
    addProgram,
    updateProgram,
    clearPrograms,
    deleteProgram,
    saveWorkoutSession,
    deleteWorkoutSession,
  } = useLifeTrader();

  const [subTab, setSubTab] = useState<SportSubTab>('program');
  const [coachMeta, setCoachMeta] = useState<CoachPlanMeta | null>(() =>
    user ? loadCoachMeta(user.uid) : null
  );
  const [showRationale, setShowRationale] = useState(false);
  const [expandedProgramId, setExpandedProgramId] = useState<string | null>(null);
  const [previewExerciseId, setPreviewExerciseId] = useState<string | null>(null);

  // Séance en cours
  const [activeProgramId, setActiveProgramId] = useState<string | null>(null);
  const [activeProgramName, setActiveProgramName] = useState('');
  const [activeExercises, setActiveExercises] = useState<WorkoutExerciseLog[]>([]);
  const [activeMeta, setActiveMeta] = useState<Record<string, ExerciseMeta>>({});
  const [hiddenSchemas, setHiddenSchemas] = useState<Record<string, boolean>>({});
  const [elapsedSec, setElapsedSec] = useState(0);
  const [restRemaining, setRestRemaining] = useState(0);
  const [isSaving, setIsSaving] = useState(false);
  const [newExerciseName, setNewExerciseName] = useState('');
  const [newExerciseMode, setNewExerciseMode] = useState<ExerciseMode>('weight');

  // Régénération par le coach
  const [showRegenModal, setShowRegenModal] = useState(false);
  const [regenFocus, setRegenFocus] = useState('');
  const [regenDays, setRegenDays] = useState<number[]>([]);
  useEffect(() => {
    if (showRegenModal) {
      setRegenDays(profile?.trainingDays || []);
      // On repart de la dernière demande envoyée au coach
      if (user) setRegenFocus(loadCoachNote(user.uid));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showRegenModal]);
  const [regenerating, setRegenerating] = useState(false);
  const [regenError, setRegenError] = useState<string | null>(null);

  // "Je ne peux pas faire cette séance"
  const [adaptFor, setAdaptFor] = useState<WorkoutProgram | null>(null);
  const [adaptReason, setAdaptReason] = useState<AdaptReason | null>(null);
  const [adaptDetails, setAdaptDetails] = useState('');
  const [adaptMinutes, setAdaptMinutes] = useState('30');
  const [adaptLoading, setAdaptLoading] = useState(false);
  const [adaptError, setAdaptError] = useState<string | null>(null);
  const [adaptResult, setAdaptResult] = useState<AdaptedSession | null>(null);

  // Mes sports
  const [showSportsModal, setShowSportsModal] = useState(false);
  const [sportsDraft, setSportsDraft] = useState<SportEntry[]>([]);
  const [sportsSaving, setSportsSaving] = useState(false);

  // Création manuelle
  // undefined = fermé, null = nouvelle séance, programme = modification
  const [editingProgram, setEditingProgram] = useState<WorkoutProgram | null | undefined>(undefined);
  const programMode = user ? loadProgramMode(user.uid) : null;

  const [expandedWorkoutId, setExpandedWorkoutId] = useState<string | null>(null);

  const blockWeek = useMemo(() => currentBlockWeek(programs), [programs]);
  const sortedPrograms = useMemo(() => {
    const idx = (label: string) => {
      const i = WEEK_DAYS.indexOf(label);
      return i === -1 ? 7 : i;
    };
    return [...programs].sort((a, b) => idx(a.dayLabel) - idx(b.dayLabel) || a.order - b.order);
  }, [programs]);

  const changeProgramDay = async (program: WorkoutProgram, dayLabel: string) => {
    await updateProgram(program.id, {
      name: program.name,
      subtitle: program.subtitle,
      dayLabel,
      exercises: program.exercises,
    });
  };
  const isDeload = blockWeek === BLOCK_WEEKS;
  const doneThisWeek = useMemo(
    () => new Set(workoutsThisWeek(workouts).map((w) => w.programId)),
    [workouts]
  );
  const volume = useMemo(() => computeProgramVolume(programs), [programs]);
  const target = volumeTarget(profile?.level || 'intermediate');
  const maxVolume = Math.max(target.max + 4, ...volume.map((v) => v.sets));

  // Meilleure performance récente par exercice
  const lastExerciseMap = useMemo(() => {
    const map: Record<string, WorkoutSetLog> = {};
    for (const w of workouts) {
      for (const ex of w.exercises) {
        if (map[ex.name]) continue;
        const done = ex.sets.filter((s) => s.completed);
        if (done.length > 0) {
          const mode = exerciseMode(ex);
          const score = (x: WorkoutSetLog) =>
            mode === 'time'
              ? x.durationSec || 0
              : mode === 'distance'
                ? x.distanceKm || 0
                : (x.weightKg + (mode === 'bodyweight' ? 1 : 0)) * x.reps;
          map[ex.name] = done.reduce((a, b) => (score(b) > score(a) ? b : a));
        }
      }
    }
    return map;
  }, [workouts]);

  /** Surcharge progressive : charge proposée à partir de la dernière performance. */
  const planExercise = (ex: ProgramExercise) => {
    const mode = exerciseMode(ex);
    const prev = lastExerciseMap[ex.name];
    if (mode === 'time' || mode === 'distance') {
      const sets = isDeload ? Math.max(1, Math.round(ex.targetSets * 0.6)) : Math.max(1, ex.targetSets);
      const targetSec = mode === 'time' ? parseTargetSeconds(ex.targetReps) : prev?.durationSec || 0;
      const km = mode === 'distance' ? parseTargetKm(ex.targetReps) || prev?.distanceKm || 0 : 0;
      let suggestion = prev ? `Dernière : ${formatSet(prev, mode)}` : `Objectif : ${ex.targetReps}`;
      if (isDeload) suggestion = 'Deload : volume réduit, reste en aisance';
      return { weight: 0, reps: 0, sets, suggestion, durationSec: targetSec, distanceKm: km };
    }
    if (mode === 'bodyweight') {
      const top = topOfRange(ex.targetReps);
      let reps = prev ? prev.reps : parseInt(ex.targetReps, 10) || 8;
      let weight = prev ? prev.weightKg : 0;
      let suggestion = prev ? `Dernière : ${formatSet(prev, mode)}` : 'Première fois : technique propre avant tout';
      if (prev && top && prev.reps >= top) {
        if (weight > 0) {
          weight += 2.5;
          suggestion = 'Haut de fourchette atteint → +2,5 kg de lest';
        } else {
          reps = parseInt(ex.targetReps, 10) || reps;
          suggestion = 'Haut de fourchette atteint → passe à la variante plus dure ou ajoute du lest';
        }
      }
      let sets = Math.max(1, ex.targetSets);
      if (isDeload) {
        sets = Math.max(1, Math.round(sets * 0.6));
        suggestion = 'Deload : −40 % de séries, garde 3-4 reps en réserve';
      }
      return { weight, reps, sets, suggestion, durationSec: 0, distanceKm: 0 };
    }
    const top = topOfRange(ex.targetReps);
    const isLower = (ex.muscles || getExerciseMuscleInfo(ex.name).primary).some((m) =>
      LOWER_BODY.includes(m)
    );
    const increment = isLower ? 5 : 2.5;
    let weight = prev ? prev.weightKg : ex.defaultWeightKg;
    let reps = prev ? prev.reps : parseInt(ex.targetReps, 10) || 8;
    let suggestion = prev ? `Dernière : ${prev.weightKg} kg × ${prev.reps}` : 'Première fois : reste prudent';
    if (prev && top && prev.reps >= top && prev.weightKg > 0) {
      weight = prev.weightKg + increment;
      reps = parseInt(ex.targetReps, 10) || reps;
      suggestion = `Haut de fourchette atteint → +${increment} kg`;
    }
    let sets = Math.max(1, ex.targetSets);
    if (isDeload) {
      sets = Math.max(1, Math.round(sets * 0.6));
      weight = Math.round(weight * 0.9 * 2) / 2;
      suggestion = 'Deload : −40 % de séries, charges allégées, RIR 3-4';
    }
    return { weight, reps, sets, suggestion, durationSec: 0, distanceKm: 0 };
  };

  const launchSession = (id: string, name: string, exercises: ProgramExercise[]) => {
    const meta: Record<string, ExerciseMeta> = {};
    const logs: WorkoutExerciseLog[] = exercises.map((ex) => {
      const plan = planExercise(ex);
      const mode = exerciseMode(ex);
      meta[ex.id] = {
        mode,
        restSeconds: ex.restSeconds,
        notes: ex.notes,
        rir: isDeload ? '3-4' : ex.rir,
        tempo: ex.tempo,
        targetReps: ex.targetReps,
        alternatives: ex.alternatives,
        suggestion: plan.suggestion,
        muscles: ex.muscles,
      };
      return {
        id: ex.id,
        name: ex.name,
        mode,
        sport: ex.sport || 'musculation',
        sets: Array.from({ length: plan.sets }, (_, idx) =>
          makeSet(mode, `${ex.id}_s${idx + 1}`, {
            weightKg: plan.weight,
            reps: plan.reps,
            durationSec: plan.durationSec,
            distanceKm: plan.distanceKm,
          })
        ),
      };
    });
    setActiveProgramId(id);
    setActiveProgramName(name);
    setActiveExercises(logs);
    setActiveMeta(meta);
    setHiddenSchemas({});
    setElapsedSec(0);
    setRestRemaining(0);
    setSubTab('program');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const startProgram = (program: WorkoutProgram) => launchSession(program.id, program.name, program.exercises);

  useEffect(() => {
    if (pendingProgramToStart) {
      startProgram(pendingProgramToStart);
      setPendingProgramToStart(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingProgramToStart]);

  useEffect(() => {
    if (pendingAdaptProgram) {
      openAdapt(pendingAdaptProgram);
      setPendingAdaptProgram(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingAdaptProgram]);

  useEffect(() => {
    if (!activeProgramId) return;
    const interval = setInterval(() => setElapsedSec((p) => p + 1), 1000);
    return () => clearInterval(interval);
  }, [activeProgramId]);

  useEffect(() => {
    if (restRemaining <= 0) return;
    const interval = setInterval(() => setRestRemaining((p) => (p <= 1 ? 0 : p - 1)), 1000);
    return () => clearInterval(interval);
  }, [restRemaining]);

  /* ---------------- Séance en cours ---------------- */

  const updateSetField = (
    exIdx: number,
    setIdx: number,
    field: 'weightKg' | 'reps' | 'durationSec' | 'distanceKm',
    value: number
  ) => {
    setActiveExercises((prev) =>
      prev.map((ex, i) =>
        i !== exIdx
          ? ex
          : { ...ex, sets: ex.sets.map((s, j) => (j !== setIdx ? s : { ...s, [field]: Math.max(0, value) })) }
      )
    );
  };

  const toggleSetCompleted = (exIdx: number, setIdx: number) => {
    const ex = activeExercises[exIdx];
    const set = ex?.sets[setIdx];
    if (set && !set.completed) setRestRemaining(activeMeta[ex.id]?.restSeconds || 90);
    setActiveExercises((prev) =>
      prev.map((e, i) =>
        i !== exIdx ? e : { ...e, sets: e.sets.map((s, j) => (j !== setIdx ? s : { ...s, completed: !s.completed })) }
      )
    );
  };

  const addSetToExercise = (exIdx: number) => {
    setActiveExercises((prev) =>
      prev.map((ex, i) => {
        if (i !== exIdx) return ex;
        const last = ex.sets[ex.sets.length - 1];
        return {
          ...ex,
          sets: [
            ...ex.sets,
            last
              ? { ...last, id: createId('set'), completed: false }
              : makeSet(exerciseMode(ex), createId('set'), { weightKg: 20, reps: 10, durationSec: 60 }),
          ],
        };
      })
    );
  };

  const removeSetFromExercise = (exIdx: number, setIdx: number) => {
    setActiveExercises((prev) =>
      prev.map((ex, i) => (i !== exIdx ? ex : { ...ex, sets: ex.sets.filter((_, j) => j !== setIdx) }))
    );
  };

  /** Remplace un exercice par une alternative proposée par le coach. */
  const swapExercise = (exIdx: number, newName: string) => {
    const prev = lastExerciseMap[newName];
    setActiveExercises((list) =>
      list.map((ex, i) =>
        i !== exIdx
          ? ex
          : {
              ...ex,
              name: newName,
              sets: ex.sets.map((s) => ({
                ...s,
                weightKg: prev ? prev.weightKg : s.weightKg,
                reps: prev ? prev.reps : s.reps,
                ...(prev && s.durationSec !== undefined ? { durationSec: prev.durationSec || s.durationSec } : {}),
                ...(prev && s.distanceKm !== undefined ? { distanceKm: prev.distanceKm || s.distanceKm } : {}),
                completed: false,
              })),
            }
      )
    );
    const id = activeExercises[exIdx]?.id;
    if (id) {
      setActiveMeta((m) => ({
        ...m,
        [id]: {
          ...m[id],
          muscles: undefined, // nouvel exercice : muscles déduits de son nom
          alternatives: (m[id]?.alternatives || []).filter((a) => a !== newName).concat(activeExercises[exIdx].name),
          suggestion: prev
            ? `Dernière : ${formatSet(prev, m[id]?.mode || 'weight')}`
            : 'Exercice remplacé : ajuste la charge',
        },
      }));
    }
  };

  const addExerciseToSession = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newExerciseName.trim().slice(0, 80);
    if (!name) return;
    const prev = lastExerciseMap[name];
    setActiveExercises((list) => [
      ...list,
      {
        id: createId('ex'),
        name,
        mode: newExerciseMode,
        sport: list[0]?.sport || 'musculation',
        sets: Array.from({ length: newExerciseMode === 'distance' ? 1 : 3 }, () =>
          makeSet(newExerciseMode, createId('set'), {
            weightKg: prev?.weightKg ?? (newExerciseMode === 'weight' ? 20 : 0),
            reps: prev?.reps ?? 10,
            durationSec: prev?.durationSec ?? (newExerciseMode === 'time' ? 60 : 0),
            distanceKm: prev?.distanceKm ?? 0,
          })
        ),
      },
    ]);
    setNewExerciseName('');
  };

  const activeSummary = useMemo(() => {
    let totalVolumeKg = 0;
    let totalSets = 0;
    let plannedSets = 0;
    let totalKm = 0;
    for (const ex of activeExercises) {
      const mode = exerciseMode(ex);
      for (const s of ex.sets) {
        plannedSets += 1;
        if (s.completed) {
          totalSets += 1;
          if (mode === 'weight' || mode === 'bodyweight') totalVolumeKg += s.weightKg * s.reps;
          if (mode === 'distance') totalKm += s.distanceKm || 0;
        }
      }
    }
    return {
      totalVolumeKg: Math.round(totalVolumeKg),
      totalSets,
      plannedSets,
      totalKm: Math.round(totalKm * 100) / 100,
    };
  }, [activeExercises]);

  const finishWorkout = async () => {
    if (!activeProgramId || isSaving) return;
    setIsSaving(true);
    try {
      await saveWorkoutSession({
        programId: activeProgramId,
        programName: activeProgramName,
        dateKey: toDateKey(),
        durationSeconds: elapsedSec,
        totalVolumeKg: activeSummary.totalVolumeKg,
        totalSets: activeSummary.totalSets,
        exercises: activeExercises,
      });
      setActiveProgramId(null);
      setActiveExercises([]);
      setRestRemaining(0);
      setSubTab('history');
    } finally {
      setIsSaving(false);
    }
  };

  /* ---------------- Mes sports ---------------- */

  const sports = profile?.sports || [];

  function openSportsModal() {
    setSportsDraft(sports.map((sp) => ({ ...sp })));
    setShowSportsModal(true);
  }

  const handleSaveSports = async (regenerate: boolean) => {
    if (sportsSaving) return;
    setSportsSaving(true);
    try {
      await saveSports(sportsDraft);
      setShowSportsModal(false);
      if (regenerate) {
        setRegenError(null);
        setShowRegenModal(true);
      }
    } finally {
      setSportsSaving(false);
    }
  };

  /* ---------------- Coach ---------------- */

  const handleRegenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (regenerating) return;
    setRegenerating(true);
    setRegenError(null);
    try {
      await saveTrainingDays(regenDays);
      const meta = await regenerateProgramWithCoach(regenFocus, regenDays);
      if (meta) {
        setCoachMeta(meta);
        setShowRationale(true);
      }
      setShowRegenModal(false);
    } catch (err) {
      setRegenError(err instanceof Error ? err.message : 'Le coach IA est indisponible.');
    } finally {
      setRegenerating(false);
    }
  };

  function openAdapt(program: WorkoutProgram) {
    setAdaptFor(program);
    setAdaptReason(null);
    setAdaptDetails('');
    setAdaptResult(null);
    setAdaptError(null);
  }

  const requestAdaptation = async () => {
    if (!adaptFor || !adaptReason || !profile || adaptLoading) return;
    setAdaptLoading(true);
    setAdaptError(null);
    try {
      const result = await fetchAdaptedSession({
        profile,
        reason: adaptReason,
        details: adaptDetails,
        availableMinutes: adaptReason === 'short_time' ? Number(adaptMinutes) || 30 : undefined,
        plannedSession: adaptFor,
        weekProgram: programs,
        workouts,
      });
      setAdaptResult(result);
    } catch (err) {
      setAdaptError(err instanceof Error ? err.message : 'Le coach IA est indisponible.');
    } finally {
      setAdaptLoading(false);
    }
  };

  const startAdapted = () => {
    if (!adaptFor || !adaptResult) return;
    const exercises = adaptResult.exercises.map((ex) => coachExerciseToProgramExercise(ex, adaptResult.sport));
    launchSession(`adapt_${adaptFor.id}`.slice(0, 128), adaptResult.title, exercises);
    setAdaptFor(null);
  };

  /* ---------------- Création manuelle ---------------- */

  const handleSaveProgram = async (value: ProgramEditorValue) => {
    if (editingProgram) {
      await updateProgram(editingProgram.id, value);
    } else {
      await addProgram(value.name, value.subtitle, value.dayLabel, value.exercises);
    }
    if (user) saveProgramMode(user.uid, 'manual');
  };

  const handleClearPrograms = async () => {
    if (!window.confirm('Supprimer toutes les séances du programme pour repartir de zéro ?')) return;
    await clearPrograms();
    if (user) saveProgramMode(user.uid, 'manual');
    setCoachMeta(null);
  };

  /* ================================================================ */

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">Sport</h1>
          <p className="text-xs text-[#878787]">Programme du coach IA · carnet d’entraînement</p>
        </div>
        {!activeProgramId && (
          <div className="flex gap-1 p-1 rounded-xl bg-white/[0.04] border border-white/[0.07] self-start sm:self-auto">
            {(
              [
                { id: 'program', label: 'Programme' },
                { id: 'history', label: `Historique (${workouts.length})` },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`min-h-[36px] px-4 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  subTab === t.id ? 'bg-[#2e2e2e] text-white' : 'text-[#878787] hover:text-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* ============ SÉANCE EN COURS ============ */}
      {activeProgramId && (
        <div className="space-y-4">
          <div className="glass rounded-2xl p-4 sm:p-5 space-y-4 sticky top-16 lg:top-4 z-20">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <span className="text-xs text-[#878787]">
                  Séance en cours{isDeload ? ' · semaine deload' : ''}
                </span>
                <h2 className="font-display text-xl font-bold text-white truncate">{activeProgramName}</h2>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm('Abandonner la séance en cours ?')) {
                      setActiveProgramId(null);
                      setActiveExercises([]);
                    }
                  }}
                  className="min-h-[40px] px-3 rounded-xl border border-white/10 text-xs font-medium text-[#a1a1a1] hover:text-white"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  onClick={finishWorkout}
                  disabled={isSaving}
                  className="min-h-[40px] px-4 rounded-xl bg-white text-black text-xs font-semibold disabled:opacity-50"
                >
                  {isSaving ? 'Enregistrement…' : 'Terminer'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-4 gap-2 pt-3 border-t border-white/[0.07]">
              <div>
                <span className="text-[11px] text-[#878787] block">Durée</span>
                <span className="text-lg font-bold text-white tabular-nums">{formatSecondsClock(elapsedSec)}</span>
              </div>
              <div>
                <span className="text-[11px] text-[#878787] block">
                  {activeSummary.totalKm > 0 && activeSummary.totalVolumeKg === 0 ? 'Distance' : 'Volume'}
                </span>
                <span className="text-lg font-bold text-white tabular-nums">
                  {activeSummary.totalKm > 0 && activeSummary.totalVolumeKg === 0 ? (
                    <>
                      {activeSummary.totalKm.toLocaleString('fr-FR')}
                      <span className="text-[11px] text-[#878787] ml-0.5">km</span>
                    </>
                  ) : (
                    <>
                      {activeSummary.totalVolumeKg.toLocaleString('fr-FR')}
                      <span className="text-[11px] text-[#878787] ml-0.5">kg</span>
                    </>
                  )}
                </span>
              </div>
              <div>
                <span className="text-[11px] text-[#878787] block">Séries</span>
                <span className="text-lg font-bold text-white tabular-nums">
                  {activeSummary.totalSets}
                  <span className="text-xs text-[#878787]">/{activeSummary.plannedSets}</span>
                </span>
              </div>
              <button
                type="button"
                onClick={() => setRestRemaining(restRemaining > 0 ? 0 : 90)}
                className={`rounded-xl text-left px-2 -my-1 transition-colors ${restRemaining > 0 ? 'bg-white text-black' : ''}`}
              >
                <span className={`text-[11px] block ${restRemaining > 0 ? 'text-black/60' : 'text-[#878787]'}`}>
                  <Clock className="w-3 h-3 inline -mt-0.5 mr-0.5" />
                  Repos
                </span>
                <span className="text-lg font-bold tabular-nums">
                  {restRemaining > 0 ? formatSecondsClock(restRemaining) : 'Prêt'}
                </span>
              </button>
            </div>
            {restRemaining > 0 && (
              <div className="flex items-center gap-1.5">
                {[-15, 15, 30].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setRestRemaining((r) => Math.max(0, r + d))}
                    className="min-h-[32px] px-2.5 rounded-lg bg-white/[0.06] border border-white/10 text-xs text-[#a1a1a1] hover:text-white tabular-nums"
                  >
                    {d > 0 ? `+${d}` : d}s
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setRestRemaining(0)}
                  aria-label="Arrêter le repos"
                  className="min-h-[32px] px-2 rounded-lg border border-white/10 text-[#878787] hover:text-white ml-auto"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          {activeExercises.map((exercise, exIdx) => {
            const meta = activeMeta[exercise.id] || {};
            const schemaHidden = hiddenSchemas[exercise.id] ?? false;
            const doneSets = exercise.sets.filter((s) => s.completed).length;
            const mode = exerciseMode(exercise);
            const timed = mode === 'time' || mode === 'distance';
            return (
              <div key={exercise.id} className="glass rounded-2xl p-4 sm:p-5 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <h3 className="font-display text-base font-semibold text-white">
                      {exercise.name}
                      {doneSets === exercise.sets.length && exercise.sets.length > 0 && (
                        <Check className="w-4 h-4 inline ml-1.5 text-emerald-400" />
                      )}
                    </h3>
                    <div className="flex flex-wrap gap-1.5 text-[11px]">
                      {meta.targetReps && (
                        <span className="px-2 py-0.5 rounded-full bg-white/[0.06] text-[#d4d4d4]">
                          {meta.targetReps}
                          {timed || /[a-z]/i.test(meta.targetReps) ? '' : ' reps'}
                        </span>
                      )}
                      {meta.rir && (
                        <span className="px-2 py-0.5 rounded-full bg-white/[0.06] text-[#d4d4d4]">
                          {timed ? meta.rir : `RIR ${meta.rir}`}
                        </span>
                      )}
                      {meta.restSeconds && (
                        <span className="px-2 py-0.5 rounded-full bg-white/[0.06] text-[#d4d4d4]">{meta.restSeconds}s repos</span>
                      )}
                      {meta.tempo && meta.tempo !== 'contrôlé' && (
                        <span className="px-2 py-0.5 rounded-full bg-white/[0.06] text-[#d4d4d4]">tempo {meta.tempo}</span>
                      )}
                    </div>
                    {meta.suggestion && <p className="text-xs text-[#a1a1a1]">{meta.suggestion}</p>}
                    {meta.notes && <p className="text-[11px] text-[#878787]">{meta.notes}</p>}
                  </div>
                  <button
                    type="button"
                    onClick={() => setHiddenSchemas((p) => ({ ...p, [exercise.id]: !schemaHidden }))}
                    aria-label={schemaHidden ? 'Afficher les muscles' : 'Masquer les muscles'}
                    className="min-h-[36px] min-w-[36px] rounded-lg border border-white/10 bg-white/[0.04] text-[#a1a1a1] hover:text-white flex items-center justify-center shrink-0"
                  >
                    {schemaHidden ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                  </button>
                </div>

                {!schemaHidden && (!timed || (meta.muscles && meta.muscles.length > 0)) && (
                  <MuscleDiagram exerciseName={exercise.name} muscles={meta.muscles} compact />
                )}

                {meta.alternatives && meta.alternatives.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <ArrowLeftRight className="w-3.5 h-3.5 text-[#878787]" />
                    {meta.alternatives.map((alt) => (
                      <button
                        key={alt}
                        type="button"
                        onClick={() => swapExercise(exIdx, alt)}
                        className="px-2.5 py-1 rounded-full border border-white/10 text-[11px] text-[#a1a1a1] hover:text-white hover:border-white/30 transition-colors"
                      >
                        {alt}
                      </button>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-12 gap-2 text-[11px] text-[#878787] px-1">
                  <span className="col-span-2">{mode === 'distance' ? 'Bloc' : 'Série'}</span>
                  {mode === 'time' ? (
                    <span className="col-span-7 text-center">Durée (secondes)</span>
                  ) : mode === 'distance' ? (
                    <>
                      <span className="col-span-4 text-center">km</span>
                      <span className="col-span-3 text-center">min</span>
                    </>
                  ) : (
                    <>
                      <span className="col-span-4 text-center">{mode === 'bodyweight' ? 'Lest kg' : 'kg'}</span>
                      <span className="col-span-3 text-center">Reps</span>
                    </>
                  )}
                  <span className="col-span-3 text-right">Fait</span>
                </div>
                <div className="space-y-2">
                  {exercise.sets.map((set, setIdx) => (
                    <div
                      key={set.id}
                      className={`grid grid-cols-12 gap-2 items-center rounded-xl px-2 py-1.5 border transition-colors ${
                        set.completed ? 'bg-white/[0.08] border-white/20' : 'bg-black/30 border-white/[0.06]'
                      }`}
                    >
                      <div className="col-span-2 flex items-center gap-1">
                        <span className="text-sm font-semibold text-white tabular-nums">{setIdx + 1}</span>
                        {exercise.sets.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeSetFromExercise(exIdx, setIdx)}
                            aria-label="Retirer la série"
                            className="text-[#555] hover:text-white p-1"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                      {mode === 'time' ? (
                        <div className="col-span-7">
                          <input
                            type="number"
                            inputMode="numeric"
                            min="0"
                            step="5"
                            value={set.durationSec ?? 0}
                            onChange={(e) => updateSetField(exIdx, setIdx, 'durationSec', Number(e.target.value))}
                            className={setInputCls}
                          />
                        </div>
                      ) : mode === 'distance' ? (
                        <>
                          <div className="col-span-4">
                            <input
                              type="number"
                              inputMode="decimal"
                              min="0"
                              step="0.1"
                              value={set.distanceKm ?? 0}
                              onChange={(e) => updateSetField(exIdx, setIdx, 'distanceKm', Number(e.target.value))}
                              className={setInputCls}
                            />
                          </div>
                          <div className="col-span-3">
                            <input
                              type="number"
                              inputMode="decimal"
                              min="0"
                              step="0.5"
                              value={Math.round(((set.durationSec ?? 0) / 60) * 10) / 10}
                              onChange={(e) =>
                                updateSetField(exIdx, setIdx, 'durationSec', Math.round(Number(e.target.value) * 60))
                              }
                              className={setInputCls}
                            />
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="col-span-4">
                            <input
                              type="number"
                              inputMode="decimal"
                              step="0.5"
                              min="0"
                              value={set.weightKg}
                              onChange={(e) => updateSetField(exIdx, setIdx, 'weightKg', Number(e.target.value))}
                              className={setInputCls}
                            />
                          </div>
                          <div className="col-span-3">
                            <input
                              type="number"
                              inputMode="numeric"
                              min="0"
                              value={set.reps}
                              onChange={(e) => updateSetField(exIdx, setIdx, 'reps', Number(e.target.value))}
                              className={setInputCls}
                            />
                          </div>
                        </>
                      )}
                      <div className="col-span-3 flex justify-end">
                        <button
                          type="button"
                          onClick={() => toggleSetCompleted(exIdx, setIdx)}
                          aria-label={`Valider série ${setIdx + 1}`}
                          className={`min-h-[40px] w-full max-w-[64px] rounded-lg border flex items-center justify-center transition-colors ${
                            set.completed
                              ? 'bg-white border-white text-black'
                              : 'bg-white/[0.04] border-white/10 text-[#878787] hover:text-white'
                          }`}
                        >
                          <Check className="w-4 h-4 stroke-[2.5]" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => addSetToExercise(exIdx)}
                  className="w-full min-h-[38px] rounded-xl border border-dashed border-white/10 text-xs font-medium text-[#a1a1a1] hover:text-white hover:border-white/30"
                >
                  + Ajouter une série
                </button>
              </div>
            );
          })}

          <form onSubmit={addExerciseToSession} className="glass rounded-2xl p-3 flex items-center gap-2">
            <input
              type="text"
              value={newExerciseName}
              onChange={(e) => setNewExerciseName(e.target.value)}
              placeholder="Ajouter un exercice…"
              maxLength={80}
              className={`${inputCls} flex-1 min-w-0`}
            />
            <select
              value={newExerciseMode}
              onChange={(e) => setNewExerciseMode(e.target.value as ExerciseMode)}
              aria-label="Type de suivi"
              className="h-11 px-2 rounded-xl bg-black/40 border border-white/10 text-xs text-white focus:outline-none shrink-0"
            >
              {(Object.keys(MODE_LABEL) as ExerciseMode[]).map((m) => (
                <option key={m} value={m}>
                  {MODE_LABEL[m]}
                </option>
              ))}
            </select>
            <button type="submit" className="min-h-[44px] px-4 rounded-xl bg-white text-black text-xs font-semibold shrink-0">
              Ajouter
            </button>
          </form>
        </div>
      )}

      {/* ============ PROGRAMME ============ */}
      {!activeProgramId && subTab === 'program' && (
        <div className="space-y-4">
          {/* Programme de secours : le coach IA n'a pas encore généré le programme */}
          {programMode !== 'manual' &&
            ((!coachMeta && programs.length > 0) || (user && loadCoachError(user.uid))) && (
            <section className="rounded-2xl border border-amber-300/30 bg-amber-300/[0.06] p-4 space-y-2.5">
              <p className="text-sm font-semibold text-amber-200">
                {programs.length === 0
                  ? 'Le coach IA n’a pas pu créer ton programme'
                  : coachMeta
                    ? 'La dernière génération a échoué'
                    : 'Programme non personnalisé'}
              </p>
              <p className="text-xs text-[#d4d4d4] leading-relaxed">
                {programs.length === 0
                  ? 'Réessaie : ta demande et tes réglages sont gardés.'
                  : coachMeta
                    ? 'Ton programme précédent est conservé. Réessaie quand tu veux : ta demande est gardée.'
                    : 'Ces séances ne viennent pas du coach IA : elles ne tiennent pas compte de tes sports, de ta durée de séance ni de tes douleurs.'}
              </p>
              {user && loadCoachError(user.uid) && (
                <p className="text-[11px] text-[#a1a1a1]">Dernière erreur : {loadCoachError(user.uid)}</p>
              )}
              <button
                type="button"
                onClick={() => {
                  setRegenError(null);
                  setShowRegenModal(true);
                }}
                className="min-h-[40px] px-4 rounded-xl bg-white text-black text-xs font-semibold flex items-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Créer mon programme avec le coach IA
              </button>
            </section>
          )}

          {/* Carte coach */}
          <section className="glass rounded-2xl p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-1.5 text-xs text-[#878787]">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Coach IA · {profile ? GOAL_LABEL[profile.primaryGoal] : ''}</span>
                </div>
                <h2 className="font-display text-xl font-bold text-white">
                  {coachMeta?.splitName ||
                    (programs.length > 0
                      ? programMode === 'manual'
                        ? 'Mon programme'
                        : `${programs.length} séances / semaine`
                      : 'Aucun programme')}
                </h2>
                {profile && (
                  <p className="text-xs text-[#a1a1a1]">
                    {profile.sessionsPerWeek} séances · {profile.sessionDurationMin} min · {profile.equipment}
                    {profile.limitations ? ` · ${profile.limitations}` : ''}
                  </p>
                )}
                {sports.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1.5">
                    {sports.map((sp) => (
                      <span
                        key={sp.id}
                        className={`px-2 py-0.5 rounded-full text-[11px] border ${
                          sp.tracked
                            ? 'bg-white/[0.08] border-white/15 text-white'
                            : 'border-white/[0.07] text-[#878787]'
                        }`}
                        title={sp.tracked ? 'Assisté par le coach IA' : 'Sans assistance : géré par toi'}
                      >
                        {sportEmoji(sp.id)} {sp.name}
                        {sp.tracked ? ` · ${sp.sessionsPerWeek}×` : ' · sans assistance'}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {programs.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#878787]">Bloc de {BLOCK_WEEKS} semaines</span>
                  <span className={`font-semibold ${isDeload ? 'text-amber-300' : 'text-white'}`}>
                    {blockWeek > BLOCK_WEEKS
                      ? 'Bloc terminé'
                      : `Semaine ${blockWeek}${isDeload ? ' · deload' : ''}`}
                  </span>
                </div>
                <div className="grid grid-cols-6 gap-1">
                  {Array.from({ length: BLOCK_WEEKS }, (_, i) => (
                    <div
                      key={i}
                      className={`h-1.5 rounded-full ${
                        i + 1 < blockWeek
                          ? 'bg-white'
                          : i + 1 === blockWeek
                            ? i + 1 === BLOCK_WEEKS
                              ? 'bg-amber-300'
                              : 'bg-white/70'
                            : 'bg-white/10'
                      }`}
                    />
                  ))}
                </div>
                {coachMeta?.blockPlan && <p className="text-[11px] text-[#878787]">{coachMeta.blockPlan}</p>}
              </div>
            )}

            {coachMeta && (coachMeta.rationale || coachMeta.progressionRule) && (
              <div>
                <button
                  type="button"
                  onClick={() => setShowRationale((v) => !v)}
                  className="flex items-center gap-1.5 text-xs font-medium text-[#a1a1a1] hover:text-white"
                >
                  <Info className="w-3.5 h-3.5" />
                  Pourquoi ce programme ?
                  {showRationale ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </button>
                {showRationale && (
                  <div className="mt-2 space-y-2 text-xs text-[#d4d4d4] leading-relaxed">
                    <p>{coachMeta.rationale}</p>
                    {coachMeta.progressionRule && (
                      <p>
                        <span className="text-[#878787]">Progression : </span>
                        {coachMeta.progressionRule}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={openSportsModal}
                className="col-span-2 min-h-[42px] px-3 rounded-xl bg-white/[0.06] border border-white/10 text-xs font-semibold text-white hover:border-white/30 flex items-center justify-center gap-1.5"
              >
                <Layers className="w-3.5 h-3.5" />
                Mes sports & assistance {sports.length > 0 ? `(${sports.filter((x) => x.tracked).length} assistés / ${sports.length})` : ''}
              </button>
              <button
                type="button"
                onClick={() => {
                  setRegenError(null);
                  setShowRegenModal(true);
                }}
                className="min-h-[42px] px-3 rounded-xl bg-white text-black text-xs font-semibold flex items-center justify-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {programs.length > 0 ? 'Régénérer' : 'Créer mon programme'}
              </button>
              <button
                type="button"
                onClick={() => setShowOnboardingOverride(true)}
                className="min-h-[42px] px-3 rounded-xl bg-white/[0.06] border border-white/10 text-xs font-semibold text-white hover:border-white/30 flex items-center justify-center gap-1.5"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                Profil &amp; matériel
              </button>
            </div>
          </section>

          {/* Volume hebdomadaire */}
          {volume.length > 0 && (
            <section className="glass rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-display text-base font-semibold text-white">Volume par muscle</h2>
                <span className="text-[11px] text-[#878787]">
                  séries / semaine · cible {target.min}-{target.max}
                </span>
              </div>
              <div className="space-y-2">
                {volume.map((v) => {
                  const inRange = v.sets >= target.min && v.sets <= target.max;
                  return (
                    <div key={v.muscle} className="grid grid-cols-[110px_1fr_28px] items-center gap-2.5">
                      <span className="text-xs text-[#d4d4d4] truncate">{v.label}</span>
                      <div className="relative h-2 rounded-full bg-white/[0.06] overflow-hidden">
                        <div
                          className="absolute inset-y-0 bg-white/[0.08]"
                          style={{
                            left: `${(target.min / maxVolume) * 100}%`,
                            width: `${((target.max - target.min) / maxVolume) * 100}%`,
                          }}
                        />
                        <div
                          className={`relative h-full rounded-full ${inRange ? 'bg-white' : 'bg-white/45'}`}
                          style={{ width: `${Math.min(100, (v.sets / maxVolume) * 100)}%` }}
                        />
                      </div>
                      <span className="text-xs font-semibold text-white tabular-nums text-right">{v.sets}</span>
                    </div>
                  );
                })}
              </div>
              <p className="text-[11px] text-[#878787]">
                Zone grisée = volume recommandé pour ton niveau. Les petits muscles (biceps, mollets…) reçoivent aussi du travail indirect.
              </p>
            </section>
          )}

          {/* Séances */}
          <div className="flex items-center justify-between gap-3 pt-1">
            <h2 className="font-display text-base font-semibold text-white">Séances de la semaine</h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => launchSession('free_session', 'Séance libre', [])}
                className="min-h-[36px] px-3 rounded-xl border border-white/10 bg-white/[0.04] text-xs font-medium text-white hover:border-white/30"
              >
                Séance libre
              </button>
              <button
                type="button"
                onClick={() => setEditingProgram(null)}
                aria-label="Créer une séance"
                className="min-h-[36px] min-w-[36px] rounded-xl border border-white/10 bg-white/[0.04] text-white hover:border-white/30 flex items-center justify-center"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>

          {programs.length === 0 && (
            <div className="glass rounded-2xl p-8 text-center space-y-2">
              <Dumbbell className="w-6 h-6 text-[#555] mx-auto" />
              <p className="text-sm text-white font-medium">Pas encore de programme</p>
              <p className="text-xs text-[#878787]">
                Crée tes séances toi-même, ou laisse le coach IA construire ton bloc.
              </p>
              <div className="flex flex-col sm:flex-row gap-2 justify-center pt-2">
                <button
                  type="button"
                  onClick={() => setEditingProgram(null)}
                  className="min-h-[42px] px-4 rounded-xl bg-white text-black text-xs font-semibold flex items-center justify-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" /> Créer ma séance
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRegenError(null);
                    setShowRegenModal(true);
                  }}
                  className="min-h-[42px] px-4 rounded-xl bg-white/[0.06] border border-white/10 text-xs font-semibold text-white flex items-center justify-center gap-1.5"
                >
                  <Sparkles className="w-3.5 h-3.5" /> Avec le coach IA
                </button>
              </div>
            </div>
          )}

          <div className="space-y-3">
            {sortedPrograms.map((program) => {
              const open = expandedProgramId === program.id;
              const done = doneThisWeek.has(program.id);
              const totalSets = program.exercises.reduce((a, e) => a + e.targetSets, 0);
              return (
                <div key={program.id} className="glass rounded-2xl overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setExpandedProgramId(open ? null : program.id)}
                    className="w-full p-4 sm:p-5 flex items-center justify-between gap-3 text-left"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2 text-[11px] text-[#878787]">
                        <span className="px-1.5 py-0.5 rounded-full bg-white/[0.06] text-[#d4d4d4]">
                          {sportEmoji(programSport(program))} {sportLabel(programSport(program), sports)}
                        </span>
                        {program.dayLabel && <span>{program.dayLabel}</span>}
                        {done && (
                          <span className="flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-emerald-400/10 text-emerald-300">
                            <Check className="w-3 h-3" /> Faite
                          </span>
                        )}
                      </div>
                      <h3 className="font-display text-lg font-bold text-white truncate">{program.name}</h3>
                      <p className="text-xs text-[#a1a1a1] truncate">
                        {humanizeFocus(program.subtitle)} · {program.exercises.length} exos · {totalSets} séries
                      </p>
                    </div>
                    {open ? (
                      <ChevronUp className="w-4 h-4 text-[#878787] shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-[#878787] shrink-0" />
                    )}
                  </button>

                  {open && (
                    <div className="px-4 sm:px-5 pb-4 sm:pb-5 space-y-3">
                      <div className="divide-y divide-white/[0.06] border-t border-white/[0.07]">
                        {program.exercises.map((ex) => {
                          const preview = previewExerciseId === ex.id;
                          return (
                            <div key={ex.id} className="py-2.5">
                              <button
                                type="button"
                                onClick={() => setPreviewExerciseId(preview ? null : ex.id)}
                                className="w-full flex items-center justify-between gap-3 text-left"
                              >
                                <span className="flex items-center gap-2.5 min-w-0">
                                  {(exerciseMode(ex) !== 'distance' || (ex.muscles && ex.muscles.length > 0)) && (
                                    <MuscleDiagram exerciseName={ex.name} muscles={ex.muscles} mini />
                                  )}
                                  <span className="text-sm text-white truncate">{ex.name}</span>
                                </span>
                                <span className="text-xs text-[#a1a1a1] tabular-nums shrink-0">
                                  {ex.targetSets}×{ex.targetReps}
                                  {ex.rir
                                    ? exerciseMode(ex) === 'time' || exerciseMode(ex) === 'distance'
                                      ? ` · ${ex.rir}`
                                      : ` · RIR ${ex.rir}`
                                    : ''}
                                </span>
                              </button>
                              {preview && (
                                <div className="mt-2.5 space-y-2 text-xs">
                                  {(exerciseMode(ex) !== 'distance' || (ex.muscles && ex.muscles.length > 0)) && (
                                    <MuscleDiagram exerciseName={ex.name} muscles={ex.muscles} compact />
                                  )}
                                  <div className="grid grid-cols-3 gap-2 text-[11px]">
                                    <div className="rounded-lg bg-white/[0.04] px-2 py-1.5">
                                      <span className="text-[#878787] block">
                                        {exerciseMode(ex) === 'weight' ? 'Charge départ' : 'Suivi'}
                                      </span>
                                      <span className="text-white font-semibold">
                                        {exerciseMode(ex) === 'weight' && ex.defaultWeightKg > 0
                                          ? `${ex.defaultWeightKg} kg`
                                          : MODE_LABEL[exerciseMode(ex)]}
                                      </span>
                                    </div>
                                    <div className="rounded-lg bg-white/[0.04] px-2 py-1.5">
                                      <span className="text-[#878787] block">Repos</span>
                                      <span className="text-white font-semibold">{ex.restSeconds || 90}s</span>
                                    </div>
                                    <div className="rounded-lg bg-white/[0.04] px-2 py-1.5">
                                      <span className="text-[#878787] block">Tempo</span>
                                      <span className="text-white font-semibold">{ex.tempo || 'contrôlé'}</span>
                                    </div>
                                  </div>
                                  {ex.notes && <p className="text-[#d4d4d4]">{ex.notes}</p>}
                                  {ex.progression && (
                                    <p className="text-[#a1a1a1]">
                                      <span className="text-[#878787]">Progression : </span>
                                      {ex.progression}
                                    </p>
                                  )}
                                  {ex.alternatives && ex.alternatives.length > 0 && (
                                    <p className="text-[#a1a1a1]">
                                      <span className="text-[#878787]">Alternatives : </span>
                                      {ex.alternatives.join(' · ')}
                                    </p>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                      <label className="flex items-center justify-between gap-3 text-xs">
                        <span className="text-[#878787]">Jour de la séance</span>
                        <select
                          value={WEEK_DAYS.includes(program.dayLabel) ? program.dayLabel : ''}
                          onChange={(e) => changeProgramDay(program, e.target.value)}
                          className="h-9 px-2 rounded-lg bg-black/40 border border-white/10 text-xs text-white focus:outline-none"
                        >
                          {!WEEK_DAYS.includes(program.dayLabel) && <option value="">{program.dayLabel || 'Libre'}</option>}
                          {WEEK_DAYS.map((d) => (
                            <option key={d} value={d}>
                              {d}
                            </option>
                          ))}
                        </select>
                      </label>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm(`Supprimer la séance « ${program.name} » ?`)) deleteProgram(program.id);
                          }}
                          aria-label={`Supprimer ${program.name}`}
                          className="min-h-[44px] min-w-[44px] rounded-xl border border-white/10 text-[#878787] hover:text-white flex items-center justify-center"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingProgram(program)}
                          aria-label={`Modifier ${program.name}`}
                          className="min-h-[44px] min-w-[44px] rounded-xl border border-white/10 text-[#878787] hover:text-white flex items-center justify-center"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openAdapt(program)}
                          className="min-h-[44px] px-3 rounded-xl bg-white/[0.06] border border-white/10 text-xs font-semibold text-white hover:border-white/30 flex items-center gap-1.5"
                        >
                          <Ban className="w-3.5 h-3.5" />
                          Je ne peux pas
                        </button>
                        <button
                          type="button"
                          onClick={() => startProgram(program)}
                          className="flex-1 min-h-[44px] rounded-xl bg-white text-black text-sm font-semibold active:scale-[0.98] transition-transform"
                        >
                          Démarrer
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          {programs.length > 0 && (
            <button
              type="button"
              onClick={handleClearPrograms}
              className="w-full min-h-[40px] text-xs text-[#878787] hover:text-white"
            >
              Tout supprimer et repartir de zéro
            </button>
          )}
        </div>
      )}

      {/* ============ HISTORIQUE ============ */}
      {!activeProgramId && subTab === 'history' && (
        <section className="space-y-3">
          {workouts.length === 0 ? (
            <div className="glass rounded-2xl p-10 text-center space-y-2">
              <Dumbbell className="w-6 h-6 text-[#555] mx-auto" />
              <p className="text-sm text-white font-medium">Aucune séance enregistrée</p>
              <p className="text-xs text-[#878787]">Lance une séance de ton programme pour suivre ton tonnage.</p>
            </div>
          ) : (
            workouts.map((w) => {
              const open = expandedWorkoutId === w.id;
              return (
                <div key={w.id} className="glass rounded-2xl p-4 sm:p-5 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => setExpandedWorkoutId(open ? null : w.id)}
                      className="flex-1 min-w-0 text-left space-y-1"
                    >
                      <div className="flex items-center gap-2 text-xs text-[#878787]">
                        <span className="capitalize">{formatFrenchDate(w.dateKey)}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{formatSecondsClock(w.durationSeconds)}</span>
                        {w.programId.startsWith('adapt_') && (
                          <span className="px-1.5 py-0.5 rounded-full bg-white/[0.06] text-[10px] text-[#d4d4d4]">alternative</span>
                        )}
                      </div>
                      <h3 className="font-display text-base font-bold text-white truncate">{w.programName}</h3>
                    </button>
                    <div className="flex items-center gap-1 shrink-0">
                      <div className="text-right mr-1">
                        <span className="text-base font-bold text-white block tabular-nums">
                          {w.totalVolumeKg > 0
                            ? `${w.totalVolumeKg.toLocaleString('fr-FR')} kg`
                            : (() => {
                                const km = w.exercises.reduce(
                                  (a, e) => a + e.sets.filter((s) => s.completed).reduce((b, s) => b + (s.distanceKm || 0), 0),
                                  0
                                );
                                return km > 0 ? `${Math.round(km * 100) / 100} km` : formatSecondsClock(w.durationSeconds);
                              })()}
                        </span>
                        <span className="text-[11px] text-[#878787] tabular-nums">{w.totalSets} séries</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setExpandedWorkoutId(open ? null : w.id)}
                        aria-label="Détails de la séance"
                        className="min-h-[40px] min-w-[36px] flex items-center justify-center text-[#878787] hover:text-white"
                      >
                        {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm('Supprimer cette séance de l’historique ?')) deleteWorkoutSession(w.id);
                        }}
                        aria-label="Supprimer la séance"
                        className="min-h-[40px] min-w-[36px] flex items-center justify-center text-[#555] hover:text-white"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  {open && (
                    <div className="pt-3 border-t border-white/[0.07] space-y-3">
                      {w.exercises.map((ex) => {
                        const completed = ex.sets.filter((s) => s.completed);
                        return (
                          <div key={ex.id} className="space-y-1">
                            <p className="text-xs font-semibold text-white">{ex.name}</p>
                            <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-[#a1a1a1] tabular-nums">
                              {completed.length === 0 ? (
                                <span className="text-[#555]">Aucune série validée</span>
                              ) : (
                                completed.map((s, idx) => (
                                  <span key={s.id}>
                                    S{idx + 1} : {formatSet(s, exerciseMode(ex))}
                                  </span>
                                ))
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </section>
      )}

      {/* ============ MODALE : JE NE PEUX PAS ============ */}
      {adaptFor && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-4"
          onClick={() => !adaptLoading && setAdaptFor(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[88dvh] overflow-y-auto rounded-2xl glass-strong p-5 sm:p-6 space-y-4 animate-fade-up"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs text-[#878787]">Séance prévue : {adaptFor.name}</p>
                <h3 className="font-display text-lg font-bold text-white">
                  {adaptResult ? 'Séance alternative' : 'Pourquoi tu ne peux pas ?'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setAdaptFor(null)}
                disabled={adaptLoading}
                aria-label="Fermer"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center text-[#878787] hover:text-white disabled:opacity-40"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {!adaptResult && (
              <>
                <div className="flex flex-wrap gap-2">
                  {REASONS.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setAdaptReason(r.id)}
                      className={`min-h-[38px] px-3.5 rounded-full border text-xs font-semibold transition-colors ${
                        adaptReason === r.id
                          ? 'bg-white text-black border-white'
                          : 'bg-white/[0.04] border-white/10 text-[#d4d4d4] hover:border-white/30'
                      }`}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>

                {adaptReason && (
                  <div className="space-y-3">
                    {adaptReason === 'short_time' && (
                      <label className="block space-y-1.5">
                        <span className="text-xs text-[#878787]">Temps disponible (minutes)</span>
                        <input
                          type="number"
                          inputMode="numeric"
                          min={10}
                          max={180}
                          value={adaptMinutes}
                          onChange={(e) => setAdaptMinutes(e.target.value)}
                          className={inputCls}
                        />
                      </label>
                    )}
                    <label className="block space-y-1.5">
                      <span className="text-xs text-[#878787]">Précise ta situation</span>
                      <textarea
                        rows={3}
                        value={adaptDetails}
                        onChange={(e) => setAdaptDetails(e.target.value)}
                        maxLength={400}
                        placeholder={REASONS.find((r) => r.id === adaptReason)?.hint}
                        className="w-full p-3 rounded-xl bg-black/40 border border-white/10 text-sm text-white placeholder-[#878787] focus:outline-none focus:border-white/40"
                      />
                    </label>
                  </div>
                )}

                {adaptError && (
                  <p className="text-xs text-red-300 bg-red-500/10 border border-red-500/20 rounded-xl px-3 py-2">{adaptError}</p>
                )}

                <button
                  type="button"
                  onClick={requestAdaptation}
                  disabled={!adaptReason || adaptLoading || (adaptReason === 'other' && !adaptDetails.trim())}
                  className="w-full min-h-[48px] rounded-xl bg-white text-black text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-40"
                >
                  {adaptLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Le coach cherche une alternative…
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      Trouver une alternative
                    </>
                  )}
                </button>
              </>
            )}

            {adaptResult && (
              <div className="space-y-4">
                <div className="space-y-1">
                  <h4 className="font-display text-xl font-bold text-white">{adaptResult.title}</h4>
                  <p className="text-xs text-[#a1a1a1]">
                    {sportEmoji(adaptResult.sport)} {sportLabel(adaptResult.sport, sports)} · {adaptResult.focus} · ~
                    {adaptResult.estimatedMinutes} min
                  </p>
                </div>
                <p className="text-sm text-[#d4d4d4] leading-relaxed">{adaptResult.explanation}</p>
                <div className="rounded-xl border border-white/[0.07] divide-y divide-white/[0.06]">
                  {adaptResult.exercises.map((ex, i) => (
                    <div key={`${ex.name}_${i}`} className="px-3 py-2.5 space-y-0.5">
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-sm text-white">{ex.name}</span>
                        <span className="text-xs text-[#a1a1a1] tabular-nums shrink-0">
                          {ex.sets}×{ex.reps} · {ex.mode === 'time' || ex.mode === 'distance' ? ex.rir : `RIR ${ex.rir}`}
                        </span>
                      </div>
                      {ex.notes && <p className="text-[11px] text-[#878787]">{ex.notes}</p>}
                    </div>
                  ))}
                </div>
                {adaptResult.weekAdjustment && (
                  <p className="text-xs text-[#d4d4d4] bg-white/[0.04] border border-white/[0.07] rounded-xl px-3 py-2.5">
                    <span className="text-[#878787]">Pour la suite de la semaine : </span>
                    {adaptResult.weekAdjustment}
                  </p>
                )}
                {adaptError && (
                  <p className="text-xs text-red-300 bg-red-500/10 border border-red-500/20 rounded-xl px-3 py-2">{adaptError}</p>
                )}
                <div className="grid grid-cols-[auto_1fr] gap-2">
                  <button
                    type="button"
                    onClick={requestAdaptation}
                    disabled={adaptLoading}
                    aria-label="Autre proposition"
                    className="min-h-[48px] px-4 rounded-xl bg-white/[0.06] border border-white/10 text-xs font-semibold text-white flex items-center gap-1.5 disabled:opacity-40"
                  >
                    {adaptLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                    Autre
                  </button>
                  <button
                    type="button"
                    onClick={startAdapted}
                    disabled={adaptLoading}
                    className="min-h-[48px] rounded-xl bg-white text-black text-sm font-semibold disabled:opacity-40"
                  >
                    Commencer cette séance
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setAdaptResult(null)}
                  className="w-full text-xs text-[#878787] hover:text-white"
                >
                  Changer la raison
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ============ MODALE : RÉGÉNÉRER ============ */}
      {showRegenModal && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-4"
          onClick={() => !regenerating && setShowRegenModal(false)}
        >
          <form
            onSubmit={handleRegenerate}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl glass-strong p-6 space-y-4 animate-fade-up"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-white" />
                <h3 className="font-display text-lg font-semibold text-white">
                  {programs.length > 0 ? 'Nouveau bloc avec le coach' : 'Créer mon programme'}
                </h3>
              </div>
              <button
                type="button"
                disabled={regenerating}
                onClick={() => setShowRegenModal(false)}
                aria-label="Fermer"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center text-[#878787] hover:text-white disabled:opacity-40"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-[#a1a1a1] leading-relaxed">
              Le coach construit un bloc de {BLOCK_WEEKS} semaines (5 semaines de progression + 1 deload) à partir de ton profil,
              de ton matériel et de tes {workouts.length} séance(s) enregistrées. Ton programme actuel sera remplacé.
            </p>

            <div className="space-y-1.5">
              <span className="text-xs text-[#878787]">Tes jours d’entraînement</span>
              <DaysPicker
                value={regenDays}
                onChange={setRegenDays}
                sessionsPerWeek={profile?.sessionsPerWeek}
              />
            </div>

            <label className="block space-y-1.5">
              <span className="text-xs text-[#878787]">Une demande particulière ? (optionnel)</span>
              <textarea
                rows={3}
                value={regenFocus}
                onChange={(e) => setRegenFocus(e.target.value)}
                maxLength={300}
                placeholder="Ex : priorité aux épaules et au dos, je veux progresser au squat, pas de soulevé de terre…"
                className="w-full p-3 rounded-xl bg-black/40 border border-white/10 text-sm text-white placeholder-[#878787] focus:outline-none focus:border-white/40"
              />
            </label>

            {regenError && (
              <p className="text-xs text-red-300 bg-red-500/10 border border-red-500/20 rounded-xl px-3 py-2">{regenError}</p>
            )}

            <button
              type="submit"
              disabled={regenerating}
              className="w-full min-h-[48px] rounded-xl bg-white text-black text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {regenerating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Le coach prépare ton bloc (≈ 1 min)…
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  Générer le programme
                </>
              )}
            </button>
          </form>
        </div>
      )}

      {/* ============ MODALE : MES SPORTS ============ */}
      {showSportsModal && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-4"
          onClick={() => setShowSportsModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl glass-strong p-6 space-y-4 animate-fade-up"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-semibold text-white">Mes sports</h3>
                <p className="text-xs text-[#878787] mt-0.5">
                  Ajoute tous tes sports. Active « Assistance du coach IA » pour ceux où tu veux un programme et une
                  progression ; désactive-la pour ceux que tu gères toi-même.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSportsModal(false)}
                aria-label="Fermer"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center text-[#878787] hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <SportsEditor value={sportsDraft} onChange={setSportsDraft} defaultLevel={profile?.level} />
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => handleSaveSports(false)}
                disabled={sportsSaving}
                className="min-h-[46px] rounded-xl bg-white/[0.06] border border-white/10 text-sm font-semibold text-white disabled:opacity-50"
              >
                Enregistrer
              </button>
              <button
                type="button"
                onClick={() => handleSaveSports(true)}
                disabled={sportsSaving}
                className="min-h-[46px] rounded-xl bg-white text-black text-sm font-semibold disabled:opacity-50 flex items-center justify-center gap-1.5"
              >
                {sportsSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                Enregistrer et régénérer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============ ÉDITEUR DE SÉANCE ============ */}
      {editingProgram !== undefined && (
        <ProgramEditor
          program={editingProgram}
          sports={sports}
          onSave={handleSaveProgram}
          onClose={() => setEditingProgram(undefined)}
        />
      )}
    </div>
  );
};
