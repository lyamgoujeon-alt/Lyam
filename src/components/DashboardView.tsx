import { humanizeFocus } from '../lib/coach';
import React, { useMemo } from 'react';
import { ArrowRight, Ban, Dumbbell, Flame, Scale, Utensils } from 'lucide-react';
import { useLifeTrader } from '../context/LifeTraderContext';
import { formatFrenchDate, toDateKey } from '../lib/date';
import {
  BLOCK_WEEKS,
  currentBlockWeek,
  nextProgramForWeek,
  weekStartKey,
  workoutsThisWeek,
} from '../lib/coach';
import { HydrationCard, SleepCard } from './WellnessCards';

const WEEKDAYS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

function addDays(key: string, delta: number): string {
  const [y, m, d] = key.split('-').map(Number);
  const date = new Date(y, m - 1, d + delta);
  return toDateKey(date);
}

export const DashboardView: React.FC = () => {
  const {
    profile,
    programs,
    workouts,
    meals,
    bodyMetrics,
    setActiveTab,
    setPendingProgramToStart,
    setPendingAdaptProgram,
  } = useLifeTrader();

  const todayKey = useMemo(() => toDateKey(), []);
  const weekKeys = useMemo(() => {
    const start = weekStartKey();
    return Array.from({ length: 7 }, (_, i) => addDays(start, i));
  }, []);

  const weekWorkouts = useMemo(() => workoutsThisWeek(workouts), [workouts]);
  const trainedDays = useMemo(() => new Set(weekWorkouts.map((w) => w.dateKey)), [weekWorkouts]);
  const weeklyTarget = profile?.sessionsPerWeek || programs.length || 3;

  // Série de semaines consécutives où l'objectif de séances a été atteint
  const weekStreak = useMemo(() => {
    let streak = 0;
    let cursor = weekStartKey();
    const countIn = (start: string) => {
      const end = addDays(start, 7);
      return workouts.filter((w) => w.dateKey >= start && w.dateKey < end).length;
    };
    // la semaine en cours compte seulement si l'objectif est déjà atteint
    if (countIn(cursor) >= weeklyTarget) streak += 1;
    for (let i = 0; i < 52; i++) {
      cursor = addDays(cursor, -7);
      if (countIn(cursor) >= weeklyTarget) streak += 1;
      else break;
    }
    return streak;
  }, [workouts, weeklyTarget]);

  const nextProgram = useMemo(() => nextProgramForWeek(programs, workouts), [programs, workouts]);
  const blockWeek = useMemo(() => currentBlockWeek(programs), [programs]);
  const isDeload = blockWeek === BLOCK_WEEKS;

  const todayMeals = useMemo(() => meals.filter((m) => m.dateKey === todayKey), [meals, todayKey]);
  const kcal = todayMeals.reduce((a, m) => a + m.calories, 0);
  const protein = todayMeals.reduce((a, m) => a + m.protein, 0);
  const kcalTarget = profile?.calorieTarget || 2400;
  const proteinTarget = profile?.proteinTarget || 150;

  const latestWeight = bodyMetrics[0]?.weightKg ?? profile?.weightKg;
  const previousWeight = bodyMetrics[1]?.weightKg;
  const weightDelta =
    latestWeight && previousWeight ? Number((latestWeight - previousWeight).toFixed(1)) : null;

  const startNext = () => {
    if (nextProgram) setPendingProgramToStart(nextProgram);
    setActiveTab('sport');
  };
  const cannotDoNext = () => {
    if (!nextProgram) return;
    setPendingAdaptProgram(nextProgram);
    setActiveTab('sport');
  };

  return (
    <div className="space-y-5">
      <header className="space-y-0.5">
        <p className="text-xs text-[#878787] capitalize">{formatFrenchDate(todayKey)}</p>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
          Bonjour, {profile?.firstName || 'Athlète'}
        </h1>
      </header>

      {/* Semaine */}
      <section className="glass rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs text-[#878787]">Cette semaine</p>
            <p className="font-display text-2xl font-bold text-white tabular-nums">
              {weekWorkouts.length}
              <span className="text-sm text-[#878787] font-medium"> / {weeklyTarget} séances</span>
            </p>
          </div>
          <div
            className={`flex items-center gap-1 text-xs font-semibold ${
              weekStreak >= 4 ? 'text-amber-400' : weekStreak > 0 ? 'text-orange-500' : 'text-[#878787]/70'
            }`}
            title="Semaines consécutives avec l'objectif atteint"
          >
            <Flame className="w-4 h-4" />
            <span className="tabular-nums">{weekStreak}</span>
            <span className="font-medium">sem.</span>
          </div>
        </div>
        <div className="grid grid-cols-7 gap-1.5">
          {weekKeys.map((key, i) => {
            const done = trainedDays.has(key);
            const isToday = key === todayKey;
            return (
              <div key={key} className="flex flex-col items-center gap-1.5">
                <span className={`text-[11px] ${isToday ? 'text-white font-semibold' : 'text-[#878787]'}`}>
                  {WEEKDAYS[i]}
                </span>
                <span
                  className={`w-full aspect-square max-w-[40px] rounded-xl flex items-center justify-center border transition-colors ${
                    done
                      ? 'bg-white border-white text-black'
                      : isToday
                        ? 'border-white/40 bg-white/[0.04] text-white'
                        : 'border-white/[0.07] bg-white/[0.02] text-[#555]'
                  }`}
                >
                  {done ? <Dumbbell className="w-3.5 h-3.5" /> : <span className="text-[11px] tabular-nums">{key.slice(8)}</span>}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Prochaine séance */}
      <section className="glass rounded-2xl p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#878787]">
              <span>Prochaine séance</span>
              {programs.length > 0 && (
                <span className={`px-2 py-0.5 rounded-full border ${isDeload ? 'border-amber-400/40 text-amber-300' : 'border-white/10 text-[#a1a1a1]'}`}>
                  {blockWeek > BLOCK_WEEKS
                    ? 'Bloc terminé'
                    : isDeload
                      ? `Semaine ${blockWeek}/${BLOCK_WEEKS} · Deload`
                      : `Semaine ${blockWeek}/${BLOCK_WEEKS}`}
                </span>
              )}
            </div>
            <h2 className="font-display text-xl font-bold text-white truncate">
              {nextProgram ? nextProgram.name : 'Aucun programme'}
            </h2>
            <p className="text-xs text-[#a1a1a1] truncate">
              {nextProgram
                ? `${humanizeFocus(nextProgram.subtitle)} · ${nextProgram.exercises.length} exercices`
                : 'Génère ton programme avec le coach IA dans Sport.'}
            </p>
          </div>
        </div>

        {blockWeek > BLOCK_WEEKS && (
          <p className="text-xs text-amber-200/90 bg-amber-400/10 border border-amber-400/20 rounded-xl px-3 py-2">
            Ton bloc de {BLOCK_WEEKS} semaines est terminé : régénère ton programme dans Sport pour repartir sur un nouveau cycle.
          </p>
        )}

        <div className="grid grid-cols-[1fr_auto] gap-2">
          <button
            type="button"
            onClick={startNext}
            className="min-h-[46px] px-4 rounded-xl bg-white text-black text-sm font-semibold flex items-center justify-center gap-2 active:scale-[0.98] transition-transform"
          >
            {nextProgram ? 'Démarrer' : 'Ouvrir Sport'}
            <ArrowRight className="w-4 h-4" />
          </button>
          {nextProgram && (
            <button
              type="button"
              onClick={cannotDoNext}
              className="min-h-[46px] px-4 rounded-xl bg-white/[0.06] border border-white/10 text-sm font-semibold text-white hover:border-white/30 flex items-center gap-2 transition-colors"
            >
              <Ban className="w-4 h-4" />
              <span>Je ne peux pas</span>
            </button>
          )}
        </div>
      </section>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Nutrition */}
        <button
          type="button"
          onClick={() => setActiveTab('nutrition')}
          className="glass rounded-2xl p-5 text-left space-y-3"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Utensils className="w-4 h-4 text-[#878787]" />
              <h3 className="font-display text-base font-semibold text-white">Nutrition</h3>
            </div>
            <ArrowRight className="w-4 h-4 text-[#878787]" />
          </div>
          <div className="font-display text-3xl font-bold text-white tabular-nums">
            {kcal.toLocaleString('fr-FR')}
            <span className="text-sm text-[#878787] font-medium ml-1.5">/ {kcalTarget.toLocaleString('fr-FR')} kcal</span>
          </div>
          <div className="space-y-1.5">
            <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
              <div className="h-full bg-white" style={{ width: `${Math.min(100, (kcal / kcalTarget) * 100)}%` }} />
            </div>
            <p className="text-xs text-[#a1a1a1] tabular-nums">
              Protéines {protein} / {proteinTarget} g
            </p>
          </div>
        </button>

        {/* Poids */}
        <button
          type="button"
          onClick={() => setActiveTab('progress')}
          className="glass rounded-2xl p-5 text-left space-y-3"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Scale className="w-4 h-4 text-[#878787]" />
              <h3 className="font-display text-base font-semibold text-white">Poids</h3>
            </div>
            <ArrowRight className="w-4 h-4 text-[#878787]" />
          </div>
          <div className="font-display text-3xl font-bold text-white tabular-nums">
            {latestWeight ? latestWeight.toLocaleString('fr-FR') : '—'}
            <span className="text-sm text-[#878787] font-medium ml-1.5">kg</span>
          </div>
          <p className="text-xs text-[#a1a1a1] tabular-nums">
            {weightDelta === null
              ? 'Ajoute une pesée dans Progrès'
              : `${weightDelta > 0 ? '+' : ''}${weightDelta.toLocaleString('fr-FR')} kg depuis la dernière pesée`}
          </p>
        </button>

        <HydrationCard dateKey={todayKey} />
        <SleepCard dateKey={todayKey} />
      </div>
    </div>
  );
};
