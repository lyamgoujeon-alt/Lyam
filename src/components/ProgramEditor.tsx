import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Plus, Trash2, X } from 'lucide-react';
import { createId } from '../lib/date';
import { SPORT_CATALOG, sportEmoji } from '../lib/sports';
import { getExerciseMuscleInfo } from './MuscleDiagram';
import type { ExerciseMode, ProgramExercise, SportEntry, WorkoutProgram } from '../types';

const DAYS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche', 'Libre'];

const MODES: Array<{ id: ExerciseMode; label: string; target: string; placeholder: string }> = [
  { id: 'weight', label: 'Charge', target: 'Reps', placeholder: '8-12' },
  { id: 'bodyweight', label: 'Poids du corps', target: 'Reps', placeholder: '10-15' },
  { id: 'time', label: 'Durée', target: 'Durée', placeholder: '45 s' },
  { id: 'distance', label: 'Distance', target: 'Distance', placeholder: '5 km' },
];

interface DraftExercise {
  id: string;
  name: string;
  mode: ExerciseMode;
  sets: string;
  target: string;
  weight: string;
  rest: string;
  notes: string;
  /** Champs d'origine (coach IA) conservés lors d'une modification */
  base?: ProgramExercise;
}

export interface ProgramEditorValue {
  name: string;
  subtitle: string;
  dayLabel: string;
  exercises: ProgramExercise[];
}

const fieldCls =
  'w-full h-10 px-3 rounded-lg bg-black/40 border border-white/10 text-sm text-white placeholder-[#878787] focus:outline-none focus:border-white/40';
const labelCls = 'text-[11px] text-[#878787]';

function toDraft(ex: ProgramExercise): DraftExercise {
  return {
    id: ex.id,
    name: ex.name,
    mode: ex.mode || 'weight',
    sets: String(ex.targetSets || 3),
    target: ex.targetReps || '',
    weight: ex.defaultWeightKg ? String(ex.defaultWeightKg) : '',
    rest: ex.restSeconds ? String(ex.restSeconds) : '',
    notes: ex.notes || '',
    base: ex,
  };
}

function emptyExercise(mode: ExerciseMode = 'weight'): DraftExercise {
  return { id: createId('ex'), name: '', mode, sets: '3', target: '', weight: '', rest: '90', notes: '' };
}

function initialSport(program: WorkoutProgram | null, sports: SportEntry[]): string {
  const fromProgram = program?.exercises.find((e) => e.sport)?.sport;
  return fromProgram || sports.find((s) => s.tracked)?.id || 'musculation';
}

export const ProgramEditor: React.FC<{
  program: WorkoutProgram | null;
  sports: SportEntry[];
  onSave: (value: ProgramEditorValue) => Promise<void>;
  onClose: () => void;
}> = ({ program, sports, onSave, onClose }) => {
  const [name, setName] = useState(program?.name || '');
  const [subtitle, setSubtitle] = useState(program?.subtitle || '');
  const [dayLabel, setDayLabel] = useState(program?.dayLabel || 'Lundi');
  const [sport, setSport] = useState(() => initialSport(program, sports));
  const [exercises, setExercises] = useState<DraftExercise[]>(() =>
    program && program.exercises.length > 0 ? program.exercises.map(toDraft) : [emptyExercise()]
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sportOptions = [
    ...sports.map((s) => ({ id: s.id, name: s.name })),
    ...SPORT_CATALOG.filter((c) => !sports.some((s) => s.id === c.id)).map((c) => ({ id: c.id, name: c.name })),
  ];

  const update = (id: string, patch: Partial<DraftExercise>) =>
    setExercises((list) => list.map((e) => (e.id === id ? { ...e, ...patch } : e)));

  const move = (idx: number, dir: -1 | 1) =>
    setExercises((list) => {
      const next = [...list];
      const j = idx + dir;
      if (j < 0 || j >= next.length) return list;
      [next[idx], next[j]] = [next[j], next[idx]];
      return next;
    });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const filled = exercises.filter((ex) => ex.name.trim());
    if (!name.trim()) {
      setError('Donne un nom à ta séance.');
      return;
    }
    if (filled.length === 0) {
      setError('Ajoute au moins un exercice.');
      return;
    }
    const result: ProgramExercise[] = filled.slice(0, 25).map((ex) => {
      const info = getExerciseMuscleInfo(ex.name);
      const mode = ex.mode;
      const modeInfo = MODES.find((m) => m.id === mode)!;
      const out: ProgramExercise = {
        ...(ex.base || {}),
        id: ex.id,
        name: ex.name.trim().slice(0, 80),
        mode,
        sport,
        targetSets: Math.min(10, Math.max(1, Math.round(Number(ex.sets) || 3))),
        targetReps: (ex.target.trim() || modeInfo.placeholder).slice(0, 20),
        defaultWeightKg:
          mode === 'weight' || mode === 'bodyweight' ? Math.min(500, Math.max(0, Number(ex.weight) || 0)) : 0,
        restSeconds: Math.min(600, Math.max(0, Math.round(Number(ex.rest) || 90))),
        notes: ex.notes.trim().slice(0, 200),
      };
      if (!ex.base || ex.base.name !== out.name) {
        // Nouveau nom : on recalcule les muscles (utilisés pour le volume par muscle)
        out.muscleGroups = info.primaryLabels;
        out.muscles = mode === 'weight' || mode === 'bodyweight' ? info.primary : [];
        // Les conseils du coach concernaient l'ancien exercice
        delete out.alternatives;
        delete out.progression;
        delete out.tempo;
        delete out.rir;
      }
      // Firestore refuse les valeurs undefined
      for (const k of Object.keys(out) as Array<keyof ProgramExercise>) {
        if (out[k] === undefined) delete out[k];
      }
      return out;
    });
    setSaving(true);
    setError(null);
    try {
      await onSave({ name, subtitle, dayLabel, exercises: result });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Enregistrement impossible.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-4"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-2xl glass-strong p-5 sm:p-6 space-y-4 animate-fade-up"
      >
        <div className="flex items-center justify-between">
          <h3 className="font-display text-lg font-semibold text-white">
            {program ? 'Modifier la séance' : 'Nouvelle séance'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center text-[#878787] hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <label className="col-span-2 space-y-1">
            <span className={labelCls}>Nom de la séance</span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex : Haut du corps, Fractionné, Chorégraphie…"
              maxLength={80}
              className={fieldCls}
            />
          </label>
          <label className="space-y-1">
            <span className={labelCls}>Jour</span>
            <select value={DAYS.includes(dayLabel) ? dayLabel : 'Libre'} onChange={(e) => setDayLabel(e.target.value)} className={fieldCls}>
              {DAYS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className={labelCls}>Sport</span>
            <select value={sport} onChange={(e) => setSport(e.target.value)} className={fieldCls}>
              {sportOptions.map((s) => (
                <option key={s.id} value={s.id}>
                  {sportEmoji(s.id)} {s.name}
                </option>
              ))}
            </select>
          </label>
          <label className="col-span-2 space-y-1">
            <span className={labelCls}>Description (optionnel)</span>
            <input
              type="text"
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              placeholder="Ex : Pectoraux · Épaules · Triceps"
              maxLength={120}
              className={fieldCls}
            />
          </label>
        </div>

        <div className="space-y-2.5">
          <span className="text-xs font-semibold text-white">Exercices</span>
          {exercises.map((ex, idx) => {
            const modeInfo = MODES.find((m) => m.id === ex.mode)!;
            const showWeight = ex.mode === 'weight' || ex.mode === 'bodyweight';
            return (
              <div key={ex.id} className="rounded-xl bg-white/[0.04] border border-white/[0.07] p-3 space-y-2.5">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs text-[#878787] w-5 tabular-nums">{idx + 1}.</span>
                  <input
                    type="text"
                    value={ex.name}
                    onChange={(e) => update(ex.id, { name: e.target.value })}
                    placeholder="Nom de l’exercice"
                    maxLength={80}
                    className={`${fieldCls} flex-1 min-w-0`}
                  />
                  <button
                    type="button"
                    onClick={() => move(idx, -1)}
                    disabled={idx === 0}
                    aria-label="Monter"
                    className="h-9 w-8 flex items-center justify-center text-[#878787] hover:text-white disabled:opacity-30"
                  >
                    <ChevronUp className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => move(idx, 1)}
                    disabled={idx === exercises.length - 1}
                    aria-label="Descendre"
                    className="h-9 w-8 flex items-center justify-center text-[#878787] hover:text-white disabled:opacity-30"
                  >
                    <ChevronDown className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setExercises((list) => list.filter((e) => e.id !== ex.id))}
                    aria-label="Supprimer l’exercice"
                    className="h-9 w-8 flex items-center justify-center text-[#878787] hover:text-white"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                <div className="flex flex-wrap gap-1">
                  {MODES.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => update(ex.id, { mode: m.id })}
                      className={`px-2.5 min-h-[30px] rounded-lg text-[11px] font-semibold transition-colors ${
                        ex.mode === m.id ? 'bg-[#2e2e2e] text-white' : 'text-[#878787] hover:text-white'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
                <div className={`grid gap-2 ${showWeight ? 'grid-cols-4' : 'grid-cols-3'}`}>
                  <label className="space-y-1">
                    <span className={labelCls}>Séries</span>
                    <input
                      type="number"
                      inputMode="numeric"
                      min="1"
                      max="10"
                      value={ex.sets}
                      onChange={(e) => update(ex.id, { sets: e.target.value })}
                      className={fieldCls}
                    />
                  </label>
                  <label className="space-y-1">
                    <span className={labelCls}>{modeInfo.target}</span>
                    <input
                      type="text"
                      value={ex.target}
                      onChange={(e) => update(ex.id, { target: e.target.value })}
                      placeholder={modeInfo.placeholder}
                      maxLength={20}
                      className={fieldCls}
                    />
                  </label>
                  {showWeight && (
                    <label className="space-y-1">
                      <span className={labelCls}>{ex.mode === 'bodyweight' ? 'Lest kg' : 'Charge kg'}</span>
                      <input
                        type="number"
                        inputMode="decimal"
                        min="0"
                        step="0.5"
                        value={ex.weight}
                        onChange={(e) => update(ex.id, { weight: e.target.value })}
                        placeholder="0"
                        className={fieldCls}
                      />
                    </label>
                  )}
                  <label className="space-y-1">
                    <span className={labelCls}>Repos (s)</span>
                    <input
                      type="number"
                      inputMode="numeric"
                      min="0"
                      step="15"
                      value={ex.rest}
                      onChange={(e) => update(ex.id, { rest: e.target.value })}
                      className={fieldCls}
                    />
                  </label>
                </div>
                <input
                  type="text"
                  value={ex.notes}
                  onChange={(e) => update(ex.id, { notes: e.target.value })}
                  placeholder="Note (optionnel) : consigne, variante…"
                  maxLength={200}
                  className={`${fieldCls} h-9 text-xs`}
                />
              </div>
            );
          })}
          {exercises.length < 25 && (
            <button
              type="button"
              onClick={() => setExercises((list) => [...list, emptyExercise(list[list.length - 1]?.mode)])}
              className="w-full min-h-[42px] rounded-xl border border-dashed border-white/15 text-xs font-medium text-[#a1a1a1] hover:text-white hover:border-white/30 flex items-center justify-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" /> Ajouter un exercice
            </button>
          )}
        </div>

        {error && (
          <p className="text-xs text-red-300 bg-red-500/10 border border-red-500/20 rounded-xl px-3 py-2">{error}</p>
        )}

        <button
          type="submit"
          disabled={saving}
          className="w-full min-h-[48px] rounded-xl bg-white text-black text-sm font-semibold disabled:opacity-50"
        >
          {saving ? 'Enregistrement…' : program ? 'Enregistrer les modifications' : 'Créer la séance'}
        </button>
      </form>
    </div>
  );
};
