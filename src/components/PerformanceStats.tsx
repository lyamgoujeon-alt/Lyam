import React, { useMemo } from 'react';
import { Dumbbell, Flame, Timer, Trophy } from 'lucide-react';
import { useLifeTrader } from '../context/LifeTraderContext';
import { formatFrenchDate, formatSecondsClock } from '../lib/date';
import { sportEmoji, sportLabel } from '../lib/sports';
import { weekStartKey } from '../lib/coach';
import type { WorkoutSession } from '../types';

/** 1RM estimé (Epley), plafonné à 12 reps pour rester fiable. */
function estimate1RM(weightKg: number, reps: number): number {
  if (weightKg <= 0 || reps <= 0) return 0;
  if (reps === 1) return weightKg;
  return weightKg * (1 + Math.min(reps, 12) / 30);
}

function weekKeyOf(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  return weekStartKey(new Date(y, (m || 1) - 1, d || 1));
}

function sessionSport(w: WorkoutSession): string {
  const counts: Record<string, number> = {};
  for (const ex of w.exercises) {
    const id = ex.sport || 'musculation';
    counts[id] = (counts[id] || 0) + 1;
  }
  return Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] || 'musculation';
}

export const PerformanceStats: React.FC = () => {
  const { workouts, profile } = useLifeTrader();

  const records = useMemo(() => {
    const best: Record<string, { e1rm: number; weightKg: number; reps: number; dateKey: string }> = {};
    for (const w of workouts) {
      for (const ex of w.exercises) {
        const mode = ex.mode || 'weight';
        if (mode !== 'weight') continue;
        for (const s of ex.sets) {
          if (!s.completed) continue;
          const e = estimate1RM(s.weightKg, s.reps);
          if (e > (best[ex.name]?.e1rm || 0)) {
            best[ex.name] = { e1rm: e, weightKg: s.weightKg, reps: s.reps, dateKey: w.dateKey };
          }
        }
      }
    }
    return Object.entries(best)
      .map(([name, v]) => ({ name, ...v }))
      .sort((a, b) => b.e1rm - a.e1rm)
      .slice(0, 8);
  }, [workouts]);

  const skills = useMemo(() => {
    // Meilleures performances au poids du corps / en durée
    const best: Record<string, { label: string; score: number; dateKey: string }> = {};
    for (const w of workouts) {
      for (const ex of w.exercises) {
        const mode = ex.mode || 'weight';
        if (mode !== 'bodyweight' && mode !== 'time') continue;
        for (const s of ex.sets) {
          if (!s.completed) continue;
          const score = mode === 'time' ? s.durationSec || 0 : s.reps + s.weightKg * 0.5;
          const label =
            mode === 'time'
              ? formatSecondsClock(s.durationSec || 0)
              : s.weightKg > 0
                ? `${s.reps} reps +${s.weightKg} kg`
                : `${s.reps} reps`;
          if (score > (best[ex.name]?.score || 0)) best[ex.name] = { label, score, dateKey: w.dateKey };
        }
      }
    }
    return Object.entries(best)
      .map(([name, v]) => ({ name, ...v }))
      .sort((a, b) => (a.dateKey < b.dateKey ? 1 : -1))
      .slice(0, 8);
  }, [workouts]);

  const weeks = useMemo(() => {
    const now = new Date();
    const keys: string[] = [];
    for (let i = 7; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(d.getDate() - i * 7);
      keys.push(weekStartKey(d));
    }
    const map: Record<string, { sessions: number; volume: number; minutes: number }> = {};
    for (const k of keys) map[k] = { sessions: 0, volume: 0, minutes: 0 };
    for (const w of workouts) {
      const k = weekKeyOf(w.dateKey);
      if (!map[k]) continue;
      map[k].sessions += 1;
      map[k].volume += w.totalVolumeKg;
      map[k].minutes += Math.round(w.durationSeconds / 60);
    }
    return keys.map((k) => ({ key: k, ...map[k] }));
  }, [workouts]);

  const perSport = useMemo(() => {
    const map: Record<string, { sessions: number; minutes: number; km: number }> = {};
    for (const w of workouts) {
      const id = sessionSport(w);
      const entry = (map[id] ||= { sessions: 0, minutes: 0, km: 0 });
      entry.sessions += 1;
      entry.minutes += Math.round(w.durationSeconds / 60);
      for (const ex of w.exercises) {
        for (const s of ex.sets) if (s.completed && s.distanceKm) entry.km += s.distanceKm;
      }
    }
    return Object.entries(map)
      .map(([id, v]) => ({ id, ...v, km: Math.round(v.km * 10) / 10 }))
      .sort((a, b) => b.sessions - a.sessions);
  }, [workouts]);

  const maxSessions = Math.max(1, ...weeks.map((w) => w.sessions));

  if (workouts.length === 0) {
    return (
      <div className="glass rounded-2xl p-10 text-center space-y-2">
        <Trophy className="w-6 h-6 text-[#555] mx-auto" />
        <p className="text-sm text-white font-medium">Pas encore de performances</p>
        <p className="text-xs text-[#878787]">Termine une séance dans l’onglet Sport : tes records apparaîtront ici.</p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <section className="glass rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-white">8 dernières semaines</h2>
          <span className="text-[11px] text-[#878787]">séances / semaine</span>
        </div>
        <div className="flex items-end gap-2 h-28">
          {weeks.map((w, i) => (
            <div key={w.key} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
              <span className="text-[10px] text-[#878787] tabular-nums">{w.sessions || ''}</span>
              <div
                className={`w-full rounded-md ${i === weeks.length - 1 ? 'bg-white' : 'bg-white/30'}`}
                style={{ height: `${Math.max(4, (w.sessions / maxSessions) * 100)}%` }}
                title={`${w.sessions} séances · ${w.volume.toLocaleString('fr-FR')} kg · ${w.minutes} min`}
              />
            </div>
          ))}
        </div>
        <div className="grid grid-cols-3 gap-2 pt-3 border-t border-white/[0.07] text-center">
          <div>
            <Flame className="w-4 h-4 text-orange-500 mx-auto mb-1" />
            <span className="text-lg font-bold text-white tabular-nums block">{workouts.length}</span>
            <span className="text-[11px] text-[#878787]">séances au total</span>
          </div>
          <div>
            <Dumbbell className="w-4 h-4 text-[#a1a1a1] mx-auto mb-1" />
            <span className="text-lg font-bold text-white tabular-nums block">
              {Math.round(weeks[weeks.length - 1].volume).toLocaleString('fr-FR')}
            </span>
            <span className="text-[11px] text-[#878787]">kg cette semaine</span>
          </div>
          <div>
            <Timer className="w-4 h-4 text-[#a1a1a1] mx-auto mb-1" />
            <span className="text-lg font-bold text-white tabular-nums block">{weeks[weeks.length - 1].minutes}</span>
            <span className="text-[11px] text-[#878787]">min cette semaine</span>
          </div>
        </div>
      </section>

      {perSport.length > 0 && (
        <section className="glass rounded-2xl p-5 space-y-3">
          <h2 className="font-display text-base font-semibold text-white">Par sport</h2>
          <div className="divide-y divide-white/[0.06]">
            {perSport.map((sp) => (
              <div key={sp.id} className="flex items-center justify-between gap-3 py-2.5">
                <span className="text-sm text-white truncate">
                  {sportEmoji(sp.id)} {sportLabel(sp.id, profile?.sports)}
                </span>
                <span className="text-xs text-[#a1a1a1] tabular-nums shrink-0">
                  {sp.sessions} séance{sp.sessions > 1 ? 's' : ''} · {Math.round(sp.minutes / 60 * 10) / 10} h
                  {sp.km > 0 ? ` · ${sp.km} km` : ''}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {records.length > 0 && (
        <section className="glass rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-white">Records de force</h2>
            <span className="text-[11px] text-[#878787]">1RM estimé</span>
          </div>
          <div className="divide-y divide-white/[0.06]">
            {records.map((r) => (
              <div key={r.name} className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <p className="text-sm text-white truncate">{r.name}</p>
                  <p className="text-[11px] text-[#878787]">
                    {r.weightKg} kg × {r.reps} · <span className="capitalize">{formatFrenchDate(r.dateKey)}</span>
                  </p>
                </div>
                <span className="text-base font-bold text-white tabular-nums shrink-0">{Math.round(r.e1rm)} kg</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {skills.length > 0 && (
        <section className="glass rounded-2xl p-5 space-y-3">
          <h2 className="font-display text-base font-semibold text-white">Poids du corps &amp; figures</h2>
          <div className="divide-y divide-white/[0.06]">
            {skills.map((r) => (
              <div key={r.name} className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <p className="text-sm text-white truncate">{r.name}</p>
                  <p className="text-[11px] text-[#878787] capitalize">{formatFrenchDate(r.dateKey)}</p>
                </div>
                <span className="text-sm font-bold text-white tabular-nums shrink-0">{r.label}</span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
