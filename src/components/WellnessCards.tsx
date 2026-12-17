import React, { useEffect, useMemo, useState } from 'react';
import { Droplets, Minus, Moon, Plus } from 'lucide-react';
import { useLifeTrader } from '../context/LifeTraderContext';
import { computeSleepDurationMinutes, formatDurationMinutes } from '../lib/date';

export const HydrationCard: React.FC<{ dateKey: string }> = ({ dateKey }) => {
  const { profile, dailyLogs, addWater } = useLifeTrader();
  const waterMl = dailyLogs[dateKey]?.waterMl || 0;
  const target = profile?.waterTargetMl || 2500;
  const pct = Math.min(100, Math.round((waterMl / target) * 100));

  return (
    <section className="glass rounded-2xl p-5 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Droplets className="w-4 h-4 text-[#878787]" />
          <h2 className="font-display text-base font-semibold text-white">Hydratation</h2>
        </div>
        <span className="text-xs text-[#878787] tabular-nums">
          Objectif {(target / 1000).toFixed(1)} L
        </span>
      </div>

      <div className="flex items-baseline justify-between">
        <div className="font-display text-3xl font-bold text-white tabular-nums">
          {(waterMl / 1000).toFixed(2)}
          <span className="text-sm text-[#878787] font-medium ml-1.5">L</span>
        </div>
        <span className="text-sm text-[#878787] tabular-nums">{pct}%</span>
      </div>

      <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
        <div className="h-full bg-white transition-all duration-200" style={{ width: `${pct}%` }} />
      </div>

      <div className="grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() => addWater(dateKey, -250)}
          className="min-h-[42px] rounded-xl bg-white/[0.06] border border-white/10 text-xs font-semibold text-[#a1a1a1] hover:text-white flex items-center justify-center gap-1 transition-colors"
        >
          <Minus className="w-3.5 h-3.5" />
          250 ml
        </button>
        <button
          type="button"
          onClick={() => addWater(dateKey, 250)}
          className="min-h-[42px] rounded-xl bg-white text-black text-xs font-semibold flex items-center justify-center gap-1 active:scale-[0.98] transition-transform"
        >
          <Plus className="w-3.5 h-3.5" />
          250 ml
        </button>
        <button
          type="button"
          onClick={() => addWater(dateKey, 500)}
          className="min-h-[42px] rounded-xl bg-white/[0.06] border border-white/10 text-xs font-semibold text-white hover:border-white/30 flex items-center justify-center gap-1 transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
          500 ml
        </button>
      </div>
    </section>
  );
};

export const SleepCard: React.FC<{ dateKey: string }> = ({ dateKey }) => {
  const { profile, dailyLogs, saveSleep } = useLifeTrader();
  const log = dailyLogs[dateKey];

  const [open, setOpen] = useState(false);
  const [bedtime, setBedtime] = useState(log?.sleepBedtime || '23:00');
  const [wakeTime, setWakeTime] = useState(log?.sleepWakeTime || '07:00');
  const [quality, setQuality] = useState<number>(log?.sleepQuality || 4);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setBedtime(log?.sleepBedtime || '23:00');
    setWakeTime(log?.sleepWakeTime || '07:00');
    setQuality(log?.sleepQuality || 4);
  }, [dateKey, log?.sleepBedtime, log?.sleepWakeTime, log?.sleepQuality]);

  const preview = useMemo(() => computeSleepDurationMinutes(bedtime, wakeTime), [bedtime, wakeTime]);
  const logged = log?.sleepDurationMin || 0;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveSleep(dateKey, bedtime, wakeTime, quality, log?.sleepNote || '');
      setOpen(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="glass rounded-2xl p-5 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Moon className="w-4 h-4 text-[#878787]" />
          <h2 className="font-display text-base font-semibold text-white">Sommeil</h2>
        </div>
        <span className="text-xs text-[#878787]">
          {log?.sleepQuality ? `Qualité ${log.sleepQuality}/5` : `Objectif ${profile?.sleepTargetHours || 8} h`}
        </span>
      </div>

      <div className="flex items-end justify-between gap-3">
        <div className="font-display text-3xl font-bold text-white tabular-nums">
          {logged > 0 ? formatDurationMinutes(logged) : '—'}
        </div>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="min-h-[38px] px-3 rounded-xl bg-white/[0.06] border border-white/10 text-xs font-semibold text-white hover:border-white/30 transition-colors"
        >
          {open ? 'Fermer' : logged > 0 ? 'Modifier' : 'Renseigner'}
        </button>
      </div>

      {open && (
        <form onSubmit={handleSave} className="space-y-3 pt-1">
          <div className="grid grid-cols-2 gap-2.5">
            <label className="min-w-0 flex flex-col gap-1.5">
              <span className="text-xs text-[#878787]">Coucher</span>
              <input
                type="time"
                value={bedtime}
                onChange={(e) => setBedtime(e.target.value)}
                className="w-full min-w-0 h-11 px-3 rounded-xl bg-black/40 border border-white/10 text-sm text-white focus:outline-none focus:border-white/40"
              />
            </label>
            <label className="min-w-0 flex flex-col gap-1.5">
              <span className="text-xs text-[#878787]">Réveil</span>
              <input
                type="time"
                value={wakeTime}
                onChange={(e) => setWakeTime(e.target.value)}
                className="w-full min-w-0 h-11 px-3 rounded-xl bg-black/40 border border-white/10 text-sm text-white focus:outline-none focus:border-white/40"
              />
            </label>
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#878787]">Qualité ressentie</span>
              <span className="text-white tabular-nums">{formatDurationMinutes(preview)}</span>
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {[1, 2, 3, 4, 5].map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setQuality(r)}
                  className={`min-h-[40px] rounded-xl border text-sm font-semibold transition-colors ${
                    quality === r
                      ? 'bg-white text-black border-white'
                      : 'bg-white/[0.04] text-[#a1a1a1] border-white/10 hover:text-white'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="w-full min-h-[44px] rounded-xl bg-white text-black text-sm font-semibold disabled:opacity-50"
          >
            {saving ? 'Enregistrement…' : 'Enregistrer'}
          </button>
        </form>
      )}
    </section>
  );
};
