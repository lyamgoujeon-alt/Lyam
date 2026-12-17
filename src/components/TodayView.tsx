import React, { useEffect, useMemo, useState } from 'react';
import { Check, Droplets, Flame, Moon, Plus, Trash2 } from 'lucide-react';
import { useLifeTrader } from '../context/LifeTraderContext';
import {
  calculateHabitStreak,
  computeSleepDurationMinutes,
  formatDayShort,
  formatDurationMinutes,
  formatFrenchDate,
  getDateStrip,
  toDateKey,
} from '../lib/date';

export const TodayView: React.FC = () => {
  const {
    selectedDate,
    setSelectedDate,
    profile,
    habits,
    dailyLogs,
    meals,
    addWater,
    saveSleep,
    toggleHabitForDate,
    addHabit,
    deleteHabit,
  } = useLifeTrader();

  const todayKey = useMemo(() => toDateKey(), []);
  const dateStrip = useMemo(() => getDateStrip(todayKey, 7), [todayKey]);
  const activeLog = dailyLogs[selectedDate];

  // Sleep local form synced with selectedDate
  const [bedtime, setBedtime] = useState(activeLog?.sleepBedtime || '23:15');
  const [wakeTime, setWakeTime] = useState(activeLog?.sleepWakeTime || '07:00');
  const [sleepQuality, setSleepQuality] = useState<number>(activeLog?.sleepQuality || 4);
  const [sleepNote, setSleepNote] = useState(activeLog?.sleepNote || '');
  const [sleepSavedMsg, setSleepSavedMsg] = useState(false);

  // Habit creation
  const [showHabitForm, setShowHabitForm] = useState(false);
  const [newHabitTitle, setNewHabitTitle] = useState('');
  const [newHabitCat, setNewHabitCat] = useState('Santé');

  useEffect(() => {
    setBedtime(activeLog?.sleepBedtime || '23:15');
    setWakeTime(activeLog?.sleepWakeTime || '07:00');
    setSleepQuality(activeLog?.sleepQuality || 4);
    setSleepNote(activeLog?.sleepNote || '');
    setSleepSavedMsg(false);
  }, [selectedDate, activeLog?.sleepBedtime, activeLog?.sleepWakeTime, activeLog?.sleepQuality, activeLog?.sleepNote]);

  const activeHabits = useMemo(() => habits.filter((h) => !h.archived), [habits]);
  const completedIds = activeLog?.completedHabitIds || [];
  const habitsDoneCount = activeHabits.filter((h) => completedIds.includes(h.id)).length;

  const waterMl = activeLog?.waterMl || 0;
  const waterTargetMl = profile?.waterTargetMl || 2500;
  const waterPct = Math.min(100, Math.round((waterMl / waterTargetMl) * 100));

  const sleepPreviewMin = useMemo(
    () => computeSleepDurationMinutes(bedtime, wakeTime),
    [bedtime, wakeTime]
  );
  const loggedSleepMin = activeLog?.sleepDurationMin || 0;

  const dayCalories = useMemo(
    () =>
      meals
        .filter((m) => m.dateKey === selectedDate)
        .reduce((acc, m) => acc + m.calories, 0),
    [meals, selectedDate]
  );

  const handleSaveSleep = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveSleep(selectedDate, bedtime, wakeTime, sleepQuality, sleepNote);
    setSleepSavedMsg(true);
    setTimeout(() => setSleepSavedMsg(false), 2000);
  };

  const handleAddHabit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newHabitTitle.trim()) return;
    await addHabit(newHabitTitle, newHabitCat);
    setNewHabitTitle('');
    setShowHabitForm(false);
  };

  return (
    <div className="space-y-6">
      {/* Date Selector Strip */}
      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
            {selectedDate === todayKey ? 'Aujourd’hui' : formatFrenchDate(selectedDate)}
          </h1>
          {selectedDate !== todayKey && (
            <button
              type="button"
              onClick={() => setSelectedDate(todayKey)}
              className="text-xs font-medium text-[#A1A1AA] hover:text-white underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Revenir à aujourd’hui
            </button>
          )}
        </div>

        <div className="grid grid-cols-7 gap-1.5 pt-1">
          {dateStrip.map((dateKey) => {
            const { weekday, dayNum } = formatDayShort(dateKey);
            const active = dateKey === selectedDate;
            return (
              <button
                key={dateKey}
                type="button"
                onClick={() => setSelectedDate(dateKey)}
                className={`min-h-[54px] rounded-xl border flex flex-col items-center justify-center transition-colors ${
                  active
                    ? 'bg-white text-black border-white'
                    : 'bg-[#0A0A0A] text-[#A1A1AA] border-[#1F1F1F] hover:border-[#3F3F46] hover:text-white'
                }`}
              >
                <span className={`text-[10px] font-medium ${active ? 'text-black/70' : 'text-[#71717A]'}`}>
                  {weekday}
                </span>
                <span className="font-display text-sm font-bold tabular-nums mt-0.5">{dayNum}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Hero KPI Summary Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl bg-[#0A0A0A] border border-[#1F1F1F] p-4 space-y-1 min-w-0">
          <span className="text-xs text-[#71717A] block truncate">Habitudes</span>
          <div className="font-display text-3xl font-bold text-white tabular-nums">
            {habitsDoneCount}
            <span className="text-lg text-[#71717A] font-medium">/{activeHabits.length}</span>
          </div>
        </div>

        <div className="rounded-2xl bg-[#0A0A0A] border border-[#1F1F1F] p-4 space-y-1 min-w-0">
          <span className="text-xs text-[#71717A] block truncate">Hydratation</span>
          <div className="font-display text-3xl font-bold text-white tabular-nums">
            {(waterMl / 1000).toFixed(2)}
            <span className="text-base text-[#71717A] font-medium ml-1">L</span>
          </div>
        </div>

        <div className="rounded-2xl bg-[#0A0A0A] border border-[#1F1F1F] p-4 space-y-1 min-w-0">
          <span className="text-xs text-[#71717A] block truncate">Sommeil</span>
          <div className="font-display text-3xl font-bold text-white tabular-nums">
            {loggedSleepMin > 0 ? formatDurationMinutes(loggedSleepMin) : '—'}
          </div>
        </div>

        <div className="rounded-2xl bg-[#0A0A0A] border border-[#1F1F1F] p-4 space-y-1 min-w-0">
          <span className="text-xs text-[#71717A] block truncate">Calories</span>
          <div className="font-display text-3xl font-bold text-white tabular-nums">
            {dayCalories.toLocaleString('fr-FR')}
            <span className="text-sm text-[#71717A] font-medium ml-1">kcal</span>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Habitudes */}
        <section className="lg:col-span-7 rounded-2xl bg-[#0A0A0A] border border-[#1F1F1F] p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold text-white">Habitudes</h2>
              <p className="text-xs text-[#71717A]">Validation instantanée et séries consécutives</p>
            </div>
            <button
              type="button"
              onClick={() => setShowHabitForm((v) => !v)}
              className="min-h-[40px] px-3 py-1.5 rounded-xl border border-[#27272A] bg-[#111111] text-white text-xs font-medium flex items-center gap-1.5 hover:border-[#3F3F46] transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Ajouter</span>
            </button>
          </div>

          {showHabitForm && (
            <form
              onSubmit={handleAddHabit}
              className="p-3.5 rounded-xl bg-[#111111] border border-[#27272A] space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  value={newHabitTitle}
                  onChange={(e) => setNewHabitTitle(e.target.value)}
                  placeholder="Ex: Méditation 10 min"
                  maxLength={80}
                  className="sm:col-span-2 h-11 px-3 rounded-lg bg-black border border-[#27272A] text-sm text-white placeholder-[#71717A] focus:outline-none focus:border-white"
                  required
                />
                <input
                  type="text"
                  value={newHabitCat}
                  onChange={(e) => setNewHabitCat(e.target.value)}
                  placeholder="Catégorie"
                  maxLength={40}
                  className="h-11 px-3 rounded-lg bg-black border border-[#27272A] text-sm text-white placeholder-[#71717A] focus:outline-none focus:border-white"
                />
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowHabitForm(false)}
                  className="min-h-[40px] px-3 rounded-lg text-xs text-[#A1A1AA] hover:text-white"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="min-h-[40px] px-4 rounded-lg bg-white text-black text-xs font-semibold"
                >
                  Créer l’habitude
                </button>
              </div>
            </form>
          )}

          {activeHabits.length === 0 ? (
            <div className="py-8 text-center text-sm text-[#71717A]">
              Aucune habitude configurée. Ajoutez-en une pour démarrer votre série.
            </div>
          ) : (
            <div className="divide-y divide-[#1F1F1F]">
              {activeHabits.map((habit) => {
                const done = completedIds.includes(habit.id);
                const streak = calculateHabitStreak(habit.id, dailyLogs, selectedDate);
                return (
                  <div
                    key={habit.id}
                    className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-3"
                  >
                    <button
                      type="button"
                      onClick={() => toggleHabitForDate(selectedDate, habit.id)}
                      className="flex-1 min-w-0 min-h-[44px] flex items-center gap-3 text-left group"
                    >
                      <span
                        className={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 transition-colors ${
                          done
                            ? 'bg-white border-white text-black'
                            : 'bg-black border-[#3F3F46] text-transparent group-hover:border-white'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                      </span>
                      <div className="min-w-0">
                        <p
                          className={`text-sm font-medium truncate transition-colors ${
                            done ? 'text-[#71717A] line-through' : 'text-white'
                          }`}
                        >
                          {habit.title}
                        </p>
                        <p className="text-xs text-[#71717A] truncate">{habit.category}</p>
                      </div>
                    </button>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="flex items-center gap-1 text-xs font-mono-num text-[#A1A1AA]">
                        <Flame className={`w-3.5 h-3.5 ${streak > 0 ? 'text-white' : 'text-[#52525B]'}`} />
                        <span className={streak > 0 ? 'text-white font-semibold' : 'text-[#71717A]'}>
                          {streak} j
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => deleteHabit(habit.id)}
                        aria-label={`Supprimer ${habit.title}`}
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#52525B] hover:text-white transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Right Column: Hydratation & Sommeil */}
        <div className="lg:col-span-5 space-y-5 min-w-0">
          {/* Hydratation */}
          <section className="rounded-2xl bg-[#0A0A0A] border border-[#1F1F1F] p-5 space-y-4 min-w-0">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Droplets className="w-4 h-4 text-[#A1A1AA]" />
                <h2 className="font-display text-lg font-semibold text-white">Hydratation</h2>
              </div>
              <span className="text-xs font-mono-num text-[#71717A]">
                Objectif {(waterTargetMl / 1000).toFixed(2)} L
              </span>
            </div>

            <div className="flex items-baseline justify-between">
              <div className="font-display text-4xl font-bold text-white tabular-nums">
                {(waterMl / 1000).toFixed(2)}
                <span className="text-base text-[#71717A] font-medium ml-1.5">L</span>
              </div>
              <span className="text-sm font-mono-num text-[#A1A1AA]">{waterPct}%</span>
            </div>

            <div className="h-1.5 w-full rounded-full bg-[#1F1F1F] overflow-hidden">
              <div
                className="h-full bg-white transition-all duration-200"
                style={{ width: `${waterPct}%` }}
              />
            </div>

            <div className="grid grid-cols-3 gap-2 pt-1">
              <button
                type="button"
                onClick={() => addWater(selectedDate, -250)}
                className="min-h-[44px] rounded-xl bg-[#111111] border border-[#27272A] text-xs font-mono-num font-medium text-[#A1A1AA] hover:text-white hover:border-[#3F3F46] transition-colors"
              >
                -250 ml
              </button>
              <button
                type="button"
                onClick={() => addWater(selectedDate, 250)}
                className="min-h-[44px] rounded-xl bg-white text-black text-xs font-mono-num font-semibold active:scale-[0.98] transition-transform"
              >
                +250 ml
              </button>
              <button
                type="button"
                onClick={() => addWater(selectedDate, 500)}
                className="min-h-[44px] rounded-xl bg-[#111111] border border-[#27272A] text-xs font-mono-num font-semibold text-white hover:border-white transition-colors"
              >
                +500 ml
              </button>
            </div>
          </section>

          {/* Sommeil */}
          <section className="rounded-2xl bg-[#0A0A0A] border border-[#1F1F1F] p-5 space-y-4 min-w-0">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <Moon className="w-4 h-4 text-[#A1A1AA] shrink-0" />
                <h2 className="font-display text-lg font-semibold text-white">Sommeil</h2>
              </div>
              <span className="font-display text-xl font-bold text-white tabular-nums shrink-0">
                {formatDurationMinutes(sleepPreviewMin)}
              </span>
            </div>

            <form onSubmit={handleSaveSleep} className="space-y-4">
              <div className="flex items-stretch gap-3 w-full">
                <label className="flex-1 min-w-0 flex flex-col gap-1.5">
                  <span className="text-xs text-[#71717A] block">Coucher</span>
                  <input
                    type="time"
                    value={bedtime}
                    onChange={(e) => setBedtime(e.target.value)}
                    className="block w-full min-w-0 max-w-full box-border appearance-none h-11 px-3 rounded-xl bg-[#111111] border border-[#27272A] text-sm font-mono-num text-white focus:outline-none focus:border-white"
                  />
                </label>
                <label className="flex-1 min-w-0 flex flex-col gap-1.5">
                  <span className="text-xs text-[#71717A] block">Réveil</span>
                  <input
                    type="time"
                    value={wakeTime}
                    onChange={(e) => setWakeTime(e.target.value)}
                    className="block w-full min-w-0 max-w-full box-border appearance-none h-11 px-3 rounded-xl bg-[#111111] border border-[#27272A] text-sm font-mono-num text-white focus:outline-none focus:border-white"
                  />
                </label>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#71717A]">Qualité ressentie</span>
                  <span className="text-white font-mono-num">{sleepQuality} / 5</span>
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {[1, 2, 3, 4, 5].map((rating) => (
                    <button
                      key={rating}
                      type="button"
                      onClick={() => setSleepQuality(rating)}
                      className={`min-h-[42px] rounded-xl border text-sm font-mono-num font-semibold transition-colors ${
                        sleepQuality === rating
                          ? 'bg-white text-black border-white'
                          : 'bg-[#111111] text-[#A1A1AA] border-[#27272A] hover:text-white'
                      }`}
                    >
                      {rating}
                    </button>
                  ))}
                </div>
              </div>

              <input
                type="text"
                value={sleepNote}
                onChange={(e) => setSleepNote(e.target.value)}
                placeholder="Note courte (réveils, récupération...)"
                maxLength={240}
                className="w-full h-11 px-3 rounded-xl bg-[#111111] border border-[#27272A] text-sm text-white placeholder-[#71717A] focus:outline-none focus:border-white"
              />

              <button
                type="submit"
                className="w-full min-h-[44px] rounded-xl bg-white text-black text-sm font-semibold active:scale-[0.98] transition-transform"
              >
                {sleepSavedMsg ? 'Sommeil enregistré' : 'Enregistrer le sommeil'}
              </button>
            </form>
          </section>
        </div>
      </div>
    </div>
  );
};
