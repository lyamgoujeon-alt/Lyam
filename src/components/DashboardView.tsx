import React, { useMemo } from 'react';
import {
  ArrowRight,
  Check,
  Droplets,
  Dumbbell,
  Moon,
  Plus,
  Utensils,
} from 'lucide-react';
import { useLifeTrader } from '../context/LifeTraderContext';
import { formatDurationMinutes, formatFrenchDate, toDateKey } from '../lib/date';

export const DashboardView: React.FC = () => {
  const {
    profile,
    programs,
    workouts,
    habits,
    dailyLogs,
    meals,
    tasks,
    setActiveTab,
    setDailySubTab,
    setPendingProgramToStart,
    toggleHabitForDate,
    addWater,
  } = useLifeTrader();

  const todayKey = useMemo(() => toDateKey(), []);
  const todayLog = dailyLogs[todayKey];

  const activeHabits = useMemo(() => habits.filter((h) => !h.archived), [habits]);
  const completedHabitIds = todayLog?.completedHabitIds || [];
  const habitsDone = activeHabits.filter((h) => completedHabitIds.includes(h.id)).length;

  const waterMl = todayLog?.waterMl || 0;
  const waterTargetMl = profile?.waterTargetMl || 2500;

  const sleepMin = todayLog?.sleepDurationMin || 0;
  const sleepQuality = todayLog?.sleepQuality || 0;

  const todayMeals = useMemo(() => meals.filter((m) => m.dateKey === todayKey), [meals, todayKey]);
  const calConsumed = todayMeals.reduce((acc, m) => acc + m.calories, 0);
  const protConsumed = todayMeals.reduce((acc, m) => acc + m.protein, 0);
  const calTarget = profile?.calorieTarget || 2400;

  const todayTasks = useMemo(() => tasks.filter((t) => t.dateKey === todayKey), [tasks, todayKey]);
  const tasksDone = todayTasks.filter((t) => t.completed).length;

  // Global daily completion percentage (monochrome synthesis)
  const globalScore = useMemo(() => {
    const habitRatio = activeHabits.length > 0 ? habitsDone / activeHabits.length : 1;
    const waterRatio = Math.min(1, waterMl / Math.max(1, waterTargetMl));
    const calRatio = Math.min(1, calConsumed / Math.max(1, calTarget));
    const sleepRatio = sleepMin > 0 ? Math.min(1, sleepMin / ((profile?.sleepTargetHours || 8) * 60)) : 0;
    const taskRatio = todayTasks.length > 0 ? tasksDone / todayTasks.length : 1;

    const avg = (habitRatio + waterRatio + calRatio + sleepRatio + taskRatio) / 5;
    return Math.round(avg * 100);
  }, [
    activeHabits.length,
    habitsDone,
    waterMl,
    waterTargetMl,
    calConsumed,
    calTarget,
    sleepMin,
    profile?.sleepTargetHours,
    todayTasks.length,
    tasksDone,
  ]);

  // Next scheduled workout from weekly split
  const nextProgram = useMemo(() => {
    if (programs.length === 0) return null;
    return programs[workouts.length % programs.length];
  }, [programs, workouts.length]);

  const handleLaunchNextWorkout = () => {
    if (!nextProgram) {
      setActiveTab('sport');
      return;
    }
    setPendingProgramToStart(nextProgram);
    setActiveTab('sport');
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="text-xs text-[#71717A]">{formatFrenchDate(todayKey)}</p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white mt-0.5">
            Bonjour, {profile?.firstName || 'Athlète'}
          </h1>
        </div>
        <button
          type="button"
          onClick={() => {
            setDailySubTab('habits_sleep');
            setActiveTab('daily');
          }}
          className="text-xs font-medium text-[#A1A1AA] hover:text-white underline underline-offset-4 whitespace-nowrap shrink-0"
        >
          Tracker complet
        </button>
      </div>

      {/* Global Daily Progress Hero */}
      <section className="rounded-2xl bg-[#0A0A0A] border border-[#1F1F1F] p-5 sm:p-6 space-y-4">
        <div className="flex items-baseline justify-between gap-4">
          <div>
            <span className="text-xs text-[#71717A] block">Progression globale du jour</span>
            <div className="font-display text-5xl sm:text-6xl font-bold text-white tabular-nums mt-1">
              {globalScore}%
            </div>
          </div>
          <div className="text-right font-mono-num text-xs text-[#71717A] space-y-0.5">
            <p>{workouts.length} séance(s) total</p>
          </div>
        </div>

        <div className="h-1.5 w-full rounded-full bg-[#1F1F1F] overflow-hidden">
          <div
            className="h-full bg-white transition-all duration-200"
            style={{ width: `${globalScore}%` }}
          />
        </div>
      </section>

      {/* Next Workout Card */}
      <section className="rounded-2xl bg-[#0A0A0A] border border-[#1F1F1F] p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          <div className="flex items-center gap-2 text-xs text-[#71717A]">
            <Dumbbell className="w-3.5 h-3.5" />
            <span>Prochaine séance</span>
            {nextProgram?.dayLabel && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-white">{nextProgram.dayLabel}</span>
              </>
            )}
          </div>
          <h2 className="font-display text-xl font-bold text-white truncate">
            {nextProgram ? nextProgram.name : 'Séance libre'}
          </h2>
          <p className="text-xs text-[#A1A1AA] truncate">
            {nextProgram
              ? `${nextProgram.subtitle} · ${nextProgram.exercises.length} exercices`
              : 'Configurez un programme dans Sport'}
          </p>
        </div>

        <button
          type="button"
          onClick={handleLaunchNextWorkout}
          className="min-h-[46px] px-5 rounded-xl bg-white text-black text-sm font-semibold flex items-center justify-center gap-2 whitespace-nowrap shrink-0 active:scale-[0.98] transition-transform"
        >
          <span>Démarrer la séance</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </section>

      {/* 4 Synthesis Modules Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Habitudes rapides */}
        <section className="rounded-2xl bg-[#0A0A0A] border border-[#1F1F1F] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-semibold text-white">Habitudes du jour</h3>
            <span className="font-mono-num text-sm font-bold text-white">
              {habitsDone}
              <span className="text-[#71717A] font-normal">/{activeHabits.length}</span>
            </span>
          </div>

          {activeHabits.length === 0 ? (
            <p className="text-xs text-[#71717A] py-2">Aucune habitude active.</p>
          ) : (
            <div className="divide-y divide-[#1F1F1F]">
              {activeHabits.slice(0, 4).map((habit) => {
                const done = completedHabitIds.includes(habit.id);
                return (
                  <button
                    key={habit.id}
                    type="button"
                    onClick={() => toggleHabitForDate(todayKey, habit.id)}
                    className="w-full py-2.5 first:pt-1 last:pb-1 flex items-center gap-3 text-left"
                  >
                    <span
                      className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                        done
                          ? 'bg-white border-white text-black'
                          : 'bg-black border-[#3F3F46] text-transparent'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                    </span>
                    <span
                      className={`text-sm truncate ${
                        done ? 'text-[#71717A] line-through' : 'text-white'
                      }`}
                    >
                      {habit.title}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Hydratation rapide */}
        <section className="rounded-2xl bg-[#0A0A0A] border border-[#1F1F1F] p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Droplets className="w-4 h-4 text-[#A1A1AA]" />
                <h3 className="font-display text-base font-semibold text-white">Hydratation</h3>
              </div>
              <span className="font-mono-num text-xs text-[#71717A]">
                Cible {(waterTargetMl / 1000).toFixed(2)} L
              </span>
            </div>

            <div className="font-display text-4xl font-bold text-white tabular-nums">
              {(waterMl / 1000).toFixed(2)}
              <span className="text-base text-[#71717A] font-medium ml-1.5">L</span>
            </div>

            <div className="h-1 w-full rounded-full bg-[#1F1F1F] overflow-hidden">
              <div
                className="h-full bg-white transition-all duration-200"
                style={{ width: `${Math.min(100, Math.round((waterMl / waterTargetMl) * 100))}%` }}
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => addWater(todayKey, 250)}
              className="flex-1 min-h-[42px] rounded-xl bg-white text-black text-xs font-mono-num font-semibold flex items-center justify-center gap-1 active:scale-[0.98] transition-transform"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>250 ml</span>
            </button>
            <button
              type="button"
              onClick={() => addWater(todayKey, 500)}
              className="flex-1 min-h-[42px] rounded-xl bg-[#111111] border border-[#27272A] text-white text-xs font-mono-num font-semibold flex items-center justify-center gap-1 hover:border-white transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>500 ml</span>
            </button>
          </div>
        </section>

        {/* Nutrition */}
        <button
          type="button"
          onClick={() => {
            setDailySubTab('nutrition');
            setActiveTab('daily');
          }}
          className="rounded-2xl bg-[#0A0A0A] border border-[#1F1F1F] hover:border-[#3F3F46] p-5 text-left space-y-3 transition-colors"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Utensils className="w-4 h-4 text-[#A1A1AA]" />
              <h3 className="font-display text-base font-semibold text-white">Nutrition</h3>
            </div>
            <span className="text-xs text-[#71717A]">Journal</span>
          </div>

          <div className="font-display text-3xl font-bold text-white tabular-nums">
            {calConsumed.toLocaleString('fr-FR')}
            <span className="text-sm text-[#71717A] font-medium ml-1.5">
              / {calTarget.toLocaleString('fr-FR')} kcal
            </span>
          </div>

          <p className="text-xs font-mono-num text-[#A1A1AA]">
            Protéines : {protConsumed} / {profile?.proteinTarget || 165} g
          </p>
        </button>

        {/* Sommeil */}
        <button
          type="button"
          onClick={() => {
            setDailySubTab('habits_sleep');
            setActiveTab('daily');
          }}
          className="rounded-2xl bg-[#0A0A0A] border border-[#1F1F1F] hover:border-[#3F3F46] p-5 text-left space-y-3 transition-colors"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Moon className="w-4 h-4 text-[#A1A1AA]" />
              <h3 className="font-display text-base font-semibold text-white">Sommeil</h3>
            </div>
            <span className="text-xs text-[#71717A]">
              {sleepQuality > 0 ? `Qualité ${sleepQuality}/5` : 'À renseigner'}
            </span>
          </div>

          <div className="font-display text-3xl font-bold text-white tabular-nums">
            {sleepMin > 0 ? formatDurationMinutes(sleepMin) : '—'}
          </div>

          <p className="text-xs font-mono-num text-[#A1A1AA]">
            {todayLog?.sleepBedtime && sleepMin > 0
              ? `${todayLog.sleepBedtime} → ${todayLog.sleepWakeTime}`
              : `Objectif : ${profile?.sleepTargetHours || 8}h`}
          </p>
        </button>
      </div>
    </div>
  );
};
