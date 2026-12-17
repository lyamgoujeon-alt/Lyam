import React from 'react';
import { WEEK_DAYS } from '../lib/sports';

/** Sélection des jours d'entraînement (0 = lundi … 6 = dimanche). Aucun jour = tous possibles. */
export const DaysPicker: React.FC<{
  value: number[];
  onChange: (days: number[]) => void;
  sessionsPerWeek?: number;
}> = ({ value, onChange, sessionsPerWeek }) => {
  const toggle = (d: number) =>
    onChange(value.includes(d) ? value.filter((x) => x !== d) : [...value, d].sort());
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-7 gap-1.5">
        {WEEK_DAYS.map((day, d) => {
          const active = value.includes(d);
          return (
            <button
              key={day}
              type="button"
              onClick={() => toggle(d)}
              aria-pressed={active}
              title={day}
              className={`min-h-[42px] rounded-xl border text-xs font-semibold transition-colors ${
                active ? 'bg-white text-black border-white' : 'bg-white/[0.04] text-[#a1a1a1] border-white/10 hover:text-white'
              }`}
            >
              {day.slice(0, 3)}
            </button>
          );
        })}
      </div>
      <p className="text-[11px] text-[#878787]">
        {value.length === 0
          ? 'Aucun jour choisi : le coach répartit librement les séances sur la semaine.'
          : sessionsPerWeek && sessionsPerWeek > value.length
            ? `${sessionsPerWeek} séances sur ${value.length} jours : certains jours auront deux séances courtes.`
            : `Le coach place tes séances uniquement ces jours-là.`}
      </p>
    </div>
  );
};
