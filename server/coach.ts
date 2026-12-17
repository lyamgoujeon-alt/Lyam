/**
 * Coach sportif propulsé par Claude (Anthropic).
 *
 * - generateProgram : construit un vrai bloc d'entraînement périodisé (split, volume
 *   par muscle, RIR, surcharge progressive, deload) à partir du profil et de l'historique.
 * - adaptSession : quand l'utilisateur ne peut pas faire la séance prévue, propose une
 *   séance alternative compatible avec la raison donnée, en gardant la semaine équilibrée.
 *
 * La clé ANTHROPIC_API_KEY doit être définie dans les Secrets d'AI Studio.
 */
import Anthropic from '@anthropic-ai/sdk';

export const MUSCLE_IDS = [
  'chest',
  'front_delts',
  'rear_delts',
  'traps',
  'lats',
  'mid_back',
  'lower_back',
  'biceps',
  'triceps',
  'forearms',
  'abs',
  'quads',
  'glutes',
  'hamstrings',
  'calves',
] as const;
export type MuscleKey = (typeof MUSCLE_IDS)[number];

export const EXERCISE_MODES = ['weight', 'bodyweight', 'time', 'distance'] as const;
export type ExerciseModeKey = (typeof EXERCISE_MODES)[number];

const MODEL = 'claude-opus-5-5';

let client: Anthropic | null = null;
export function getClaude(): Anthropic | null {
  if (!process.env.ANTHROPIC_API_KEY) return null;
  if (!client) client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  return client;
}

export class CoachUnavailableError extends Error {}

async function callClaudeJSON<T>(params: {
  system: string;
  prompt: string;
  schema: Record<string, unknown>;
  effort: 'low' | 'medium' | 'high';
}): Promise<T> {
  const claude = getClaude();
  if (!claude) {
    throw new CoachUnavailableError(
      'Coach IA non configuré : ajoute ta clé ANTHROPIC_API_KEY dans les Secrets d’AI Studio.'
    );
  }

  const stream = claude.beta.messages.stream({
    model: MODEL,
    max_tokens: 32000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: {
      effort: params.effort,
      format: { type: 'json_schema', schema: params.schema },
    },
    system: params.system,
    messages: [{ role: 'user', content: params.prompt }],
  });
  const response = await stream.finalMessage();

  if (response.stop_reason === 'refusal') {
    throw new Error('Le coach IA a refusé cette demande. Reformule la raison et réessaie.');
  }
  if (response.stop_reason === 'max_tokens') {
    throw new Error('Réponse du coach IA incomplète. Réessaie.');
  }

  const text = response.content
    .map((block) => (block.type === 'text' ? block.text : ''))
    .join('')
    .trim();
  if (!text) throw new Error('Réponse vide du coach IA.');
  return JSON.parse(text) as T;
}

/* ------------------------------------------------------------------ */
/* Schémas                                                             */
/* ------------------------------------------------------------------ */

const exerciseSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    name: { type: 'string', description: 'Nom standard de l’exercice ou du bloc (ex : "Fractionné 6×400 m", "Négatives de muscle-up").' },
    mode: {
      type: 'string',
      enum: [...EXERCISE_MODES],
      description:
        'Comment l’athlète note ses séries : weight = charge × reps ; bodyweight = reps au poids du corps (lest possible) ; time = durée en secondes (gainage, hold, round, bloc de danse) ; distance = km + temps (course, vélo, natation).',
    },
    muscles: {
      type: 'array',
      description: 'Muscles PRINCIPALEMENT sollicités (1 à 3), utilisés pour compter le volume hebdomadaire.',
      items: { type: 'string', enum: [...MUSCLE_IDS] },
    },
    sets: { type: 'integer', description: 'Séries de travail (hors échauffement), 1 à 5.' },
    reps: {
      type: 'string',
      description: 'Cible par série : reps ("6-8"), durée ("30-45 s", "3 min"), distance ("400 m", "5 km") selon le mode.',
    },
    rir: {
      type: 'string',
      description: 'Intensité : RIR pour la force ("2-3"), sinon allure / RPE / zone (ex "RPE 7", "allure 5:30/km", "Z2").',
    },
    restSeconds: { type: 'integer', description: 'Repos entre séries en secondes.' },
    startWeightKg: { type: 'number', description: 'Charge de départ conseillée en kg (0 si poids du corps).' },
    tempo: { type: 'string', description: 'Tempo, ex "3-1-1-0" ou "contrôlé".' },
    notes: { type: 'string', description: 'Consigne technique clé en une phrase.' },
    progression: {
      type: 'string',
      description: 'Règle de progression concrète pour cet exercice sur le bloc.',
    },
    alternatives: {
      type: 'array',
      description: '2 remplaçants possibles respectant le matériel et les limitations.',
      items: { type: 'string' },
    },
  },
  required: [
    'name',
    'mode',
    'muscles',
    'sets',
    'reps',
    'rir',
    'restSeconds',
    'startWeightKg',
    'tempo',
    'notes',
    'progression',
    'alternatives',
  ],
};

const programSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    splitName: { type: 'string', description: 'Nom du split, ex "Upper / Lower".' },
    rationale: {
      type: 'string',
      description: '3 phrases max : pourquoi ce split, cette fréquence et ce volume pour ce profil.',
    },
    blockPlan: {
      type: 'string',
      description:
        'Plan du bloc semaine par semaine en une ligne, ex "S1 RIR 3 · S2 RIR 2 · S3 RIR 1-2 · S4 RIR 1 · S5 RIR 0-1 · S6 deload".',
    },
    progressionRule: { type: 'string', description: 'Règle de surcharge progressive globale.' },
    sessions: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          name: { type: 'string', description: 'Nom court, ex "Upper A · Force", "Calisthenics · Tirage", "Course · Fractionné".' },
          sport: { type: 'string', description: 'Identifiant du sport de la séance (ex "musculation", "calisthenics", "running", "dance").' },
          focus: { type: 'string', description: 'Muscles ciblés séparés par " · ".' },
          dayLabel: { type: 'string', description: 'Jour conseillé, ex "Lundi".' },
          estimatedMinutes: { type: 'integer' },
          exercises: { type: 'array', items: exerciseSchema },
        },
        required: ['name', 'sport', 'focus', 'dayLabel', 'estimatedMinutes', 'exercises'],
      },
    },
  },
  required: ['splitName', 'rationale', 'blockPlan', 'progressionRule', 'sessions'],
};

const adaptedSessionSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    title: { type: 'string', description: 'Nom court de la séance alternative.' },
    sport: { type: 'string', description: 'Identifiant du sport de la séance alternative.' },
    focus: { type: 'string', description: 'Zones travaillées séparées par " · ".' },
    explanation: {
      type: 'string',
      description:
        '2 phrases max : pourquoi cette séance respecte la contrainte et garde la semaine équilibrée.',
    },
    estimatedMinutes: { type: 'integer' },
    weekAdjustment: {
      type: 'string',
      description:
        'Conseil pour la suite de la semaine (ex: décaler la séance Upper à jeudi), ou chaîne vide.',
    },
    exercises: { type: 'array', items: exerciseSchema },
  },
  required: ['title', 'sport', 'focus', 'explanation', 'estimatedMinutes', 'weekAdjustment', 'exercises'],
};

/* ------------------------------------------------------------------ */
/* Méthodologie partagée                                               */
/* ------------------------------------------------------------------ */

const COACH_SYSTEM = `Tu es un préparateur physique diplômé, multisport : musculation, calisthenics, course et sports d'endurance, sports collectifs, sports de combat, danse, escalade, mobilité. Tu écris en français, de façon claire et concrète.

Musculation — tu construis des programmes fondés sur les données scientifiques actuelles en hypertrophie et en force :
- Fréquence : chaque groupe musculaire travaillé 2 fois par semaine quand le nombre de séances le permet.
- Choix du split selon la fréquence : 2 séances = Full body A/B ; 3 = Full body A/B/C (ou Upper/Lower/Full pour avancé) ; 4 = Upper/Lower x2 ; 5 = Upper/Lower + Push/Pull/Legs ; 6 = Push/Pull/Legs x2.
- Volume hebdomadaire (séries dures par muscle principal) : débutant 8-12, intermédiaire 10-16, avancé 12-20. Les petits muscles (biceps, triceps, mollets, deltoïdes arrière) peuvent rester dans le bas de la fourchette car ils reçoivent du volume indirect. Abdominaux 6-10.
- Intensité : séries proches de l'échec, exprimées en RIR (répétitions en réserve). Polyarticulaires lourds à RIR 1-3, isolation à RIR 0-2.
- Ordre : polyarticulaire principal en premier (force, 4-8 reps), puis secondaires (8-12), puis isolation (10-20). Pas deux exercices très fatigants pour les lombaires dans la même séance.
- Repos : 2-3 min sur les polyarticulaires lourds, 60-90 s sur l'isolation.
- Équilibre : ratio tirage/poussée au moins 1:1, chaîne postérieure (ischios, fessiers) aussi travaillée que les quadriceps, deltoïdes arrière présents.
- Progression : double progression (monter les reps dans la fourchette, puis la charge de 2,5 kg pour le haut du corps, 5 kg pour le bas du corps) et RIR qui baisse au fil du bloc.
- Bloc de 6 semaines : S1 à S5 progressives, S6 deload (volume -40 %, RIR 3-4).
- Durée réaliste : environ 4 à 5 min par série de travail en comptant repos et installation. Respecte la durée de séance demandée.
- Objectif perte de poids : garder l'entraînement en force/hypertrophie (conserver le muscle) avec repos un peu plus courts ; pas de cardio déguisé en musculation.
- Objectif force : plus de séries à 3-6 reps sur les mouvements de base, repos plus longs.
- Objectif endurance / remise en forme : fourchettes 10-15 reps, circuits possibles en fin de séance.

Autres sports — même exigence de progression, adaptée à la discipline :
- Calisthenics : progressions de figures par paliers (ex : tractions → tractions explosives → négatives de muscle-up → muscle-up bandé → muscle-up ; tuck → advanced tuck → straddle → full front lever ; handstand contre le mur → kick-up → freestanding). Travail de skill en début de séance quand le système nerveux est frais (holds en secondes, mode time), puis force (reps, lest possible, mode bodyweight), puis conditionnement. Progression : allonger les holds, monter d'un palier quand la cible est tenue sur toutes les séries.
- Course / vélo / natation : polarisation ~80 % facile (Z1-Z2) / 20 % intense (seuil, VMA), une sortie longue par semaine, volume hebdo +10 % max par semaine, semaine allégée en fin de bloc. Mode distance pour les blocs continus, time pour les intervalles courts. Allures ou zones dans "rir".
- Danse : échauffement articulaire, technique et isolation, travail chorégraphique en blocs chronométrés (mode time), cardio spécifique, souplesse active et renforcement (gainage, chevilles, hanches). Progression : durée des blocs, vitesse/complexité, amplitude.
- Sports collectifs / raquette / combat : prépa physique spécifique (vitesse, explosivité, appuis, endurance intermittente, prévention des blessures typiques), rounds en mode time pour le combat.
- Escalade : force de doigts progressive et prudente, tirage, gainage, antagonistes.
- Yoga / mobilité : séquences en mode time, progression d'amplitude.

Plusieurs sports :
- Les sports "suivis" reçoivent des séances programmées par toi. Les sports "non suivis" sont pratiqués ailleurs (club, cours) : tu ne crées pas de séance pour eux mais tu tiens compte de leur fatigue (pas de grosse séance jambes la veille d'un match de foot ou d'une sortie longue, pas de séance de tirage lourd avant l'escalade, etc.).
- Répartis les séances dans la semaine pour gérer la fatigue entre sports et garder au moins un jour de repos complet.
- La musculation sert aussi de complément aux autres sports quand c'est utile (renforcement spécifique, prévention).
Règles absolues :
- N'utilise QUE le matériel disponible indiqué. À la maison sans matériel, poids du corps uniquement (startWeightKg = 0).
- Respecte les limitations et douleurs : n'inclus jamais un mouvement qui charge une zone blessée ; propose une alternative sûre et dis-le dans "notes".
- Charges de départ prudentes et réalistes pour le niveau et le poids de corps ; si l'historique donne des performances, base-toi dessus (charge de travail ≈ 75-85 % du meilleur effort récent sur la même fourchette).
- Noms d'exercices standards en français (ex : "Développé couché barre", "Rowing barre buste penché", "Squat barre", "Soulevé de terre roumain", "Tirage vertical prise large", "Élévations latérales haltères").
- Tu n'es pas médecin : en cas de douleur aiguë, recommande de consulter dans "notes" plutôt que d'entraîner la zone.`;

const GOAL_FR: Record<string, string> = {
  muscle_gain: 'prise de muscle (hypertrophie)',
  fat_loss: 'perte de gras en conservant le muscle',
  strength: 'force',
  endurance: 'endurance musculaire',
  fitness: 'remise en forme générale',
  maintenance: 'maintien',
};
const LEVEL_FR: Record<string, string> = {
  beginner: 'débutant (moins d’1 an de pratique régulière)',
  intermediate: 'intermédiaire (1 à 3 ans)',
  advanced: 'avancé (plus de 3 ans)',
};

export interface CoachProfile {
  age?: number;
  weightKg?: number;
  heightCm?: number;
  level?: string;
  primaryGoal?: string;
  sessionsPerWeek?: number;
  sessionDurationMin?: number;
  equipment?: string;
  limitations?: string;
  sports?: Array<{
    id?: string;
    name?: string;
    tracked?: boolean;
    sessionsPerWeek?: number;
    level?: string;
    goal?: string;
  }>;
}

export interface RecentWorkout {
  programName: string;
  dateKey: string;
  totalVolumeKg?: number;
  exercises: Array<{ name: string; maxWeightKg: number; bestReps: number; sets?: number }>;
}

export interface PlannedSession {
  name: string;
  subtitle?: string;
  dayLabel?: string;
  exercises: Array<{ name: string; targetSets?: number; targetReps?: string; muscleGroups?: string[] }>;
}

function str(v: unknown, max: number, fallback = ''): string {
  const s = String(v ?? '').trim();
  return (s || fallback).slice(0, max);
}
function clampInt(v: unknown, min: number, max: number, fallback: number): number {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function describeProfile(p: CoachProfile): string {
  return [
    `- Âge : ${clampInt(p.age, 10, 100, 26)} ans`,
    `- Poids : ${Number(p.weightKg) || 75} kg · Taille : ${clampInt(p.heightCm, 100, 250, 178)} cm`,
    `- Niveau : ${LEVEL_FR[String(p.level)] || LEVEL_FR.intermediate}`,
    `- Objectif : ${GOAL_FR[String(p.primaryGoal)] || GOAL_FR.muscle_gain}`,
    `- Séances par semaine : ${clampInt(p.sessionsPerWeek, 1, 7, 4)}`,
    `- Durée max par séance : ${clampInt(p.sessionDurationMin, 15, 180, 60)} min`,
    `- Matériel disponible : ${str(p.equipment, 240, 'Salle complète')}`,
    `- Limitations / douleurs : ${str(p.limitations, 240, 'aucune')}`,
    `- Sports pratiqués :\n${describeSports(p)}`,
  ].join('\n');
}

function describeSports(p: CoachProfile): string {
  const list = Array.isArray(p.sports) ? p.sports.slice(0, 12) : [];
  if (list.length === 0) return '  · musculation (suivie par le coach)';
  return list
    .map(
      (s) =>
        `  · ${str(s.name, 40, 'Sport')} [id: ${str(s.id, 40, 'custom')}] — ${s.tracked ? 'SUIVI par le coach' : 'non suivi (pratiqué ailleurs, à prendre en compte pour la fatigue)'}, ` +
        `${clampInt(s.sessionsPerWeek, 1, 7, 1)} fois/semaine, niveau ${LEVEL_FR[String(s.level)] || LEVEL_FR.intermediate}` +
        (s.goal ? `, objectif : "${str(s.goal, 160)}"` : '')
    )
    .join('\n');
}

function trackedSessionCount(p: CoachProfile): number {
  const tracked = (Array.isArray(p.sports) ? p.sports : []).filter((s) => s.tracked);
  if (tracked.length === 0) return clampInt(p.sessionsPerWeek, 1, 7, 4);
  return Math.min(7, Math.max(1, tracked.reduce((a, s) => a + clampInt(s.sessionsPerWeek, 1, 7, 1), 0)));
}

function describeHistory(history: RecentWorkout[]): string {
  if (history.length === 0) return 'Aucune séance enregistrée pour l’instant.';
  return history
    .slice(0, 12)
    .map(
      (w) =>
        `- ${str(w.dateKey, 10)} · ${str(w.programName, 80)} : ` +
        (w.exercises || [])
          .slice(0, 8)
          .map((e) => `${str(e.name, 60)} ${Number(e.maxWeightKg) || 0} kg × ${Number(e.bestReps) || 0}`)
          .join(', ')
    )
    .join('\n');
}

/* ------------------------------------------------------------------ */
/* Normalisation                                                       */
/* ------------------------------------------------------------------ */

interface RawExercise {
  name?: string;
  mode?: string;
  muscles?: string[];
  sets?: number;
  reps?: string;
  rir?: string;
  restSeconds?: number;
  startWeightKg?: number;
  tempo?: string;
  notes?: string;
  progression?: string;
  alternatives?: string[];
}

export interface CoachExercise {
  name: string;
  mode: ExerciseModeKey;
  muscles: MuscleKey[];
  sets: number;
  reps: string;
  rir: string;
  restSeconds: number;
  startWeightKg: number;
  tempo: string;
  notes: string;
  progression: string;
  alternatives: string[];
}

function normalizeExercise(ex: RawExercise, bodyweightOnly: boolean): CoachExercise {
  const muscles = (Array.isArray(ex.muscles) ? ex.muscles : [])
    .filter((m): m is MuscleKey => (MUSCLE_IDS as readonly string[]).includes(m))
    .slice(0, 3);
  const rawWeight = Number(ex.startWeightKg) || 0;
  const mode: ExerciseModeKey = (EXERCISE_MODES as readonly string[]).includes(String(ex.mode))
    ? (ex.mode as ExerciseModeKey)
    : rawWeight > 0
      ? 'weight'
      : 'bodyweight';
  return {
    name: str(ex.name, 80, 'Exercice'),
    mode,
    muscles,
    sets: clampInt(ex.sets, 1, 6, 3),
    reps: str(ex.reps, 20, '8-12'),
    rir: str(ex.rir, 12, '2'),
    restSeconds: clampInt(ex.restSeconds, 30, 300, 90),
    startWeightKg: bodyweightOnly || mode === 'time' || mode === 'distance' ? 0 : Math.min(400, Math.max(0, Math.round(rawWeight * 2) / 2)),
    tempo: str(ex.tempo, 20, 'contrôlé'),
    notes: str(ex.notes, 200),
    progression: str(ex.progression, 200),
    alternatives: (Array.isArray(ex.alternatives) ? ex.alternatives : [])
      .map((a) => str(a, 80))
      .filter(Boolean)
      .slice(0, 3),
  };
}

function isBodyweightOnly(equipment: string): boolean {
  const e = equipment.toLowerCase();
  return e.includes('poids du corps') && !/haltère|halter|barre|élastique|elastique|kettlebell|machine|poulie|salle/.test(e);
}

/** Compte les séries hebdomadaires par muscle principal (contrôle qualité affiché dans l'app). */
export function computeWeeklyVolume(sessions: Array<{ exercises: CoachExercise[] }>): Record<MuscleKey, number> {
  const volume = Object.fromEntries(MUSCLE_IDS.map((m) => [m, 0])) as Record<MuscleKey, number>;
  for (const s of sessions) {
    for (const ex of s.exercises) {
      if (ex.mode !== 'weight' && ex.mode !== 'bodyweight') continue;
      for (const m of ex.muscles) volume[m] += ex.sets;
    }
  }
  return volume;
}

/* ------------------------------------------------------------------ */
/* Génération du programme                                             */
/* ------------------------------------------------------------------ */

export async function generateProgram(input: {
  profile: CoachProfile;
  focusNote?: string;
  recentWorkouts?: RecentWorkout[];
}) {
  const profile = input.profile;
  const sessionsPerWeek = trackedSessionCount(profile);
  const equipment = str(profile.equipment, 240, 'Salle complète');
  const focusNote = str(input.focusNote, 300);

  const prompt = `Construis le programme d'entraînement de cet athlète pour un bloc de 6 semaines.

PROFIL
${describeProfile(profile)}
${focusNote ? `\nDEMANDE PARTICULIÈRE DE L'ATHLÈTE\n${focusNote}\n` : ''}
HISTORIQUE RÉCENT (meilleure série par exercice)
${describeHistory(input.recentWorkouts || [])}

À produire :
- EXACTEMENT ${sessionsPerWeek} séances différentes, réparties entre les sports SUIVIS selon leur fréquence (champ "sport" = id du sport), avec des jours espacés intelligemment autour des sports non suivis.
- Pour chaque exercice : mode de notation, muscles principaux, séries, cible, intensité de la semaine 1, repos, charge de départ, tempo, consigne, règle de progression et 2 alternatives.
- Respecte l'objectif précis donné pour chaque sport (ex : figure visée, course visée).
- Vérifie avant de répondre que le volume de musculation par muscle respecte les fourchettes du niveau (en comptant le travail des autres sports) et que chaque séance tient dans la durée demandée.`;

  const raw = await callClaudeJSON<{
    splitName?: string;
    rationale?: string;
    blockPlan?: string;
    progressionRule?: string;
    sessions?: Array<{
      name?: string;
      sport?: string;
      focus?: string;
      dayLabel?: string;
      estimatedMinutes?: number;
      exercises?: RawExercise[];
    }>;
  }>({ system: COACH_SYSTEM, prompt, schema: programSchema, effort: 'high' });

  const bodyweightOnly = isBodyweightOnly(equipment);
  const sessions = (Array.isArray(raw.sessions) ? raw.sessions : []).slice(0, 7).map((s, idx) => ({
    name: str(s.name, 80, `Séance ${idx + 1}`),
    sport: str(s.sport, 40, 'musculation'),
    focus: str(s.focus, 120, 'Programme coach IA'),
    dayLabel: str(s.dayLabel, 40, `Jour ${idx + 1}`),
    estimatedMinutes: clampInt(s.estimatedMinutes, 10, 240, 60),
    exercises: (Array.isArray(s.exercises) ? s.exercises : [])
      .slice(0, 12)
      .map((ex) => normalizeExercise(ex, bodyweightOnly)),
  }));

  if (sessions.length === 0) throw new Error('Le coach IA n’a renvoyé aucune séance.');

  return {
    splitName: str(raw.splitName, 60, 'Programme personnalisé'),
    rationale: str(raw.rationale, 600, 'Programme construit selon ton profil.'),
    blockPlan: str(raw.blockPlan, 200),
    progressionRule: str(raw.progressionRule, 300),
    sessions,
    weeklyVolume: computeWeeklyVolume(sessions),
  };
}

/* ------------------------------------------------------------------ */
/* Séance alternative                                                  */
/* ------------------------------------------------------------------ */

export const ADAPT_REASONS: Record<string, string> = {
  injury: 'douleur ou blessure',
  no_equipment: 'pas accès au matériel / à la salle',
  short_time: 'manque de temps',
  fatigue: 'fatigue / mauvaise récupération',
  other: 'autre raison',
};

export async function adaptSession(input: {
  profile: CoachProfile;
  reason: string;
  details?: string;
  availableMinutes?: number;
  plannedSession: PlannedSession;
  weekProgram?: PlannedSession[];
  recentWorkouts?: RecentWorkout[];
}) {
  const reasonLabel = ADAPT_REASONS[input.reason] || ADAPT_REASONS.other;
  const details = str(input.details, 400);
  const minutes = input.availableMinutes ? clampInt(input.availableMinutes, 10, 180, 45) : null;
  const planned = input.plannedSession;

  const describeSession = (s: PlannedSession) =>
    `${str(s.name, 80)}${s.dayLabel ? ` (${str(s.dayLabel, 30)})` : ''} : ` +
    (s.exercises || [])
      .slice(0, 12)
      .map((e) => `${str(e.name, 60)}${e.targetSets ? ` ${e.targetSets}×${str(e.targetReps, 12)}` : ''}`)
      .join(', ');

  const prompt = `L'athlète ne peut pas faire la séance prévue aujourd'hui. Propose-lui une séance de remplacement.

SÉANCE PRÉVUE
${describeSession(planned)}

RAISON
${reasonLabel}${details ? ` — précision de l'athlète : "${details}"` : ''}
${minutes ? `Temps disponible : ${minutes} min.` : ''}

PROGRAMME DE LA SEMAINE
${(input.weekProgram || []).map((s) => `- ${describeSession(s)}`).join('\n') || 'Non communiqué.'}

SÉANCES DÉJÀ FAITES RÉCEMMENT
${describeHistory(input.recentWorkouts || [])}

PROFIL
${describeProfile(input.profile)}

Consignes :
- La séance doit respecter strictement la contrainte : si une zone est douloureuse ou indisponible (ex : "je ne peux pas utiliser les bras"), aucun exercice ne doit la solliciter, même en stabilisation importante (pas de pompes, de gainage sur les mains, de fentes avec haltères tenus en main, etc. si les bras sont exclus).
- Privilégie ce qui reste utile pour la semaine : travaille des zones qui ne sont pas prévues dans les 48 h suivantes, ou rattrape un muscle en retard.
- La séance prévue peut être de n'importe quel sport (musculation, course, danse, calisthenics…) : propose une alternative cohérente avec ce sport ou un travail complémentaire utile pour lui.
- Sans matériel : poids du corps uniquement (charges à 0). Manque de temps : version condensée de la séance prévue (polyarticulaires d'abord, supersets possibles), dans le temps indiqué.
- Fatigue : séance allégée (RIR 3-4, volume réduit) ou mobilité/gainage si l'athlète est épuisé.
- Si la raison laisse penser à une blessure sérieuse, dis-le dans "explanation" et propose une séance très légère qui n'implique pas la zone.`;

  const raw = await callClaudeJSON<{
    title?: string;
    sport?: string;
    focus?: string;
    explanation?: string;
    estimatedMinutes?: number;
    weekAdjustment?: string;
    exercises?: RawExercise[];
  }>({ system: COACH_SYSTEM, prompt, schema: adaptedSessionSchema, effort: 'medium' });

  const equipment = input.reason === 'no_equipment' ? 'Poids du corps' : str(input.profile.equipment, 240);
  const exercises = (Array.isArray(raw.exercises) ? raw.exercises : [])
    .slice(0, 10)
    .map((ex) => normalizeExercise(ex, isBodyweightOnly(equipment)));
  if (exercises.length === 0) throw new Error('Le coach IA n’a proposé aucun exercice.');

  return {
    title: str(raw.title, 80, 'Séance alternative'),
    sport: str(raw.sport, 40, 'musculation'),
    focus: str(raw.focus, 120),
    explanation: str(raw.explanation, 500),
    estimatedMinutes: clampInt(raw.estimatedMinutes, 10, 240, minutes || 45),
    weekAdjustment: str(raw.weekAdjustment, 300),
    exercises,
  };
}
