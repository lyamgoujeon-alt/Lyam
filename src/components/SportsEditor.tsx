import React, { useState } from 'react';
import { Minus, Plus, X } from 'lucide-react';
import { SPORT_CATALOG, sportEmoji } from '../lib/sports';
import type { FitnessLevel, SportEntry } from '../types';

const LEVELS: Array<{ id: FitnessLevel; label: string }> = [
  { id: 'beginner', label: 'Débutant' },
  { id: 'intermediate', label: 'Intermédiaire' },
  { id: 'advanced', label: 'Avancé' },
];

const GOAL_PLACEHOLDER: Record<string, string> = {
  musculation: 'Ex : prise de muscle, progresser au développé couché',
  calisthenics: 'Ex : premier muscle-up, front lever, handstand',
  running: 'Ex : 10 km en moins de 50 min, semi-marathon',
  cycling: 'Ex : sortie de 100 km, gagner en puissance',
  swimming: 'Ex : 1 500 m crawl sans pause',
  dance: 'Ex : hip-hop en club, gagner en cardio et en souplesse',
  football: 'Ex : match le dimanche, gagner en explosivité',
  combat: 'Ex : boxe anglaise, tenir 5 rounds',
  climbing: 'Ex : passer le 6c',
};

export const SportsEditor: React.FC<{
  value: SportEntry[];
  onChange: (next: SportEntry[]) => void;
  defaultLevel?: FitnessLevel;
}> = ({ value, onChange, defaultLevel = 'intermediate' }) => {
  const [custom, setCustom] = useState('');

  const toggleCatalog = (id: string, name: string) => {
    if (value.some((s) => s.id === id)) {
      onChange(value.filter((s) => s.id !== id));
    } else {
      onChange([
        ...value,
        { id, name, tracked: true, sessionsPerWeek: 2, level: defaultLevel, goal: '' },
      ]);
    }
  };

  const addCustom = () => {
    const name = custom.trim().slice(0, 40);
    if (!name) return;
    const id = `custom_${name.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '_').slice(0, 30)}`;
    if (!value.some((s) => s.id === id)) {
      onChange([...value, { id, name, tracked: true, sessionsPerWeek: 1, level: defaultLevel, goal: '' }]);
    }
    setCustom('');
  };

  const update = (id: string, patch: Partial<SportEntry>) =>
    onChange(value.map((s) => (s.id === id ? { ...s, ...patch } : s)));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {SPORT_CATALOG.map((sport) => {
          const active = value.some((s) => s.id === sport.id);
          return (
            <button
              key={sport.id}
              type="button"
              onClick={() => toggleCatalog(sport.id, sport.name)}
              title={sport.hint}
              className={`min-h-[38px] px-3 rounded-full border text-xs font-semibold transition-colors ${
                active
                  ? 'bg-white text-black border-white'
                  : 'bg-white/[0.04] border-white/10 text-[#d4d4d4] hover:border-white/30'
              }`}
            >
              <span className="mr-1">{sport.emoji}</span>
              {sport.name}
            </button>
          );
        })}
      </div>

      <div className="flex gap-2">
        <input
          type="text"
          value={custom}
          onChange={(e) => setCustom(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              addCustom();
            }
          }}
          placeholder="Autre sport (ex : handball, ski, skate…)"
          maxLength={40}
          className="flex-1 min-w-0 h-10 px-3 rounded-xl bg-black/40 border border-white/10 text-sm text-white placeholder-[#878787] focus:outline-none focus:border-white/40"
        />
        <button
          type="button"
          onClick={addCustom}
          className="h-10 px-3 rounded-xl bg-white/[0.06] border border-white/10 text-xs font-semibold text-white"
        >
          Ajouter
        </button>
      </div>

      {value.length > 0 && (
        <div className="space-y-2.5">
          {value.map((sport) => (
            <div key={sport.id} className="rounded-xl bg-white/[0.04] border border-white/[0.07] p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-white truncate">
                  {sportEmoji(sport.id)} {sport.name}
                </span>
                <button
                  type="button"
                  onClick={() => onChange(value.filter((s) => s.id !== sport.id))}
                  aria-label={`Retirer ${sport.name}`}
                  className="p-1 text-[#878787] hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => update(sport.id, { tracked: !sport.tracked })}
                className="w-full flex items-center justify-between gap-3 text-left"
              >
                <span className="min-w-0">
                  <span className="text-xs font-medium text-white block">Assistance du coach IA</span>
                  <span className="text-[11px] text-[#878787] block">
                    {sport.tracked
                      ? 'Activée : le coach programme tes séances et ta progression'
                      : 'Désactivée : tu gères ce sport toi-même (club, cours…), le coach tient juste compte de la fatigue'}
                  </span>
                </span>
                <span
                  className={`relative w-10 h-6 rounded-full shrink-0 transition-colors ${
                    sport.tracked ? 'bg-white' : 'bg-white/15'
                  }`}
                >
                  <span
                    className={`absolute top-1 w-4 h-4 rounded-full transition-all ${
                      sport.tracked ? 'left-5 bg-black' : 'left-1 bg-white/70'
                    }`}
                  />
                </span>
              </button>

              <div className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-2.5">
                <span className="text-[11px] text-[#878787]">Par semaine</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => update(sport.id, { sessionsPerWeek: Math.max(1, sport.sessionsPerWeek - 1) })}
                    aria-label="Moins"
                    className="w-8 h-8 rounded-lg bg-white/[0.06] border border-white/10 flex items-center justify-center text-white"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="w-16 text-center text-sm font-semibold text-white tabular-nums">
                    {sport.sessionsPerWeek} fois
                  </span>
                  <button
                    type="button"
                    onClick={() => update(sport.id, { sessionsPerWeek: Math.min(7, sport.sessionsPerWeek + 1) })}
                    aria-label="Plus"
                    className="w-8 h-8 rounded-lg bg-white/[0.06] border border-white/10 flex items-center justify-center text-white"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
                <span className="text-[11px] text-[#878787]">Niveau</span>
                <div className="flex gap-1">
                  {LEVELS.map((l) => (
                    <button
                      key={l.id}
                      type="button"
                      onClick={() => update(sport.id, { level: l.id })}
                      className={`flex-1 min-h-[32px] rounded-lg text-[11px] font-semibold transition-colors ${
                        sport.level === l.id ? 'bg-[#2e2e2e] text-white' : 'text-[#878787] hover:text-white'
                      }`}
                    >
                      {l.label}
                    </button>
                  ))}
                </div>
              </div>

              <input
                type="text"
                value={sport.goal}
                onChange={(e) => update(sport.id, { goal: e.target.value })}
                maxLength={160}
                placeholder={GOAL_PLACEHOLDER[sport.id] || 'Ton objectif ou une précision (optionnel)'}
                className="w-full h-10 px-3 rounded-lg bg-black/40 border border-white/10 text-xs text-white placeholder-[#878787] focus:outline-none focus:border-white/40"
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
