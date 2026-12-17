import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Dumbbell,
  Eye,
  EyeOff,
  Loader2,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import { useLifeTrader } from '../context/LifeTraderContext';
import { createId, formatFrenchDate, formatSecondsClock, toDateKey } from '../lib/date';
import { MuscleDiagram, getExerciseMuscleInfo } from './MuscleDiagram';
import type { PrimaryGoal, ProgramExercise, WorkoutExerciseLog, WorkoutProgram } from '../types';

type SportSubTab = 'session' | 'history' | 'stats';

const GOAL_LABEL: Record<PrimaryGoal, string> = {
  muscle_gain: 'Prise de muscle',
  fat_loss: 'Perte de poids',
  strength: 'Force',
  endurance: 'Endurance',
  fitness: 'Remise en forme',
  maintenance: 'Maintien',
};

export const SportView: React.FC = () => {
  const {
    profile,
    programs,
    workouts,
    pendingProgramToStart,
    setPendingProgramToStart,
    setShowOnboardingOverride,
    optimizeProgramsWithGemini,
    addProgram,
    deleteProgram,
    saveWorkoutSession,
    deleteWorkoutSession,
  } = useLifeTrader();

  const [subTab, setSubTab] = useState<SportSubTab>('session');

  // Active workout state
  const [activeProgramId, setActiveProgramId] = useState<string | null>(null);
  const [activeProgramName, setActiveProgramName] = useState('');
  const [activeExercises, setActiveExercises] = useState<WorkoutExerciseLog[]>([]);
  const [activeExerciseMeta, setActiveExerciseMeta] = useState<
    Record<string, { restSeconds?: number; notes?: string }>
  >({});
  const [hiddenSchemas, setHiddenSchemas] = useState<Record<string, boolean>>({});
  const [elapsedSec, setElapsedSec] = useState(0);
  const [isSaving, setIsSaving] = useState(false);

  // Program preview schema selector
  const [previewExercise, setPreviewExercise] = useState<{
    programId: string;
    exercise: ProgramExercise;
  } | null>(null);

  // Gemini optimization state
  const [showOptimizeModal, setShowOptimizeModal] = useState(false);
  const [optimizeFocus, setOptimizeFocus] = useState('');
  const [optimizing, setOptimizing] = useState(false);
  const [optimizeBanner, setOptimizeBanner] = useState<string | null>(null);
  const [optimizeError, setOptimizeError] = useState<string | null>(null);

  // Rest timer state
  const [restRemaining, setRestRemaining] = useState<number>(0);

  // Add exercise inline during workout
  const [newExerciseName, setNewExerciseName] = useState('');

  // Program creation modal
  const [showProgramModal, setShowProgramModal] = useState(false);
  const [progName, setProgName] = useState('');
  const [progSubtitle, setProgSubtitle] = useState('');
  const [progDayLabel, setProgDayLabel] = useState('Lundi');
  const [progExercisesText, setProgExercisesText] = useState(
    'Développé couché barre\nRowing barre buste penché\nSquat barre arrière'
  );

  // History expand state
  const [expandedWorkoutId, setExpandedWorkoutId] = useState<string | null>(null);

  // Lookup previous performance for an exercise name
  const lastExerciseMap = useMemo(() => {
    const map: Record<string, { weightKg: number; reps: number }> = {};
    for (const w of workouts) {
      for (const ex of w.exercises) {
        if (!map[ex.name]) {
          const completedSets = ex.sets.filter((s) => s.completed);
          if (completedSets.length > 0) {
            const best = completedSets.reduce((a, b) =>
              b.weightKg * b.reps > a.weightKg * a.reps ? b : a
            );
            map[ex.name] = { weightKg: best.weightKg, reps: best.reps };
          }
        }
      }
    }
    return map;
  }, [workouts]);

  const startProgram = (program: WorkoutProgram) => {
    const meta: Record<string, { restSeconds?: number; notes?: string }> = {};
    const initialExercises: WorkoutExerciseLog[] = program.exercises.map((ex) => {
      const prev = lastExerciseMap[ex.name];
      const baseWeight = prev ? prev.weightKg : ex.defaultWeightKg;
      const baseReps = prev ? prev.reps : parseInt(ex.targetReps, 10) || 8;
      meta[ex.id] = { restSeconds: ex.restSeconds, notes: ex.notes };
      return {
        id: ex.id,
        name: ex.name,
        sets: Array.from({ length: Math.max(1, ex.targetSets) }, (_, idx) => ({
          id: `${ex.id}_s${idx + 1}`,
          weightKg: baseWeight,
          reps: baseReps,
          completed: false,
        })),
      };
    });
    setActiveProgramId(program.id);
    setActiveProgramName(program.name);
    setActiveExercises(initialExercises);
    setActiveExerciseMeta(meta);
    setHiddenSchemas({});
    setElapsedSec(0);
    setRestRemaining(0);
    setSubTab('session');
  };

  // Auto-start if launched from Dashboard
  useEffect(() => {
    if (pendingProgramToStart) {
      startProgram(pendingProgramToStart);
      setPendingProgramToStart(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingProgramToStart]);

  // Live workout elapsed timer
  useEffect(() => {
    if (!activeProgramId) return;
    const interval = setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [activeProgramId]);

  // Rest countdown timer
  useEffect(() => {
    if (restRemaining <= 0) return;
    const interval = setInterval(() => {
      setRestRemaining((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(interval);
  }, [restRemaining]);

  const startFreeSession = () => {
    setActiveProgramId('free_session');
    setActiveProgramName('Séance libre');
    setActiveExercises([]);
    setActiveExerciseMeta({});
    setHiddenSchemas({});
    setElapsedSec(0);
    setRestRemaining(0);
  };

  const updateSetField = (
    exIdx: number,
    setIdx: number,
    field: 'weightKg' | 'reps',
    value: number
  ) => {
    setActiveExercises((prev) =>
      prev.map((ex, i) =>
        i !== exIdx
          ? ex
          : {
              ...ex,
              sets: ex.sets.map((s, j) =>
                j !== setIdx ? s : { ...s, [field]: Math.max(0, value) }
              ),
            }
      )
    );
  };

  const toggleSetCompleted = (exIdx: number, setIdx: number) => {
    const targetEx = activeExercises[exIdx];
    const targetSet = targetEx?.sets[setIdx];
    const willComplete = targetSet ? !targetSet.completed : false;
    if (willComplete) {
      const customRest = targetEx ? activeExerciseMeta[targetEx.id]?.restSeconds : undefined;
      setRestRemaining(customRest || 90);
    }
    setActiveExercises((prev) =>
      prev.map((ex, i) =>
        i !== exIdx
          ? ex
          : {
              ...ex,
              sets: ex.sets.map((s, j) =>
                j !== setIdx ? s : { ...s, completed: !s.completed }
              ),
            }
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
            {
              id: createId('set'),
              weightKg: last ? last.weightKg : 20,
              reps: last ? last.reps : 10,
              completed: false,
            },
          ],
        };
      })
    );
  };

  const removeSetFromExercise = (exIdx: number, setIdx: number) => {
    setActiveExercises((prev) =>
      prev.map((ex, i) =>
        i !== exIdx ? ex : { ...ex, sets: ex.sets.filter((_, j) => j !== setIdx) }
      )
    );
  };

  const addExerciseToSession = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newExerciseName.trim()) return;
    const cleanName = newExerciseName.trim().slice(0, 80);
    const prev = lastExerciseMap[cleanName];
    setActiveExercises((list) => [
      ...list,
      {
        id: createId('ex'),
        name: cleanName,
        sets: [
          {
            id: createId('set'),
            weightKg: prev ? prev.weightKg : 20,
            reps: prev ? prev.reps : 10,
            completed: false,
          },
          {
            id: createId('set'),
            weightKg: prev ? prev.weightKg : 20,
            reps: prev ? prev.reps : 10,
            completed: false,
          },
          {
            id: createId('set'),
            weightKg: prev ? prev.weightKg : 20,
            reps: prev ? prev.reps : 10,
            completed: false,
          },
        ],
      },
    ]);
    setNewExerciseName('');
  };

  const activeSummary = useMemo(() => {
    let totalVolumeKg = 0;
    let totalSets = 0;
    let plannedSets = 0;
    for (const ex of activeExercises) {
      for (const s of ex.sets) {
        plannedSets += 1;
        if (s.completed) {
          totalSets += 1;
          totalVolumeKg += s.weightKg * s.reps;
        }
      }
    }
    return {
      totalVolumeKg: Math.round(totalVolumeKg),
      totalSets,
      plannedSets,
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

  const handleCreateProgram = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!progName.trim()) return;
    const lines = progExercisesText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(0, 20);
    const exercises: ProgramExercise[] = lines.map((line, idx) => ({
      id: createId(`ex_${idx}`),
      name: line.slice(0, 80),
      targetSets: 3,
      targetReps: '8-12',
      defaultWeightKg: 20,
      restSeconds: 90,
      muscleGroups: getExerciseMuscleInfo(line).primaryLabels,
    }));
    await addProgram(progName, progSubtitle || 'Programme personnalisé', progDayLabel, exercises);
    setProgName('');
    setProgSubtitle('');
    setShowProgramModal(false);
  };

  const handleOptimizeWithGemini = async (e: React.FormEvent) => {
    e.preventDefault();
    if (optimizing) return;
    setOptimizing(true);
    setOptimizeError(null);
    try {
      const res = await optimizeProgramsWithGemini(optimizeFocus);
      setOptimizeBanner(res.rationale);
      setOptimizeFocus('');
      setShowOptimizeModal(false);
    } catch (err) {
      setOptimizeError(
        err instanceof Error ? err.message : 'Erreur lors de l’optimisation Gemini.'
      );
    } finally {
      setOptimizing(false);
    }
  };

  const stats = useMemo(() => {
    const totalSessions = workouts.length;
    const totalVolume = workouts.reduce((acc, w) => acc + w.totalVolumeKg, 0);
    const avgVolume = totalSessions > 0 ? Math.round(totalVolume / totalSessions) : 0;

    const exercisePrs: Record<string, { maxWeight: number; est1RM: number; sessions: number }> = {};
    for (const w of workouts) {
      for (const ex of w.exercises) {
        const doneSets = ex.sets.filter((s) => s.completed && s.reps > 0);
        if (doneSets.length === 0) continue;
        if (!exercisePrs[ex.name]) {
          exercisePrs[ex.name] = { maxWeight: 0, est1RM: 0, sessions: 0 };
        }
        exercisePrs[ex.name].sessions += 1;
        for (const s of doneSets) {
          if (s.weightKg > exercisePrs[ex.name].maxWeight) {
            exercisePrs[ex.name].maxWeight = s.weightKg;
          }
          const epley = Math.round(s.weightKg * (1 + s.reps / 30));
          if (epley > exercisePrs[ex.name].est1RM) {
            exercisePrs[ex.name].est1RM = epley;
          }
        }
      }
    }

    const recentChart = workouts.slice(0, 8).reverse();
    const maxChartVol = Math.max(1, ...recentChart.map((w) => w.totalVolumeKg));

    return {
      totalSessions,
      totalVolume,
      avgVolume,
      prList: Object.entries(exercisePrs).sort((a, b) => b[1].maxWeight - a[1].maxWeight),
      recentChart,
      maxChartVol,
    };
  }, [workouts]);

  return (
    <div className="space-y-6">
      {/* Header & Sub-Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
            Programme &amp; Sport
          </h1>
          <p className="text-xs text-[#71717A]">
            Carnet de musculation · Schémas musculaires &amp; tonnage
          </p>
        </div>

        <div className="grid grid-cols-3 p-1 rounded-xl bg-[#0A0A0A] border border-[#1F1F1F] sm:w-auto">
          {(
            [
              { id: 'session', label: 'Programme' },
              { id: 'history', label: 'Historique' },
              { id: 'stats', label: 'Stats' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`min-h-[38px] px-4 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                subTab === t.id ? 'bg-white text-black' : 'text-[#71717A] hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* SUBTAB: SESSION / WEEKLY PROGRAM */}
      {subTab === 'session' && (
        <>
          {!activeProgramId ? (
            <div className="space-y-4">
              {/* Active Profile Adaptation Summary */}
              {profile && (
                <div className="rounded-2xl bg-[#0A0A0A] border border-[#1F1F1F] p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                  <div className="space-y-0.5 min-w-0">
                    <span className="text-[11px] font-mono-num text-[#71717A] block">
                      Programme adapté · {GOAL_LABEL[profile.primaryGoal]} · {profile.sessionsPerWeek} séances/sem · {profile.sessionDurationMin} min
                    </span>
                    <p className="text-xs text-white font-medium break-words">
                      Matériel : {profile.equipment}
                      {profile.limitations ? ` · Limites : ${profile.limitations}` : ''}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setOptimizeError(null);
                        setShowOptimizeModal(true);
                      }}
                      className="min-h-[36px] px-3 rounded-xl bg-white text-black text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap active:scale-[0.98] transition-transform"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Optimiser avec Gemini</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowOnboardingOverride(true)}
                      className="min-h-[36px] px-3 rounded-xl border border-[#27272A] bg-[#111111] text-xs font-medium text-[#A1A1AA] hover:text-white hover:border-white flex items-center gap-1.5 whitespace-nowrap transition-colors"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      <span>Profil &amp; matériel</span>
                    </button>
                  </div>
                </div>
              )}

              {optimizeBanner && (
                <div className="rounded-2xl bg-[#0A0A0A] border border-[#27272A] p-4 flex items-start justify-between gap-3">
                  <div className="space-y-0.5">
                    <span className="text-[11px] font-mono-num text-[#71717A] block">
                      Synthèse d’optimisation Gemini
                    </span>
                    <p className="text-xs text-white leading-relaxed">{optimizeBanner}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setOptimizeBanner(null)}
                    aria-label="Fermer"
                    className="text-[#71717A] hover:text-white shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              <div className="flex items-center justify-between gap-3">
                <h2 className="font-display text-base font-semibold text-white">
                  Séances de la semaine ({programs.length})
                </h2>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={startFreeSession}
                    className="min-h-[40px] px-3 rounded-xl border border-[#27272A] bg-[#0A0A0A] text-xs font-medium text-white hover:border-[#3F3F46] whitespace-nowrap"
                  >
                    Séance libre
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowProgramModal(true)}
                    className="min-h-[40px] px-3 rounded-xl bg-white text-black text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Nouveau</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {programs.map((program) => (
                  <div
                    key={program.id}
                    className="rounded-2xl bg-[#0A0A0A] border border-[#1F1F1F] p-5 flex flex-col justify-between gap-5"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          {program.dayLabel && (
                            <span className="text-[11px] font-mono-num text-[#71717A] block mb-0.5">
                              {program.dayLabel}
                            </span>
                          )}
                          <h3 className="font-display text-xl font-bold text-white truncate">
                            {program.name}
                          </h3>
                          <p className="text-xs text-[#71717A] mt-0.5 truncate">{program.subtitle}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => deleteProgram(program.id)}
                          aria-label={`Supprimer ${program.name}`}
                          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#52525B] hover:text-white transition-colors shrink-0"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="pt-2 border-t border-[#1F1F1F] divide-y divide-[#141414]">
                        {program.exercises.map((ex) => {
                          const isPreviewing =
                            previewExercise?.programId === program.id &&
                            previewExercise.exercise.id === ex.id;
                          return (
                            <div key={ex.id} className="py-1.5 first:pt-0 last:pb-0">
                              <button
                                type="button"
                                onClick={() =>
                                  setPreviewExercise(
                                    isPreviewing ? null : { programId: program.id, exercise: ex }
                                  )
                                }
                                className="w-full flex items-center justify-between text-xs text-[#A1A1AA] hover:text-white gap-2 text-left transition-colors"
                              >
                                <span className="truncate">{ex.name}</span>
                                <span className="font-mono-num text-[#71717A] shrink-0">
                                  {ex.targetSets}×{ex.targetReps}
                                  {ex.defaultWeightKg > 0 ? ` · ${ex.defaultWeightKg}kg` : ''}
                                </span>
                              </button>
                              {isPreviewing && (
                                <div className="mt-2 space-y-1.5">
                                  <MuscleDiagram exerciseName={ex.name} compact />
                                  {ex.notes && (
                                    <p className="text-[11px] text-[#A1A1AA] px-1">{ex.notes}</p>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => startProgram(program)}
                      className="w-full min-h-[44px] rounded-xl bg-white text-black text-sm font-semibold active:scale-[0.98] transition-transform"
                    >
                      Démarrer la séance
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="rounded-2xl bg-[#0A0A0A] border border-[#1F1F1F] p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="text-xs text-[#71717A]">Séance en cours</span>
                    <h2 className="font-display text-2xl font-bold text-white">
                      {activeProgramName}
                    </h2>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveProgramId(null);
                        setActiveExercises([]);
                      }}
                      className="min-h-[42px] px-3.5 rounded-xl border border-[#27272A] text-xs font-medium text-[#A1A1AA] hover:text-white"
                    >
                      Annuler
                    </button>
                    <button
                      type="button"
                      onClick={finishWorkout}
                      disabled={isSaving}
                      className="min-h-[42px] px-4 rounded-xl bg-white text-black text-xs font-semibold active:scale-[0.98] transition-transform disabled:opacity-50"
                    >
                      {isSaving ? 'Enregistrement...' : 'Terminer'}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3 pt-3 border-t border-[#1F1F1F]">
                  <div>
                    <span className="text-[11px] text-[#71717A] block">Durée</span>
                    <span className="font-mono-num text-xl sm:text-2xl font-bold text-white">
                      {formatSecondsClock(elapsedSec)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] text-[#71717A] block">Volume</span>
                    <span className="font-mono-num text-xl sm:text-2xl font-bold text-white">
                      {activeSummary.totalVolumeKg.toLocaleString('fr-FR')}
                      <span className="text-xs text-[#71717A] ml-1">kg</span>
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] text-[#71717A] block">Séries</span>
                    <span className="font-mono-num text-xl sm:text-2xl font-bold text-white">
                      {activeSummary.totalSets}
                      <span className="text-sm text-[#71717A]">/{activeSummary.plannedSets}</span>
                    </span>
                  </div>
                </div>

                <div className="pt-3 border-t border-[#1F1F1F] flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs text-[#A1A1AA]">
                    <Clock className="w-3.5 h-3.5" />
                    <span>Repos</span>
                    <span className="font-mono-num text-sm font-bold text-white">
                      {restRemaining > 0 ? formatSecondsClock(restRemaining) : 'Prêt'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {[60, 90, 120].map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => setRestRemaining(sec)}
                        className="min-h-[34px] px-2.5 rounded-lg bg-[#111111] border border-[#27272A] text-xs font-mono-num text-[#A1A1AA] hover:text-white hover:border-white transition-colors"
                      >
                        {sec}s
                      </button>
                    ))}
                    {restRemaining > 0 && (
                      <button
                        type="button"
                        onClick={() => setRestRemaining(0)}
                        aria-label="Réinitialiser le repos"
                        className="min-h-[34px] px-2 rounded-lg border border-[#27272A] text-[#71717A] hover:text-white"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                {activeExercises.map((exercise, exIdx) => {
                  const prevBest = lastExerciseMap[exercise.name];
                  const exMeta = activeExerciseMeta[exercise.id];
                  const schemaHidden = Boolean(hiddenSchemas[exercise.id]);

                  return (
                    <div
                      key={exercise.id}
                      className="rounded-2xl bg-[#0A0A0A] border border-[#1F1F1F] p-4 sm:p-5 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="font-display text-lg font-semibold text-white truncate">
                            {exercise.name}
                          </h3>
                          <p className="text-xs text-[#71717A] font-mono-num mt-0.5">
                            {prevBest
                              ? `Dernière : ${prevBest.weightKg} kg × ${prevBest.reps}`
                              : 'Première référence'}
                            {exMeta?.restSeconds ? ` · Repos ${exMeta.restSeconds}s` : ''}
                          </p>
                          {exMeta?.notes && (
                            <p className="text-[11px] text-[#A1A1AA] mt-0.5">{exMeta.notes}</p>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setHiddenSchemas((prev) => ({
                                ...prev,
                                [exercise.id]: !prev[exercise.id],
                              }))
                            }
                            aria-label={
                              schemaHidden
                                ? 'Afficher le schéma musculaire'
                                : 'Masquer le schéma musculaire'
                            }
                            className="min-h-[36px] px-2.5 rounded-lg border border-[#27272A] bg-[#111111] text-[11px] font-medium text-[#A1A1AA] hover:text-white flex items-center gap-1 transition-colors"
                          >
                            {schemaHidden ? (
                              <Eye className="w-3.5 h-3.5" />
                            ) : (
                              <EyeOff className="w-3.5 h-3.5" />
                            )}
                            <span className="hidden sm:inline">Schéma</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => addSetToExercise(exIdx)}
                            className="min-h-[36px] px-3 rounded-lg border border-[#27272A] bg-[#111111] text-xs font-medium text-white hover:border-white transition-colors whitespace-nowrap"
                          >
                            + Série
                          </button>
                        </div>
                      </div>

                      {/* Anatomical Muscle Schema per Exercise */}
                      {!schemaHidden && <MuscleDiagram exerciseName={exercise.name} />}

                      <div className="grid grid-cols-12 gap-2 text-[11px] text-[#71717A] px-1 pt-1">
                        <span className="col-span-2">Série</span>
                        <span className="col-span-4 text-center">Charge (kg)</span>
                        <span className="col-span-3 text-center">Reps</span>
                        <span className="col-span-3 text-right">Fait</span>
                      </div>

                      <div className="space-y-2">
                        {exercise.sets.map((set, setIdx) => (
                          <div
                            key={set.id}
                            className={`grid grid-cols-12 gap-2 items-center rounded-xl px-2 py-1.5 border transition-colors ${
                              set.completed
                                ? 'bg-[#111111] border-[#3F3F46]'
                                : 'bg-black border-[#1F1F1F]'
                            }`}
                          >
                            <div className="col-span-2 flex items-center gap-1">
                              <span className="font-mono-num text-sm font-semibold text-white">
                                {setIdx + 1}
                              </span>
                              {exercise.sets.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => removeSetFromExercise(exIdx, setIdx)}
                                  aria-label="Retirer la série"
                                  className="text-[#52525B] hover:text-white p-1"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              )}
                            </div>

                            <div className="col-span-4">
                              <input
                                type="number"
                                step="0.5"
                                min="0"
                                value={set.weightKg}
                                onChange={(e) =>
                                  updateSetField(exIdx, setIdx, 'weightKg', Number(e.target.value))
                                }
                                className="w-full h-10 rounded-lg bg-[#0A0A0A] border border-[#27272A] text-center font-mono-num text-base font-bold text-white focus:outline-none focus:border-white"
                              />
                            </div>

                            <div className="col-span-3">
                              <input
                                type="number"
                                min="0"
                                value={set.reps}
                                onChange={(e) =>
                                  updateSetField(exIdx, setIdx, 'reps', Number(e.target.value))
                                }
                                className="w-full h-10 rounded-lg bg-[#0A0A0A] border border-[#27272A] text-center font-mono-num text-base font-bold text-white focus:outline-none focus:border-white"
                              />
                            </div>

                            <div className="col-span-3 flex justify-end">
                              <button
                                type="button"
                                onClick={() => toggleSetCompleted(exIdx, setIdx)}
                                aria-label={`Valider série ${setIdx + 1}`}
                                className={`min-h-[40px] w-full max-w-[64px] rounded-lg border flex items-center justify-center transition-colors ${
                                  set.completed
                                    ? 'bg-white border-white text-black'
                                    : 'bg-[#111111] border-[#27272A] text-[#71717A] hover:text-white hover:border-white'
                                }`}
                              >
                                <Check className="w-4 h-4 stroke-[2.5]" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>

              <form
                onSubmit={addExerciseToSession}
                className="rounded-2xl bg-[#0A0A0A] border border-[#1F1F1F] p-4 flex items-center gap-2.5"
              >
                <input
                  type="text"
                  value={newExerciseName}
                  onChange={(e) => setNewExerciseName(e.target.value)}
                  placeholder="Ajouter un exercice à la séance..."
                  maxLength={80}
                  className="flex-1 min-w-0 h-11 px-3 rounded-xl bg-black border border-[#27272A] text-sm text-white placeholder-[#71717A] focus:outline-none focus:border-white"
                />
                <button
                  type="submit"
                  className="min-h-[44px] px-4 rounded-xl bg-white text-black text-xs font-semibold whitespace-nowrap shrink-0"
                >
                  Ajouter
                </button>
              </form>
            </div>
          )}
        </>
      )}

      {/* SUBTAB: HISTORY */}
      {subTab === 'history' && (
        <section className="space-y-3">
          {workouts.length === 0 ? (
            <div className="rounded-2xl bg-[#0A0A0A] border border-[#1F1F1F] p-10 text-center space-y-2">
              <Dumbbell className="w-6 h-6 text-[#52525B] mx-auto" />
              <p className="text-sm text-white font-medium">Aucune séance enregistrée</p>
              <p className="text-xs text-[#71717A]">
                Lancez un programme dans l’onglet Programme pour suivre votre tonnage.
              </p>
            </div>
          ) : (
            workouts.map((w) => {
              const isOpen = expandedWorkoutId === w.id;
              return (
                <div
                  key={w.id}
                  className="rounded-2xl bg-[#0A0A0A] border border-[#1F1F1F] p-4 sm:p-5 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => setExpandedWorkoutId(isOpen ? null : w.id)}
                      className="flex-1 min-w-0 text-left space-y-1"
                    >
                      <div className="flex items-center gap-2 text-xs text-[#71717A]">
                        <span>{formatFrenchDate(w.dateKey)}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-num">{formatSecondsClock(w.durationSeconds)}</span>
                      </div>
                      <h3 className="font-display text-lg font-bold text-white truncate">
                        {w.programName}
                      </h3>
                    </button>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="text-right">
                        <span className="font-mono-num text-lg font-bold text-white block">
                          {w.totalVolumeKg.toLocaleString('fr-FR')} kg
                        </span>
                        <span className="text-[11px] text-[#71717A] font-mono-num">
                          {w.totalSets} séries
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setExpandedWorkoutId(isOpen ? null : w.id)}
                        aria-label="Détails de la séance"
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center text-[#71717A] hover:text-white"
                      >
                        {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteWorkoutSession(w.id)}
                        aria-label="Supprimer la séance"
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center text-[#52525B] hover:text-white"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {isOpen && (
                    <div className="pt-3 border-t border-[#1F1F1F] space-y-3">
                      {w.exercises.map((ex) => {
                        const completed = ex.sets.filter((s) => s.completed);
                        return (
                          <div key={ex.id} className="space-y-1">
                            <p className="text-xs font-semibold text-white">{ex.name}</p>
                            <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs font-mono-num text-[#A1A1AA]">
                              {completed.length === 0 ? (
                                <span className="text-[#52525B]">Aucune série validée</span>
                              ) : (
                                completed.map((s, idx) => (
                                  <span key={s.id}>
                                    S{idx + 1}: {s.weightKg}kg×{s.reps}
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

      {/* SUBTAB: STATS */}
      {subTab === 'stats' && (
        <div className="space-y-5">
          <section className="grid grid-cols-3 gap-3">
            <div className="rounded-2xl bg-[#0A0A0A] border border-[#1F1F1F] p-4 space-y-1 min-w-0">
              <span className="text-xs text-[#71717A] block truncate">Séances</span>
              <span className="font-display text-2xl sm:text-3xl font-bold text-white tabular-nums">
                {stats.totalSessions}
              </span>
            </div>
            <div className="rounded-2xl bg-[#0A0A0A] border border-[#1F1F1F] p-4 space-y-1 min-w-0">
              <span className="text-xs text-[#71717A] block truncate">Tonnage total</span>
              <span className="font-display text-2xl sm:text-3xl font-bold text-white tabular-nums">
                {(stats.totalVolume / 1000).toFixed(1)}
                <span className="text-sm text-[#71717A] ml-1">t</span>
              </span>
            </div>
            <div className="rounded-2xl bg-[#0A0A0A] border border-[#1F1F1F] p-4 space-y-1 min-w-0">
              <span className="text-xs text-[#71717A] block truncate">Moy. / séance</span>
              <span className="font-display text-2xl sm:text-3xl font-bold text-white tabular-nums">
                {stats.avgVolume.toLocaleString('fr-FR')}
                <span className="text-xs text-[#71717A] ml-1">kg</span>
              </span>
            </div>
          </section>

          <section className="rounded-2xl bg-[#0A0A0A] border border-[#1F1F1F] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-white">
                Volume récent (kg)
              </h2>
              <span className="text-xs text-[#71717A]">8 dernières séances</span>
            </div>

            {stats.recentChart.length === 0 ? (
              <p className="py-8 text-center text-xs text-[#71717A]">
                Complétez des séances pour afficher la courbe de volume.
              </p>
            ) : (
              <div className="h-44 flex items-end gap-2 pt-4">
                {stats.recentChart.map((session) => {
                  const pct = Math.max(8, Math.round((session.totalVolumeKg / stats.maxChartVol) * 100));
                  return (
                    <div
                      key={session.id}
                      className="flex-1 min-w-0 flex flex-col items-center gap-2 h-full justify-end"
                    >
                      <span className="text-[10px] font-mono-num text-[#A1A1AA] truncate max-w-full">
                        {session.totalVolumeKg > 0 ? session.totalVolumeKg : 0}
                      </span>
                      <div className="w-full flex-1 flex items-end">
                        <div
                          className="w-full rounded-t-md bg-white transition-all duration-200"
                          style={{ height: `${pct}%` }}
                        />
                      </div>
                      <span className="text-[10px] text-[#71717A] truncate max-w-full">
                        {session.dateKey.slice(5)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="rounded-2xl bg-[#0A0A0A] border border-[#1F1F1F] p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Trophy className="w-4 h-4 text-[#A1A1AA]" />
              <h2 className="font-display text-base font-semibold text-white">
                Records personnels
              </h2>
            </div>

            {stats.prList.length === 0 ? (
              <p className="py-4 text-xs text-[#71717A]">
                Aucun record enregistré pour le moment.
              </p>
            ) : (
              <div className="divide-y divide-[#1F1F1F]">
                {stats.prList.map(([name, data]) => (
                  <div key={name} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-white truncate">{name}</p>
                      <p className="text-xs text-[#71717A]">{data.sessions} séance(s)</p>
                    </div>
                    <div className="text-right font-mono-num shrink-0">
                      <span className="text-sm font-bold text-white block">{data.maxWeight} kg</span>
                      <span className="text-[11px] text-[#71717A]">1RM est. {data.est1RM} kg</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Program Creation Modal */}
      {showProgramModal && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-4"
          onClick={() => setShowProgramModal(false)}
        >
          <form
            onSubmit={handleCreateProgram}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-[#0A0A0A] border border-[#1F1F1F] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-white">Nouveau programme</h3>
              <button
                type="button"
                onClick={() => setShowProgramModal(false)}
                aria-label="Fermer"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center text-[#71717A] hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <label className="col-span-2 space-y-1.5">
                <span className="text-xs text-[#71717A]">Nom</span>
                <input
                  type="text"
                  value={progName}
                  onChange={(e) => setProgName(e.target.value)}
                  placeholder="Ex: Upper Body"
                  maxLength={80}
                  required
                  className="w-full h-11 px-3 rounded-xl bg-[#111111] border border-[#27272A] text-sm text-white placeholder-[#71717A] focus:outline-none focus:border-white"
                />
              </label>
              <label className="space-y-1.5">
                <span className="text-xs text-[#71717A]">Jour</span>
                <input
                  type="text"
                  value={progDayLabel}
                  onChange={(e) => setProgDayLabel(e.target.value)}
                  placeholder="Lundi"
                  maxLength={40}
                  className="w-full h-11 px-3 rounded-xl bg-[#111111] border border-[#27272A] text-sm text-white placeholder-[#71717A] focus:outline-none focus:border-white"
                />
              </label>
            </div>

            <label className="block space-y-1.5">
              <span className="text-xs text-[#71717A]">Description courte</span>
              <input
                type="text"
                value={progSubtitle}
                onChange={(e) => setProgSubtitle(e.target.value)}
                placeholder="Ex: Pectoraux · Dos · Épaules"
                maxLength={120}
                className="w-full h-11 px-3 rounded-xl bg-[#111111] border border-[#27272A] text-sm text-white placeholder-[#71717A] focus:outline-none focus:border-white"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs text-[#71717A]">Exercices (1 par ligne)</span>
              <textarea
                rows={4}
                value={progExercisesText}
                onChange={(e) => setProgExercisesText(e.target.value)}
                className="w-full p-3 rounded-xl bg-[#111111] border border-[#27272A] text-sm text-white placeholder-[#71717A] focus:outline-none focus:border-white"
              />
            </label>

            <button
              type="submit"
              className="w-full min-h-[46px] rounded-xl bg-white text-black text-sm font-semibold active:scale-[0.98] transition-transform"
            >
              Créer le programme
            </button>
          </form>
        </div>
      )}

      {/* Gemini Program Optimization Modal */}
      {showOptimizeModal && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/85 backdrop-blur-sm p-4"
          onClick={() => !optimizing && setShowOptimizeModal(false)}
        >
          <form
            onSubmit={handleOptimizeWithGemini}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-[#0A0A0A] border border-[#1F1F1F] p-6 space-y-4 pb-safe"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-white" />
                <h3 className="font-display text-lg font-semibold text-white">
                  Optimiser avec Gemini
                </h3>
              </div>
              <button
                type="button"
                disabled={optimizing}
                onClick={() => setShowOptimizeModal(false)}
                aria-label="Fermer"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center text-[#71717A] hover:text-white disabled:opacity-40"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="rounded-xl bg-[#111111] border border-[#1F1F1F] p-3.5 space-y-1 text-xs text-[#A1A1AA]">
              <p>
                Gemini analyse votre profil, vos <strong className="text-white">{workouts.length} séance(s)</strong> récentes et votre matériel (<strong className="text-white">{profile?.equipment || 'Salle complète'}</strong>) pour reconstruire un split optimisé.
              </p>
            </div>

            <label className="block space-y-1.5">
              <span className="text-xs text-[#71717A]">
                Priorité ou précision (optionnel)
              </span>
              <textarea
                rows={3}
                value={optimizeFocus}
                onChange={(e) => setOptimizeFocus(e.target.value)}
                maxLength={240}
                placeholder="Ex: Mettre plus d’accent sur le haut du dos et les épaules, ou intensifier la surcharge progressive..."
                className="w-full p-3 rounded-xl bg-black border border-[#27272A] text-sm text-white placeholder-[#71717A] focus:outline-none focus:border-white"
              />
            </label>

            {optimizeError && (
              <p className="text-xs text-white bg-[#111111] border border-[#3F3F46] rounded-xl px-3 py-2">
                {optimizeError}
              </p>
            )}

            <button
              type="submit"
              disabled={optimizing}
              className="w-full min-h-[46px] rounded-xl bg-white text-black text-sm font-semibold flex items-center justify-center gap-2 active:scale-[0.98] transition-transform disabled:opacity-50"
            >
              {optimizing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Optimisation en cours...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>Générer le programme optimisé</span>
                </>
              )}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
