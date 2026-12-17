import React, { useMemo } from 'react';

export type MuscleId =
  | 'chest'
  | 'front_delts'
  | 'rear_delts'
  | 'traps'
  | 'lats'
  | 'mid_back'
  | 'lower_back'
  | 'biceps'
  | 'triceps'
  | 'forearms'
  | 'abs'
  | 'quads'
  | 'glutes'
  | 'hamstrings'
  | 'calves';

export interface ExerciseMuscleInfo {
  primary: MuscleId[];
  secondary: MuscleId[];
  primaryLabels: string[];
  secondaryLabels: string[];
}

export const MUSCLE_LABELS: Record<MuscleId, string> = {
  chest: 'Pectoraux',
  front_delts: 'Épaules ant.',
  rear_delts: 'Arrière d’épaules',
  traps: 'Trapèzes',
  lats: 'Grand dorsal',
  mid_back: 'Milieu du dos',
  lower_back: 'Lombaires',
  biceps: 'Biceps',
  triceps: 'Triceps',
  forearms: 'Avant-bras',
  abs: 'Abdominaux',
  quads: 'Quadriceps',
  glutes: 'Fessiers',
  hamstrings: 'Ischios',
  calves: 'Mollets',
};

function normalizeText(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function getExerciseMuscleInfo(exerciseName: string): ExerciseMuscleInfo {
  const n = normalizeText(exerciseName);

  let primary: MuscleId[] = [];
  let secondary: MuscleId[] = [];

  if (n.includes('incline') && (n.includes('developpe') || n.includes('pompe') || n.includes('pec'))) {
    primary = ['chest', 'front_delts'];
    secondary = ['triceps'];
  } else if (
    n.includes('developpe couche') ||
    n.includes('pompe') ||
    n.includes('ecarte') ||
    n.includes('pec') ||
    n.includes('bench')
  ) {
    if (n.includes('piquee') || n.includes('pike')) {
      primary = ['front_delts', 'triceps'];
      secondary = ['chest', 'traps'];
    } else if (n.includes('serre')) {
      primary = ['triceps', 'chest'];
      secondary = ['front_delts'];
    } else {
      primary = ['chest'];
      secondary = ['front_delts', 'triceps'];
    }
  } else if (n.includes('dip')) {
    primary = ['chest', 'triceps'];
    secondary = ['front_delts'];
  } else if (
    n.includes('developpe militaire') ||
    n.includes('developpe ep') ||
    n.includes('arnold') ||
    n.includes('landmine') ||
    n.includes('overhead')
  ) {
    primary = ['front_delts'];
    secondary = ['triceps', 'traps', 'abs'];
  } else if (n.includes('elevation') && n.includes('laterale')) {
    primary = ['front_delts'];
    secondary = ['traps'];
  } else if (n.includes('face pull') || n.includes('oiseau') || n.includes('arriere')) {
    primary = ['rear_delts', 'mid_back'];
    secondary = ['traps'];
  } else if (n.includes('traction') || n.includes('tirage vertical') || n.includes('pull-up') || n.includes('lat')) {
    primary = ['lats'];
    secondary = ['biceps', 'mid_back', 'forearms'];
  } else if (n.includes('pull-over') || n.includes('pullover')) {
    primary = ['lats', 'chest'];
    secondary = ['triceps', 'abs'];
  } else if (n.includes('rowing') || n.includes('tirage horizontal') || n.includes('row')) {
    primary = ['mid_back', 'lats'];
    secondary = ['rear_delts', 'biceps', 'forearms', ...(n.includes('penche') ? (['lower_back'] as MuscleId[]) : [])];
  } else if (n.includes('superman') || n.includes('extension lomb')) {
    primary = ['lower_back', 'glutes'];
    secondary = ['hamstrings', 'mid_back'];
  } else if (n.includes('shrug') || n.includes('trapeze')) {
    primary = ['traps'];
    secondary = ['forearms'];
  } else if (n.includes('curl') && (n.includes('leg') || n.includes('ischio') || n.includes('nordic'))) {
    primary = ['hamstrings'];
    secondary = ['calves', 'glutes'];
  } else if (n.includes('marteau') || n.includes('hammer')) {
    primary = ['biceps', 'forearms'];
    secondary = [];
  } else if (n.includes('curl') || n.includes('biceps')) {
    primary = ['biceps'];
    secondary = ['forearms'];
  } else if (
    n.includes('triceps') ||
    n.includes('barre au front') ||
    n.includes('skull') ||
    n.includes('extension nuque') ||
    n.includes('kickback')
  ) {
    primary = ['triceps'];
    secondary = ['front_delts'];
  } else if (n.includes('swing')) {
    primary = ['glutes', 'hamstrings', 'lower_back'];
    secondary = ['abs', 'front_delts', 'forearms'];
  } else if (n.includes('souleve de terre') || n.includes('roumain') || n.includes('good morning') || n.includes('deadlift')) {
    primary = ['hamstrings', 'glutes', 'lower_back'];
    secondary = ['traps', 'forearms', 'abs'];
  } else if (n.includes('hip thrust') || n.includes('pont fessier') || n.includes('fessier')) {
    primary = ['glutes'];
    secondary = ['hamstrings', 'abs'];
  } else if (n.includes('leg extension')) {
    primary = ['quads'];
    secondary = [];
  } else if (
    n.includes('squat') ||
    n.includes('presse') ||
    n.includes('fente') ||
    n.includes('step')
  ) {
    primary = ['quads', 'glutes'];
    secondary = ['hamstrings', 'abs', ...(n.includes('barre') ? (['lower_back'] as MuscleId[]) : [])];
  } else if (n.includes('mollet') || n.includes('calf')) {
    primary = ['calves'];
    secondary = [];
  } else if (
    n.includes('gainage') ||
    n.includes('planche') ||
    n.includes('abdo') ||
    n.includes('crunch') ||
    n.includes('hollow') ||
    n.includes('releve de jambes')
  ) {
    primary = ['abs'];
    secondary = ['lower_back', 'front_delts'];
  } else {
    primary = ['chest', 'quads', 'mid_back'];
    secondary = ['abs', 'front_delts'];
  }

  const dedup = (arr: MuscleId[]) => Array.from(new Set(arr));
  const cleanPrimary = dedup(primary);
  const cleanSecondary = dedup(secondary).filter((m) => !cleanPrimary.includes(m));

  return {
    primary: cleanPrimary,
    secondary: cleanSecondary,
    primaryLabels: cleanPrimary.map((m) => MUSCLE_LABELS[m]),
    secondaryLabels: cleanSecondary.map((m) => MUSCLE_LABELS[m]),
  };
}

interface MuscleDiagramProps {
  exerciseName: string;
  /** Muscles fournis par le coach IA (plus fiables que la déduction par le nom). */
  muscles?: string[];
  compact?: boolean;
  /** Vignette : uniquement les deux silhouettes, sans légende. */
  mini?: boolean;
}

/** Muscles travaillés : ceux du coach s'ils existent, sinon déduits du nom de l'exercice. */
export function resolveMuscleInfo(exerciseName: string, muscles?: string[]): ExerciseMuscleInfo {
  const guessed = getExerciseMuscleInfo(exerciseName);
  const given = Array.from(new Set((muscles || []).filter((m): m is MuscleId => m in MUSCLE_LABELS)));
  if (given.length === 0) return guessed;
  // Les muscles secondaires déduits ne sont gardés que si le nom a été reconnu (même muscle principal)
  // (la déduction par défaut "pectoraux + quadriceps + dos" signifie un nom non reconnu)
  const isDefaultGuess = guessed.primary.join(',') === 'chest,quads,mid_back';
  const recognized = !isDefaultGuess && guessed.primary.some((m) => given.includes(m));
  const secondary = recognized
    ? [...guessed.primary, ...guessed.secondary].filter((m) => !given.includes(m))
    : [];
  return {
    primary: given,
    secondary,
    primaryLabels: given.map((m) => MUSCLE_LABELS[m]),
    secondaryLabels: secondary.map((m) => MUSCLE_LABELS[m]),
  };
}

export const MuscleDiagram: React.FC<MuscleDiagramProps> = ({ exerciseName, muscles, compact = false, mini = false }) => {
  const musclesKey = (muscles || []).join(',');
  const info = useMemo(
    () => resolveMuscleInfo(exerciseName, muscles),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [exerciseName, musclesKey]
  );
  const svgSize = mini ? 'w-9 h-16' : compact ? 'w-14 h-24' : 'w-16 h-28';

  const fillFor = (muscle: MuscleId) => {
    if (info.primary.includes(muscle)) return '#FFFFFF';
    if (info.secondary.includes(muscle)) return '#71717A';
    return '#141414';
  };

  const strokeFor = (muscle: MuscleId) => {
    if (info.primary.includes(muscle)) return '#FFFFFF';
    if (info.secondary.includes(muscle)) return '#A1A1AA';
    return '#27272A';
  };

  return (
    <div
      className={
        mini
          ? 'shrink-0 flex items-center'
          : `rounded-xl bg-black/40 border border-white/[0.07] ${
              compact ? 'p-3' : 'p-3.5'
            } flex flex-col sm:flex-row sm:items-center gap-3.5`
      }
      title={mini ? `Muscles : ${info.primaryLabels.join(', ')}` : undefined}
    >
      {/* Front & Back Anatomical Figures */}
      <div className={`flex items-center justify-center shrink-0 ${mini ? 'gap-0.5' : 'gap-3'}`}>
        {/* FACE (FRONT VIEW) */}
        <div className="flex flex-col items-center gap-1">
          <svg
            viewBox="0 0 120 220"
            className={svgSize}
            aria-label="Schéma musculaire vue de face"
          >
            {/* Head & Neck */}
            <circle cx="60" cy="20" r="11" fill="#0F0F0F" stroke="#27272A" strokeWidth="1.2" />
            <rect x="54" y="30" width="12" height="8" rx="3" fill="#0F0F0F" stroke="#27272A" strokeWidth="1" />

            {/* Torso outline */}
            <path
              d="M36 42 L84 42 L79 86 L74 114 L46 114 L41 86 Z"
              fill="#0A0A0A"
              stroke="#27272A"
              strokeWidth="1.2"
            />

            {/* Traps front collar hint */}
            <path
              d="M44 40 L54 34 L54 41 Z M76 40 L66 34 L66 41 Z"
              fill={fillFor('traps')}
              stroke={strokeFor('traps')}
              strokeWidth="0.8"
            />

            {/* Chest (Pecs) */}
            <path
              d="M40 44 L59 44 L59 61 Q47 63 41 56 Z"
              fill={fillFor('chest')}
              stroke={strokeFor('chest')}
              strokeWidth="0.9"
            />
            <path
              d="M80 44 L61 44 L61 61 Q73 63 79 56 Z"
              fill={fillFor('chest')}
              stroke={strokeFor('chest')}
              strokeWidth="0.9"
            />

            {/* Front Delts */}
            <ellipse
              cx="33"
              cy="49"
              rx="7"
              ry="9"
              transform="rotate(14 33 49)"
              fill={fillFor('front_delts')}
              stroke={strokeFor('front_delts')}
              strokeWidth="0.9"
            />
            <ellipse
              cx="87"
              cy="49"
              rx="7"
              ry="9"
              transform="rotate(-14 87 49)"
              fill={fillFor('front_delts')}
              stroke={strokeFor('front_delts')}
              strokeWidth="0.9"
            />

            {/* Biceps */}
            <ellipse
              cx="27"
              cy="69"
              rx="5.2"
              ry="11"
              transform="rotate(8 27 69)"
              fill={fillFor('biceps')}
              stroke={strokeFor('biceps')}
              strokeWidth="0.9"
            />
            <ellipse
              cx="93"
              cy="69"
              rx="5.2"
              ry="11"
              transform="rotate(-8 93 69)"
              fill={fillFor('biceps')}
              stroke={strokeFor('biceps')}
              strokeWidth="0.9"
            />

            {/* Forearms */}
            <path
              d="M21 82 L28 82 L24 107 L18 106 Z"
              fill={fillFor('forearms')}
              stroke={strokeFor('forearms')}
              strokeWidth="0.9"
            />
            <path
              d="M99 82 L92 82 L96 107 L102 106 Z"
              fill={fillFor('forearms')}
              stroke={strokeFor('forearms')}
              strokeWidth="0.9"
            />

            {/* Abs (Rectus abdominis + obliques) */}
            <rect x="52" y="65" width="7" height="9" rx="2" fill={fillFor('abs')} stroke={strokeFor('abs')} strokeWidth="0.8" />
            <rect x="61" y="65" width="7" height="9" rx="2" fill={fillFor('abs')} stroke={strokeFor('abs')} strokeWidth="0.8" />
            <rect x="52" y="76" width="7" height="9" rx="2" fill={fillFor('abs')} stroke={strokeFor('abs')} strokeWidth="0.8" />
            <rect x="61" y="76" width="7" height="9" rx="2" fill={fillFor('abs')} stroke={strokeFor('abs')} strokeWidth="0.8" />
            <rect x="52" y="87" width="7" height="10" rx="2" fill={fillFor('abs')} stroke={strokeFor('abs')} strokeWidth="0.8" />
            <rect x="61" y="87" width="7" height="10" rx="2" fill={fillFor('abs')} stroke={strokeFor('abs')} strokeWidth="0.8" />

            {/* Pelvis */}
            <path d="M46 105 L74 105 L77 120 L62 124 L58 124 L43 120 Z" fill="#0F0F0F" stroke="#27272A" strokeWidth="1" />

            {/* Quads */}
            <path
              d="M42 122 L57 124 L55 162 L44 162 Q39 142 42 122 Z"
              fill={fillFor('quads')}
              stroke={strokeFor('quads')}
              strokeWidth="0.9"
            />
            <path
              d="M78 122 L63 124 L65 162 L76 162 Q81 142 78 122 Z"
              fill={fillFor('quads')}
              stroke={strokeFor('quads')}
              strokeWidth="0.9"
            />

            {/* Calves (front outline) */}
            <path
              d="M45 168 L54 168 L52 204 L45 204 Q42 184 45 168 Z"
              fill={fillFor('calves')}
              stroke={strokeFor('calves')}
              strokeWidth="0.9"
            />
            <path
              d="M75 168 L66 168 L68 204 L75 204 Q78 184 75 168 Z"
              fill={fillFor('calves')}
              stroke={strokeFor('calves')}
              strokeWidth="0.9"
            />
          </svg>
          {!mini && (
            <span className="text-[9px] font-mono-num uppercase tracking-wider text-[#878787]">Face</span>
          )}
        </div>

        {/* DOS (BACK VIEW) */}
        <div className="flex flex-col items-center gap-1">
          <svg
            viewBox="0 0 120 220"
            className={svgSize}
            aria-label="Schéma musculaire vue de dos"
          >
            {/* Head & Neck */}
            <circle cx="60" cy="20" r="11" fill="#0F0F0F" stroke="#27272A" strokeWidth="1.2" />
            <rect x="54" y="30" width="12" height="8" rx="3" fill="#0F0F0F" stroke="#27272A" strokeWidth="1" />

            {/* Torso outline */}
            <path
              d="M36 42 L84 42 L78 88 L74 114 L46 114 L42 88 Z"
              fill="#0A0A0A"
              stroke="#27272A"
              strokeWidth="1.2"
            />

            {/* Traps */}
            <path
              d="M60 33 L76 43 L60 58 L44 43 Z"
              fill={fillFor('traps')}
              stroke={strokeFor('traps')}
              strokeWidth="0.9"
            />

            {/* Rear Delts */}
            <ellipse
              cx="33"
              cy="49"
              rx="7"
              ry="9"
              transform="rotate(14 33 49)"
              fill={fillFor('rear_delts')}
              stroke={strokeFor('rear_delts')}
              strokeWidth="0.9"
            />
            <ellipse
              cx="87"
              cy="49"
              rx="7"
              ry="9"
              transform="rotate(-14 87 49)"
              fill={fillFor('rear_delts')}
              stroke={strokeFor('rear_delts')}
              strokeWidth="0.9"
            />

            {/* Mid Back (Rhomboids) */}
            <path
              d="M50 53 L70 53 L68 74 L52 74 Z"
              fill={fillFor('mid_back')}
              stroke={strokeFor('mid_back')}
              strokeWidth="0.9"
            />

            {/* Lats (Grand dorsal) */}
            <path
              d="M40 50 L50 56 L51 82 L43 79 Q38 64 40 50 Z"
              fill={fillFor('lats')}
              stroke={strokeFor('lats')}
              strokeWidth="0.9"
            />
            <path
              d="M80 50 L70 56 L69 82 L77 79 Q82 64 80 50 Z"
              fill={fillFor('lats')}
              stroke={strokeFor('lats')}
              strokeWidth="0.9"
            />

            {/* Lower Back (Lombaires) */}
            <path
              d="M50 77 L70 77 L72 100 L48 100 Z"
              fill={fillFor('lower_back')}
              stroke={strokeFor('lower_back')}
              strokeWidth="0.9"
            />

            {/* Triceps */}
            <ellipse
              cx="27"
              cy="69"
              rx="5.4"
              ry="11"
              transform="rotate(8 27 69)"
              fill={fillFor('triceps')}
              stroke={strokeFor('triceps')}
              strokeWidth="0.9"
            />
            <ellipse
              cx="93"
              cy="69"
              rx="5.4"
              ry="11"
              transform="rotate(-8 93 69)"
              fill={fillFor('triceps')}
              stroke={strokeFor('triceps')}
              strokeWidth="0.9"
            />

            {/* Forearms */}
            <path
              d="M21 82 L28 82 L24 107 L18 106 Z"
              fill={fillFor('forearms')}
              stroke={strokeFor('forearms')}
              strokeWidth="0.9"
            />
            <path
              d="M99 82 L92 82 L96 107 L102 106 Z"
              fill={fillFor('forearms')}
              stroke={strokeFor('forearms')}
              strokeWidth="0.9"
            />

            {/* Glutes */}
            <path
              d="M44 103 L59 103 L59 124 Q45 126 42 115 Z"
              fill={fillFor('glutes')}
              stroke={strokeFor('glutes')}
              strokeWidth="0.9"
            />
            <path
              d="M76 103 L61 103 L61 124 Q75 126 78 115 Z"
              fill={fillFor('glutes')}
              stroke={strokeFor('glutes')}
              strokeWidth="0.9"
            />

            {/* Hamstrings */}
            <path
              d="M43 126 L57 127 L55 162 L44 162 Q40 144 43 126 Z"
              fill={fillFor('hamstrings')}
              stroke={strokeFor('hamstrings')}
              strokeWidth="0.9"
            />
            <path
              d="M77 126 L63 127 L65 162 L76 162 Q80 144 77 126 Z"
              fill={fillFor('hamstrings')}
              stroke={strokeFor('hamstrings')}
              strokeWidth="0.9"
            />

            {/* Calves (Gastrocnemius) */}
            <path
              d="M44 167 L55 167 L53 190 L49 205 L45 205 L43 185 Z"
              fill={fillFor('calves')}
              stroke={strokeFor('calves')}
              strokeWidth="0.9"
            />
            <path
              d="M76 167 L65 167 L67 190 L71 205 L75 205 L77 185 Z"
              fill={fillFor('calves')}
              stroke={strokeFor('calves')}
              strokeWidth="0.9"
            />
          </svg>
          {!mini && (
            <span className="text-[9px] font-mono-num uppercase tracking-wider text-[#878787]">Dos</span>
          )}
        </div>
      </div>

      {/* Targeted Muscles Legend */}
      {!mini && (
      <div className="flex-1 min-w-0 space-y-2">
        <div className="space-y-1">
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-[2px] bg-white shrink-0" />
            <span className="text-[11px] font-semibold text-white">Muscles principaux</span>
          </div>
          <p className="text-xs text-white font-medium pl-3.5">
            {info.primaryLabels.join(' · ')}
          </p>
        </div>

        {info.secondaryLabels.length > 0 && (
          <div className="space-y-1">
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-[2px] bg-[#71717A] shrink-0" />
              <span className="text-[11px] font-medium text-[#A1A1AA]">Secondaires</span>
            </div>
            <p className="text-xs text-[#A1A1AA] pl-3.5">
              {info.secondaryLabels.join(' · ')}
            </p>
          </div>
        )}
      </div>
      )}
    </div>
  );
};
