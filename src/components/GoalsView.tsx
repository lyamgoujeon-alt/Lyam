import React, { useMemo, useState } from 'react';
import { Check, Plus, Target, Trash2 } from 'lucide-react';
import { useLifeTrader } from '../context/LifeTraderContext';
import { calculateHabitStreak, toDateKey } from '../lib/date';
import type { GoalAutoMetric, TaskPriority } from '../types';

export const GoalsView: React.FC = () => {
  const {
    selectedDate,
    profile,
    workouts,
    habits,
    bodyMetrics,
    dailyLogs,
    goals,
    tasks,
    addGoal,
    updateGoalProgress,
    deleteGoal,
    addTask,
    toggleTask,
    deleteTask,
  } = useLifeTrader();

  const todayKey = useMemo(() => toDateKey(), []);

  // Goal creation
  const [showGoalForm, setShowGoalForm] = useState(false);
  const [goalTitle, setGoalTitle] = useState('');
  const [goalCurrent, setGoalCurrent] = useState('0');
  const [goalTarget, setGoalTarget] = useState('100');
  const [goalUnit, setGoalUnit] = useState('kg');
  const [goalAutoMetric, setGoalAutoMetric] = useState<GoalAutoMetric>('manual');

  // Task creation & filter
  const [taskTitle, setTaskTitle] = useState('');
  const [taskPriority, setTaskPriority] = useState<TaskPriority>('high');
  const [taskFilter, setTaskFilter] = useState<'all' | 'active' | 'done'>('all');

  const latestWeight = bodyMetrics[0]?.weightKg ?? profile?.weightKg ?? 75;
  const maxHabitStreak = useMemo(() => {
    if (habits.length === 0) return 0;
    return Math.max(...habits.map((h) => calculateHabitStreak(h.id, dailyLogs, todayKey)));
  }, [habits, dailyLogs, todayKey]);

  const resolveGoalValue = (autoMetric: GoalAutoMetric, manualValue: number) => {
    if (autoMetric === 'workouts_count') return workouts.length;
    if (autoMetric === 'weight_kg') return latestWeight;
    if (autoMetric === 'habits_streak') return maxHabitStreak;
    return manualValue;
  };

  const handleAddGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!goalTitle.trim()) return;
    const initialVal = resolveGoalValue(goalAutoMetric, Number(goalCurrent) || 0);
    await addGoal(goalTitle, initialVal, Number(goalTarget) || 100, goalUnit, goalAutoMetric);
    setGoalTitle('');
    setGoalCurrent('0');
    setGoalTarget('100');
    setGoalAutoMetric('manual');
    setShowGoalForm(false);
  };

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) return;
    await addTask(taskTitle, taskPriority, selectedDate);
    setTaskTitle('');
  };

  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (taskFilter === 'active') return !t.completed;
      if (taskFilter === 'done') return t.completed;
      return true;
    });
  }, [tasks, taskFilter]);

  const completedGoalsCount = useMemo(
    () =>
      goals.filter((g) => resolveGoalValue(g.autoMetric, g.currentValue) >= g.targetValue).length,
    [goals, workouts.length, latestWeight, maxHabitStreak]
  );

  const pendingTasksCount = useMemo(() => tasks.filter((t) => !t.completed).length, [tasks]);

  const priorityLabel: Record<TaskPriority, string> = {
    high: 'Priorité haute',
    medium: 'Priorité moyenne',
    low: 'Priorité basse',
  };

  const autoMetricLabels: Record<GoalAutoMetric, string> = {
    manual: 'Saisie manuelle',
    workouts_count: 'Auto · Séances complétées',
    weight_kg: 'Auto · Poids actuel (kg)',
    habits_streak: 'Auto · Meilleur streak (jours)',
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
            Objectifs
          </h1>
          <p className="text-xs text-[#71717A]">
            Progression chiffrée automatique et tâches prioritaires
          </p>
        </div>

        <div className="flex items-center gap-4 text-xs font-mono-num text-[#71717A]">
          <span>
            <strong className="text-white">{completedGoalsCount}</strong>/{goals.length} atteints
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="text-white">{pendingTasksCount}</strong> tâche(s) restante(s)
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Quantified Goals */}
        <section className="lg:col-span-6 rounded-2xl bg-[#0A0A0A] border border-[#1F1F1F] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Target className="w-4 h-4 text-[#A1A1AA]" />
              <h2 className="font-display text-lg font-semibold text-white">Objectifs chiffrés</h2>
            </div>
            <button
              type="button"
              onClick={() => setShowGoalForm((v) => !v)}
              className="min-h-[38px] px-3 rounded-xl border border-[#27272A] bg-[#111111] text-xs font-medium text-white flex items-center gap-1.5 hover:border-white transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Ajouter</span>
            </button>
          </div>

          {showGoalForm && (
            <form
              onSubmit={handleAddGoal}
              className="p-3.5 rounded-xl bg-[#111111] border border-[#27272A] space-y-3"
            >
              <input
                type="text"
                value={goalTitle}
                onChange={(e) => setGoalTitle(e.target.value)}
                placeholder="Ex: Séances complétées ce mois"
                maxLength={100}
                required
                className="w-full h-11 px-3 rounded-lg bg-black border border-[#27272A] text-sm text-white placeholder-[#71717A] focus:outline-none focus:border-white"
              />

              <label className="block space-y-1">
                <span className="text-[11px] text-[#71717A]">Source de progression</span>
                <select
                  value={goalAutoMetric}
                  onChange={(e) => {
                    const next = e.target.value as GoalAutoMetric;
                    setGoalAutoMetric(next);
                    if (next === 'workouts_count') setGoalUnit('séances');
                    if (next === 'weight_kg') setGoalUnit('kg');
                    if (next === 'habits_streak') setGoalUnit('jours');
                  }}
                  className="w-full h-10 px-3 rounded-lg bg-black border border-[#27272A] text-xs text-white"
                >
                  {(Object.keys(autoMetricLabels) as GoalAutoMetric[]).map((k) => (
                    <option key={k} value={k}>
                      {autoMetricLabels[k]}
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid grid-cols-3 gap-2">
                <label className="space-y-1">
                  <span className="text-[11px] text-[#71717A]">Actuel</span>
                  <input
                    type="number"
                    disabled={goalAutoMetric !== 'manual'}
                    value={
                      goalAutoMetric === 'manual'
                        ? goalCurrent
                        : String(resolveGoalValue(goalAutoMetric, 0))
                    }
                    onChange={(e) => setGoalCurrent(e.target.value)}
                    className="w-full h-10 px-2 rounded-lg bg-black border border-[#27272A] text-center font-mono-num text-sm text-white disabled:opacity-50"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-[#71717A]">Cible</span>
                  <input
                    type="number"
                    min="1"
                    value={goalTarget}
                    onChange={(e) => setGoalTarget(e.target.value)}
                    className="w-full h-10 px-2 rounded-lg bg-black border border-[#27272A] text-center font-mono-num text-sm text-white"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-[#71717A]">Unité</span>
                  <input
                    type="text"
                    value={goalUnit}
                    onChange={(e) => setGoalUnit(e.target.value)}
                    maxLength={24}
                    className="w-full h-10 px-2 rounded-lg bg-black border border-[#27272A] text-center text-sm text-white"
                  />
                </label>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowGoalForm(false)}
                  className="min-h-[38px] px-3 text-xs text-[#A1A1AA]"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="min-h-[38px] px-4 rounded-lg bg-white text-black text-xs font-semibold"
                >
                  Créer
                </button>
              </div>
            </form>
          )}

          {goals.length === 0 ? (
            <p className="py-8 text-center text-xs text-[#71717A]">
              Définissez des objectifs automatiques ou manuels.
            </p>
          ) : (
            <div className="divide-y divide-[#1F1F1F]">
              {goals.map((g) => {
                const liveValue = resolveGoalValue(g.autoMetric, g.currentValue);
                const pct = Math.min(
                  100,
                  Math.max(0, Math.round((liveValue / Math.max(1, g.targetValue)) * 100))
                );
                return (
                  <div key={g.id} className="py-4 first:pt-1 last:pb-1 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-white truncate">{g.title}</p>
                        <p className="text-xs font-mono-num text-[#A1A1AA] mt-0.5">
                          {liveValue} / {g.targetValue} {g.unit} · {pct}%
                          {g.autoMetric !== 'manual' ? ' · Auto' : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => deleteGoal(g.id)}
                        aria-label={`Supprimer ${g.title}`}
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center text-[#52525B] hover:text-white"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="h-1.5 w-full rounded-full bg-[#1F1F1F] overflow-hidden">
                      <div
                        className="h-full bg-white transition-all duration-200"
                        style={{ width: `${pct}%` }}
                      />
                    </div>

                    {g.autoMetric === 'manual' && (
                      <div className="flex items-center gap-2 pt-0.5">
                        <button
                          type="button"
                          onClick={() => updateGoalProgress(g.id, g.currentValue - 1)}
                          className="min-h-[36px] px-3 rounded-lg bg-[#111111] border border-[#27272A] text-xs font-mono-num text-[#A1A1AA] hover:text-white"
                        >
                          -1
                        </button>
                        <button
                          type="button"
                          onClick={() => updateGoalProgress(g.id, g.currentValue + 1)}
                          className="min-h-[36px] px-3 rounded-lg bg-[#111111] border border-[#27272A] text-xs font-mono-num text-white hover:border-white"
                        >
                          +1
                        </button>
                        <button
                          type="button"
                          onClick={() => updateGoalProgress(g.id, g.currentValue + 5)}
                          className="min-h-[36px] px-3 rounded-lg bg-[#111111] border border-[#27272A] text-xs font-mono-num text-white hover:border-white"
                        >
                          +5
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Priority Tasks */}
        <section className="lg:col-span-6 rounded-2xl bg-[#0A0A0A] border border-[#1F1F1F] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-semibold text-white">Tâches prioritaires</h2>
            <div className="flex items-center gap-1 p-0.5 rounded-lg bg-black border border-[#1F1F1F]">
              {(
                [
                  { id: 'all', label: 'Toutes' },
                  { id: 'active', label: 'À faire' },
                  { id: 'done', label: 'Faites' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setTaskFilter(f.id)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                    taskFilter === f.id ? 'bg-white text-black' : 'text-[#71717A] hover:text-white'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <form onSubmit={handleAddTask} className="space-y-2">
            <div className="flex gap-2">
              <input
                type="text"
                value={taskTitle}
                onChange={(e) => setTaskTitle(e.target.value)}
                placeholder="Ajouter une tâche prioritaire..."
                maxLength={120}
                className="flex-1 min-w-0 h-11 px-3 rounded-xl bg-black border border-[#27272A] text-sm text-white placeholder-[#71717A] focus:outline-none focus:border-white"
              />
              <button
                type="submit"
                className="min-h-[44px] px-4 rounded-xl bg-white text-black text-xs font-semibold whitespace-nowrap shrink-0"
              >
                Ajouter
              </button>
            </div>
            <div className="flex items-center gap-2">
              {(['high', 'medium', 'low'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setTaskPriority(p)}
                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors ${
                    taskPriority === p
                      ? 'bg-white text-black border-white'
                      : 'bg-[#111111] text-[#71717A] border-[#1F1F1F] hover:text-white'
                  }`}
                >
                  {priorityLabel[p]}
                </button>
              ))}
            </div>
          </form>

          {filteredTasks.length === 0 ? (
            <p className="py-8 text-center text-xs text-[#71717A]">
              Aucune tâche dans cette vue.
            </p>
          ) : (
            <div className="divide-y divide-[#1F1F1F]">
              {filteredTasks.map((task) => (
                <div
                  key={task.id}
                  className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-3"
                >
                  <button
                    type="button"
                    onClick={() => toggleTask(task.id)}
                    className="flex-1 min-w-0 min-h-[42px] flex items-center gap-3 text-left"
                  >
                    <span
                      className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                        task.completed
                          ? 'bg-white border-white text-black'
                          : 'bg-black border-[#3F3F46] text-transparent'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                    </span>
                    <div className="min-w-0">
                      <p
                        className={`text-sm font-medium truncate ${
                          task.completed ? 'text-[#71717A] line-through' : 'text-white'
                        }`}
                      >
                        {task.title}
                      </p>
                      <p className="text-[11px] text-[#71717A]">
                        {priorityLabel[task.priority]} · {task.dateKey}
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => deleteTask(task.id)}
                    aria-label={`Supprimer ${task.title}`}
                    className="min-h-[38px] min-w-[38px] flex items-center justify-center text-[#52525B] hover:text-white"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
