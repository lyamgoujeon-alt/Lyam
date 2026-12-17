import React, { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Loader2 } from 'lucide-react';
import { SportsEditor } from './SportsEditor';
import { DaysPicker } from './DaysPicker';
import { trackedSessionsPerWeek } from '../lib/sports';
import { useLifeTrader } from '../context/LifeTraderContext';
import { computePersonalizedTargets } from '../lib/programGenerator';
import { loadCoachNote } from '../lib/coach';
import { BrandLogo } from './BrandLogo';
import type { FitnessLevel, PrimaryGoal, SportEntry } from '../types';

const GOAL_OPTIONS: Array<{ id: PrimaryGoal; title: string; subtitle: string }> = [
  { id: 'muscle_gain', title: 'Prise de muscle', subtitle: 'Hypertrophie & surplus contrôlé' },
  { id: 'fat_loss', title: 'Perte de poids', subtitle: 'Déficit calorique & maintien musculaire' },
  { id: 'strength', title: 'Force maximale', subtitle: 'Charges lourdes & progression linéaire' },
  { id: 'endurance', title: 'Endurance', subtitle: 'Capacité métabolique & séries longues' },
  { id: 'fitness', title: 'Remise en forme', subtitle: 'Énergie globale & régularité' },
  { id: 'maintenance', title: 'Maintien', subtitle: 'Stabilité corporelle & performance' },
];

type EquipmentMode = 'gym' | 'home' | 'bodyweight';

const HOME_EQUIPMENT_ITEMS = [
  'Haltères',
  'Banc de musculation',
  'Barre droite + disques',
  'Rack / Cage à squat',
  'Barre de traction',
  'Barres parallèles / Dips',
  'Élastiques',
  'Kettlebells',
  'Poulie maison',
  'Anneaux / TRX',
];

const LIMITATION_TAGS = ['Aucune', 'Épaules', 'Bas du dos', 'Genoux', 'Poignets'];

function parseInitialEquipment(raw?: string): {
  mode: EquipmentMode;
  items: string[];
  custom: string;
} {
  const value = (raw || '').trim();
  const lower = value.toLowerCase();

  if (!value || lower.includes('salle complète') || lower.includes('salle complete')) {
    return { mode: 'gym', items: ['Haltères', 'Banc de musculation'], custom: '' };
  }
  if (lower.startsWith('poids du corps') && !lower.includes('maison')) {
    return { mode: 'bodyweight', items: [], custom: '' };
  }
  if (lower === 'haltères & banc') {
    return { mode: 'home', items: ['Haltères', 'Banc de musculation'], custom: '' };
  }
  if (lower.includes('home gym')) {
    return {
      mode: 'home',
      items: ['Barre droite + disques', 'Rack / Cage à squat', 'Banc de musculation'],
      custom: '',
    };
  }

  const cleaned = value.replace(/^maison\s*:\s*/i, '');
  const parts = cleaned
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const matched = parts.filter((p) => HOME_EQUIPMENT_ITEMS.includes(p));
  const extra = parts.filter((p) => !HOME_EQUIPMENT_ITEMS.includes(p)).join(', ');

  return {
    mode: 'home',
    items: matched.length > 0 ? matched : extra ? [] : ['Haltères'],
    custom: extra,
  };
}

const TOTAL_STEPS = 4;

export const OnboardingView: React.FC = () => {
  const { user, profile, programs, completeOnboarding, setShowOnboardingOverride } = useLifeTrader();
  const hasProgram = programs.length > 0;
  const [coachNote, setCoachNote] = useState(() => (user ? loadCoachNote(user.uid) : ''));
  const [programMode, setProgramMode] = useState<'ai' | 'manual' | 'keep'>(
    profile?.onboardingCompleted && programs.length > 0 ? 'keep' : 'ai'
  );

  const initialEq = useMemo(() => parseInitialEquipment(profile?.equipment), [profile?.equipment]);

  const [step, setStep] = useState(1);
  const [firstName, setFirstName] = useState(profile?.firstName || '');
  const [age, setAge] = useState(String(profile?.age || 26));
  const [weightKg, setWeightKg] = useState(String(profile?.weightKg || 75));
  const [heightCm, setHeightCm] = useState(String(profile?.heightCm || 178));
  const [level, setLevel] = useState<FitnessLevel>(profile?.level || 'intermediate');
  const [primaryGoal, setPrimaryGoal] = useState<PrimaryGoal>(profile?.primaryGoal || 'muscle_gain');
  const [sessionsPerWeek, setSessionsPerWeek] = useState(profile?.sessionsPerWeek || 4);
  const [sessionDurationMin, setSessionDurationMin] = useState(profile?.sessionDurationMin || 60);
  const [sports, setSports] = useState<SportEntry[]>(() =>
    profile?.sports && profile.sports.length > 0
      ? profile.sports
      : [
          {
            id: 'musculation',
            name: 'Musculation',
            tracked: true,
            sessionsPerWeek: profile?.sessionsPerWeek || 4,
            level: profile?.level || 'intermediate',
            goal: '',
          },
        ]
  );
  const [trainingDays, setTrainingDays] = useState<number[]>(profile?.trainingDays || []);
  const hasTrackedSports = sports.some((s) => s.tracked);
  const effectiveSessions = trackedSessionsPerWeek(sports, sessionsPerWeek);

  const [equipmentMode, setEquipmentMode] = useState<EquipmentMode>(initialEq.mode);
  const [homeItems, setHomeItems] = useState<string[]>(initialEq.items);
  const [customEquipment, setCustomEquipment] = useState(initialEq.custom);

  const existingLimitationParts = useMemo(
    () =>
      (profile?.limitations || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    [profile?.limitations]
  );
  const [selectedLimits, setSelectedLimits] = useState<string[]>(() => {
    const matched = existingLimitationParts.filter((p) => LIMITATION_TAGS.includes(p));
    return matched.length > 0 ? matched : existingLimitationParts.length > 0 ? [] : ['Aucune'];
  });
  const [customLimitation, setCustomLimitation] = useState(() =>
    existingLimitationParts.filter((p) => !LIMITATION_TAGS.includes(p)).join(', ')
  );
  const [submitting, setSubmitting] = useState(false);

  const resolvedEquipment = useMemo(() => {
    if (equipmentMode === 'gym') return 'Salle complète';
    if (equipmentMode === 'bodyweight') return 'Poids du corps uniquement';
    const items = [...homeItems];
    if (customEquipment.trim()) items.push(customEquipment.trim());
    if (items.length === 0) return 'Maison : Poids du corps';
    return `Maison : ${items.join(', ')}`.slice(0, 240);
  }, [equipmentMode, homeItems, customEquipment]);

  const combinedLimitations = useMemo(() => {
    const tags = selectedLimits.filter((t) => t !== 'Aucune');
    if (customLimitation.trim()) tags.push(customLimitation.trim());
    return tags.join(', ');
  }, [selectedLimits, customLimitation]);

  const previewTargets = useMemo(
    () =>
      computePersonalizedTargets({
        firstName: firstName || 'Athlète',
        age: Number(age) || 26,
        weightKg: Number(weightKg) || 75,
        heightCm: Number(heightCm) || 178,
        level,
        primaryGoal,
        sessionsPerWeek: effectiveSessions,
        sessionDurationMin,
        equipment: resolvedEquipment,
        limitations: combinedLimitations,
      }),
    [
      firstName,
      age,
      weightKg,
      heightCm,
      level,
      primaryGoal,
      effectiveSessions,
      sessionDurationMin,
      resolvedEquipment,
      combinedLimitations,
    ]
  );

  const toggleHomeItem = (item: string) => {
    setHomeItems((prev) =>
      prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item]
    );
  };

  const toggleLimitation = (tag: string) => {
    if (tag === 'Aucune') {
      setSelectedLimits(['Aucune']);
      return;
    }
    setSelectedLimits((prev) => {
      const cleaned = prev.filter((t) => t !== 'Aucune');
      if (cleaned.includes(tag)) {
        const next = cleaned.filter((t) => t !== tag);
        return next.length === 0 ? ['Aucune'] : next;
      }
      return [...cleaned, tag];
    });
  };

  const handleFinish = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      await completeOnboarding({
        firstName: firstName.trim() || 'Athlète',
        age: Number(age) || 26,
        weightKg: Number(weightKg) || 75,
        heightCm: Number(heightCm) || 178,
        level,
        primaryGoal,
        sessionsPerWeek: effectiveSessions,
        sessionDurationMin,
        equipment: resolvedEquipment,
        limitations: combinedLimitations,
        sports,
        trainingDays,
      }, programMode, programMode === 'ai' ? coachNote : undefined);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[100dvh] text-white pt-safe pb-safe">
      <div className="min-h-[100dvh] flex flex-col justify-between px-5 py-6 max-w-xl mx-auto">
        {/* Header & Progress */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <BrandLogo size={24} />
              <span className="font-display text-lg font-bold tracking-tight text-white">
                Sport Tracker
              </span>
            </div>
            <div className="flex items-center gap-3">
              <span className="font-mono-num text-xs text-[#878787]">Étape {step} / {TOTAL_STEPS}</span>
              {profile?.onboardingCompleted && (
                <button
                  type="button"
                  onClick={() => setShowOnboardingOverride(false)}
                  className="text-xs text-[#A1A1AA] hover:text-white underline underline-offset-4"
                >
                  Fermer
                </button>
              )}
            </div>
          </div>
          <div className="h-1 w-full rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full bg-white transition-all duration-200"
              style={{ width: `${Math.round((step / TOTAL_STEPS) * 100)}%` }}
            />
          </div>
        </div>

        {/* Step Content */}
        <main className="my-auto py-8 space-y-6">
          {step === 1 && (
            <div className="space-y-6">
              <div className="space-y-1.5">
                <h1 className="font-display text-3xl font-bold tracking-tight text-white">
                  Profil athlétique
                </h1>
                <p className="text-sm text-[#878787]">
                  Ces paramètres servent à calculer vos besoins énergétiques et votre charge de départ.
                </p>
              </div>

              <div className="rounded-2xl glass p-5 space-y-4">
                <label className="block space-y-1.5">
                  <span className="text-xs text-[#878787]">Prénom</span>
                  <input
                    type="text"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="Votre prénom"
                    maxLength={60}
                    className="w-full h-11 px-3 rounded-xl bg-white/[0.06] border border-white/10 text-sm text-white placeholder-[#878787] focus:outline-none focus:border-white"
                  />
                </label>

                <div className="grid grid-cols-3 gap-3">
                  <label className="space-y-1.5">
                    <span className="text-xs text-[#878787]">Âge</span>
                    <input
                      type="number"
                      min="12"
                      max="100"
                      value={age}
                      onChange={(e) => setAge(e.target.value)}
                      className="w-full h-11 px-3 rounded-xl bg-white/[0.06] border border-white/10 text-center font-mono-num text-base font-bold text-white focus:outline-none focus:border-white"
                    />
                  </label>
                  <label className="space-y-1.5">
                    <span className="text-xs text-[#878787]">Poids (kg)</span>
                    <input
                      type="number"
                      step="0.5"
                      min="30"
                      max="300"
                      value={weightKg}
                      onChange={(e) => setWeightKg(e.target.value)}
                      className="w-full h-11 px-3 rounded-xl bg-white/[0.06] border border-white/10 text-center font-mono-num text-base font-bold text-white focus:outline-none focus:border-white"
                    />
                  </label>
                  <label className="space-y-1.5">
                    <span className="text-xs text-[#878787]">Taille (cm)</span>
                    <input
                      type="number"
                      min="120"
                      max="230"
                      value={heightCm}
                      onChange={(e) => setHeightCm(e.target.value)}
                      className="w-full h-11 px-3 rounded-xl bg-white/[0.06] border border-white/10 text-center font-mono-num text-base font-bold text-white focus:outline-none focus:border-white"
                    />
                  </label>
                </div>

                <div className="space-y-2 pt-1">
                  <span className="text-xs text-[#878787] block">Niveau sportif</span>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'beginner', label: 'Débutant' },
                        { id: 'intermediate', label: 'Intermédiaire' },
                        { id: 'advanced', label: 'Avancé' },
                      ] as const
                    ).map((lvl) => (
                      <button
                        key={lvl.id}
                        type="button"
                        onClick={() => setLevel(lvl.id)}
                        className={`min-h-[44px] rounded-xl border text-xs font-semibold transition-colors ${
                          level === lvl.id
                            ? 'bg-white text-black border-white'
                            : 'bg-white/[0.06] text-[#A1A1AA] border-white/10 hover:text-white'
                        }`}
                      >
                        {lvl.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-6">
              <div className="space-y-1.5">
                <h1 className="font-display text-3xl font-bold tracking-tight text-white">
                  Objectif principal
                </h1>
                <p className="text-sm text-[#878787]">
                  Sport Tracker ajuste vos cibles nutritionnelles et votre plage de répétitions.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {GOAL_OPTIONS.map((opt) => {
                  const active = primaryGoal === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setPrimaryGoal(opt.id)}
                      className={`p-4 rounded-2xl border text-left transition-colors flex items-start justify-between gap-3 ${
                        active
                          ? 'bg-white text-black border-white'
                          : 'bg-white/[0.04] text-white border-white/[0.07] hover:border-white/20'
                      }`}
                    >
                      <div>
                        <p className="font-display text-base font-bold">{opt.title}</p>
                        <p className={`text-xs mt-0.5 ${active ? 'text-black/70' : 'text-[#878787]'}`}>
                          {opt.subtitle}
                        </p>
                      </div>
                      {active && <Check className="w-4 h-4 shrink-0 mt-0.5" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-6">
              <div className="space-y-1.5">
                <h1 className="font-display text-3xl font-bold tracking-tight text-white">Tes sports</h1>
                <p className="text-sm text-[#878787]">
                  Sélectionne tout ce que tu pratiques. Pour chaque sport, choisis si tu veux l’assistance du coach IA
                  (programme et progression) ou si tu le gères toi-même : dans ce cas, le coach n’y touche pas et en
                  tient seulement compte pour doser ta fatigue.
                </p>
              </div>
              <SportsEditor value={sports} onChange={setSports} defaultLevel={level} />
            </div>
          )}

          {step === 4 && (
            <div className="space-y-6">
              <div className="space-y-1.5">
                <h1 className="font-display text-3xl font-bold tracking-tight text-white">
                  Disponibilités &amp; Matériel
                </h1>
                <p className="text-sm text-[#878787]">
                  Le coach IA construit ton programme selon ton matériel exact, tes sports et tes articulations.
                </p>
              </div>

              <div className="rounded-2xl glass p-5 space-y-5">
                {hasTrackedSports ? (
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#878787]">Séances suivies par semaine</span>
                    <span className="font-mono-num text-white font-bold">
                      {effectiveSessions} (d’après tes sports)
                    </span>
                  </div>
                ) : (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#878787]">Séances par semaine</span>
                    <span className="font-mono-num text-white font-bold">
                      {sessionsPerWeek} séances
                    </span>
                  </div>
                  <div className="grid grid-cols-5 gap-2">
                    {[2, 3, 4, 5, 6].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setSessionsPerWeek(n)}
                        className={`min-h-[44px] rounded-xl border font-mono-num text-sm font-bold transition-colors ${
                          sessionsPerWeek === n
                            ? 'bg-white text-black border-white'
                            : 'bg-white/[0.06] text-[#A1A1AA] border-white/10'
                        }`}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                </div>
                )}

                <div className="space-y-2">
                  <span className="text-xs text-[#878787] block">Jours où tu peux t’entraîner</span>
                  <DaysPicker value={trainingDays} onChange={setTrainingDays} sessionsPerWeek={effectiveSessions} />
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#878787]">Durée moyenne par séance</span>
                    <span className="font-mono-num text-white font-bold">
                      {sessionDurationMin} min
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    {[30, 45, 60, 75].map((min) => (
                      <button
                        key={min}
                        type="button"
                        onClick={() => setSessionDurationMin(min)}
                        className={`min-h-[42px] rounded-xl border font-mono-num text-xs font-semibold transition-colors ${
                          sessionDurationMin === min
                            ? 'bg-white text-black border-white'
                            : 'bg-white/[0.06] text-[#A1A1AA] border-white/10'
                        }`}
                      >
                        {min} min
                      </button>
                    ))}
                  </div>
                </div>

                {/* Lieu & Matériel précis */}
                <div className="space-y-3">
                  <span className="text-xs text-[#878787] block">Lieu &amp; matériel disponible</span>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'gym', label: 'Salle complète' },
                        { id: 'home', label: 'À la maison' },
                        { id: 'bodyweight', label: 'Poids du corps' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setEquipmentMode(opt.id)}
                        className={`min-h-[42px] px-2 rounded-xl border text-xs font-semibold transition-colors ${
                          equipmentMode === opt.id
                            ? 'bg-white text-black border-white'
                            : 'bg-white/[0.06] text-[#A1A1AA] border-white/10'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  {equipmentMode === 'home' && (
                    <div className="p-3.5 rounded-xl bg-white/[0.06] border border-white/10 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-medium text-white">
                          Sélectionnez votre matériel à la maison
                        </span>
                        <span className="text-[11px] font-mono-num text-[#878787]">
                          {homeItems.length} sélectionné(s)
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        {HOME_EQUIPMENT_ITEMS.map((item) => {
                          const active = homeItems.includes(item);
                          return (
                            <button
                              key={item}
                              type="button"
                              onClick={() => toggleHomeItem(item)}
                              className={`min-h-[38px] px-2.5 py-1.5 rounded-lg border text-left text-[11px] font-medium flex items-center justify-between gap-1.5 transition-colors ${
                                active
                                  ? 'bg-white text-black border-white'
                                  : 'bg-black/40 text-[#A1A1AA] border-white/10 hover:text-white'
                              }`}
                            >
                              <span className="truncate">{item}</span>
                              {active && <Check className="w-3 h-3 shrink-0" />}
                            </button>
                          );
                        })}
                      </div>

                      <input
                        type="text"
                        value={customEquipment}
                        onChange={(e) => setCustomEquipment(e.target.value)}
                        placeholder="Autre matériel (ex: gilet lesté, barre EZ)..."
                        maxLength={80}
                        className="w-full h-10 px-3 rounded-lg bg-black/40 border border-white/10 text-xs text-white placeholder-[#878787] focus:outline-none focus:border-white"
                      />
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <span className="text-xs text-[#878787] block">Douleurs ou limitations</span>
                  <div className="flex flex-wrap gap-2">
                    {LIMITATION_TAGS.map((tag) => {
                      const active = selectedLimits.includes(tag);
                      return (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => toggleLimitation(tag)}
                          className={`min-h-[38px] px-3 rounded-xl border text-xs font-medium transition-colors ${
                            active
                              ? 'bg-white text-black border-white'
                              : 'bg-white/[0.06] text-[#A1A1AA] border-white/10'
                          }`}
                        >
                          {tag}
                        </button>
                      );
                    })}
                  </div>
                  <input
                    type="text"
                    value={customLimitation}
                    onChange={(e) => setCustomLimitation(e.target.value)}
                    placeholder="Précision éventuelle (ex: tendinite coude)..."
                    maxLength={120}
                    className="w-full h-10 px-3 rounded-xl bg-white/[0.06] border border-white/10 text-xs text-white placeholder-[#878787] focus:outline-none focus:border-white"
                  />
                </div>

                {/* Choix du programme */}
                <div className="space-y-2 pt-3 border-t border-white/[0.07]">
                  <span className="text-xs text-[#878787] block">Ton programme d’entraînement</span>
                  {(
                    [
                      {
                        id: 'ai' as const,
                        title: 'Le coach IA le crée pour moi',
                        desc: 'Programme adapté à tes sports, ton matériel et tes douleurs.',
                      },
                      {
                        id: 'manual' as const,
                        title: 'Je crée mon propre programme',
                        desc: 'Tu saisis toi-même tes séances et tes exercices, sans IA.',
                      },
                      ...(hasProgram
                        ? [
                            {
                              id: 'keep' as const,
                              title: 'Garder mon programme actuel',
                              desc: 'Met à jour ton profil sans toucher à tes séances.',
                            },
                          ]
                        : []),
                    ]
                  ).map((opt) => {
                    const active = programMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setProgramMode(opt.id)}
                        className={`w-full p-3.5 rounded-xl border text-left transition-colors flex items-start justify-between gap-3 ${
                          active ? 'bg-white text-black border-white' : 'bg-white/[0.04] text-white border-white/10'
                        }`}
                      >
                        <span>
                          <span className="text-sm font-semibold block">{opt.title}</span>
                          <span className={`text-[11px] ${active ? 'text-black/70' : 'text-[#878787]'}`}>{opt.desc}</span>
                        </span>
                        {active && <Check className="w-4 h-4 shrink-0 mt-0.5" />}
                      </button>
                    );
                  })}
                  {programMode === 'ai' && (
                    <div className="space-y-1.5 pt-1">
                      <span className="text-xs text-[#878787] block">Une demande particulière pour le coach ? (optionnel)</span>
                      <textarea
                        value={coachNote}
                        onChange={(e) => setCoachNote(e.target.value)}
                        maxLength={1000}
                        rows={4}
                        placeholder="Ex : pas de charge sur les jambes à cause des genoux, bien travailler les abdos et le bas du dos, course le mardi avec les jambes…"
                        className="w-full px-3 py-2 rounded-xl bg-white/[0.06] border border-white/10 text-xs text-white placeholder-[#878787] focus:outline-none focus:border-white resize-y"
                      />
                      <p className="text-[11px] text-[#878787]">
                        Plus tu es précis, meilleur sera le programme. Cette demande est gardée pour les prochaines générations.
                      </p>
                    </div>
                  )}
                  {hasProgram && programMode === 'ai' && (
                    <p className="text-[11px] text-amber-200/80">
                      Ton programme actuel sera remplacé si le coach réussit (sinon il est conservé).
                    </p>
                  )}
                  {hasProgram && programMode === 'manual' && (
                    <p className="text-[11px] text-amber-200/80">Ton programme actuel sera remplacé.</p>
                  )}
                </div>

                {/* Target Preview */}
                <div className="pt-3 border-t border-white/[0.07] flex items-center justify-between text-xs gap-2">
                  <span className="text-[#878787] shrink-0">Plan calculé</span>
                  <span className="font-mono-num text-white font-semibold truncate">
                    {previewTargets.calorieTarget} kcal · {previewTargets.proteinTarget}g P ·{' '}
                    {(previewTargets.waterTargetMl / 1000).toFixed(2)} L
                  </span>
                </div>
              </div>
            </div>
          )}
        </main>

        {/* Footer Navigation */}
        <div className="flex items-center justify-between gap-3 pt-4">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => s - 1)}
              className="min-h-[48px] px-4 rounded-xl border border-white/10 bg-white/[0.04] text-sm font-medium text-white flex items-center gap-2"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Retour</span>
            </button>
          ) : (
            <div />
          )}

          {step < TOTAL_STEPS ? (
            <button
              type="button"
              onClick={() => setStep((s) => s + 1)}
              className="min-h-[48px] px-6 rounded-xl bg-white text-black text-sm font-semibold flex items-center gap-2 active:scale-[0.98] transition-transform"
            >
              <span>Continuer</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              disabled={submitting}
              onClick={handleFinish}
              className="min-h-[48px] px-6 rounded-xl bg-white text-black text-sm font-semibold flex items-center gap-2 active:scale-[0.98] transition-transform disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{programMode === 'ai' ? 'Le coach prépare ton programme…' : 'Enregistrement…'}</span>
                </>
              ) : (
                <>
                  <span>
                    {programMode === 'ai' ? 'Générer mon programme' : programMode === 'manual' ? 'Créer mes séances' : 'Enregistrer'}
                  </span>
                  <Check className="w-4 h-4" />
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
