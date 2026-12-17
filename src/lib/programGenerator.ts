import { createId } from './date';
import { getExerciseMuscleInfo } from '../components/MuscleDiagram';
import type { FitnessLevel, PrimaryGoal, ProgramExercise, WorkoutSession } from '../types';

export interface OnboardingInput {
  firstName: string;
  age: number;
  weightKg: number;
  heightCm: number;
  level: FitnessLevel;
  primaryGoal: PrimaryGoal;
  sessionsPerWeek: number;
  sessionDurationMin: number;
  equipment: string;
  limitations: string;
}

export interface GeneratedTargets {
  calorieTarget: number;
  proteinTarget: number;
  carbsTarget: number;
  fatTarget: number;
  waterTargetMl: number;
  sleepTargetHours: number;
}

export interface GeneratedProgramTemplate {
  id: string;
  name: string;
  subtitle: string;
  dayLabel: string;
  order: number;
  exercises: ProgramExercise[];
}

export function computePersonalizedTargets(input: OnboardingInput): GeneratedTargets {
  const bmr = 10 * input.weightKg + 6.25 * input.heightCm - 5 * input.age + 5;
  const activityFactor =
    input.sessionsPerWeek >= 5 ? 1.62 : input.sessionsPerWeek >= 3 ? 1.48 : 1.35;
  const maintenance = Math.round(bmr * activityFactor);

  let calorieTarget = maintenance;
  if (input.primaryGoal === 'muscle_gain') calorieTarget = maintenance + 280;
  else if (input.primaryGoal === 'fat_loss') calorieTarget = Math.max(1400, maintenance - 420);
  else if (input.primaryGoal === 'strength') calorieTarget = maintenance + 180;
  else if (input.primaryGoal === 'endurance') calorieTarget = maintenance + 150;

  calorieTarget = Math.min(6000, Math.max(1200, Math.round(calorieTarget / 10) * 10));

  const proteinPerKg =
    input.primaryGoal === 'muscle_gain' ||
    input.primaryGoal === 'fat_loss' ||
    input.primaryGoal === 'strength'
      ? 2.0
      : 1.7;
  const proteinTarget = Math.round(input.weightKg * proteinPerKg);
  const fatTarget = Math.round(input.weightKg * 0.9);
  const carbsCalories = Math.max(200, calorieTarget - (proteinTarget * 4 + fatTarget * 9));
  const carbsTarget = Math.round(carbsCalories / 4);

  const waterTargetMl = Math.min(4500, Math.max(2000, Math.round((input.weightKg * 35) / 250) * 250));
  const sleepTargetHours = input.sessionsPerWeek >= 4 ? 8 : 7.5;

  return {
    calorieTarget,
    proteinTarget,
    carbsTarget,
    fatTarget,
    waterTargetMl,
    sleepTargetHours,
  };
}

type ExerciseRole = 'compound' | 'accessory' | 'isolation' | 'core';

interface BlueprintMove {
  key: string;
  role: ExerciseRole;
  loadFactor: number;
}

function roundWeight(val: number): number {
  if (val <= 0) return 0;
  if (val < 16) return Math.max(2, Math.round(val / 2) * 2);
  return Math.max(5, Math.round(val / 2.5) * 2.5);
}

function adaptMoveForEquipmentAndLimits(
  moveKey: string,
  equipmentLower: string,
  limitationsLower: string
): { name: string; isBodyweight: boolean; note?: string } {
  const isFullGym = equipmentLower.includes('salle complète') || equipmentLower.includes('salle complete');
  const isBodyweightOnly =
    equipmentLower.includes('poids du corps') && !equipmentLower.includes('maison');

  const hasBarbell =
    isFullGym ||
    equipmentLower.includes('barre droite') ||
    equipmentLower.includes('barre olympique') ||
    equipmentLower.includes('barre + rack') ||
    equipmentLower.includes('disques');
  const hasRack =
    isFullGym ||
    equipmentLower.includes('rack') ||
    equipmentLower.includes('cage');
  const hasDumbbells =
    isFullGym ||
    equipmentLower.includes('haltère') ||
    equipmentLower.includes('haltere');
  const hasKettlebells = equipmentLower.includes('kettlebell');
  const hasBench = isFullGym || equipmentLower.includes('banc');
  const hasPullupBar =
    isFullGym ||
    equipmentLower.includes('traction') ||
    equipmentLower.includes('anneaux') ||
    equipmentLower.includes('trx');
  const hasDipBars = isFullGym || equipmentLower.includes('dips');
  const hasBands = equipmentLower.includes('élastique') || equipmentLower.includes('elastique');
  const hasCable = isFullGym || equipmentLower.includes('poulie');

  const bwNames: Record<string, string> = {
    bench_bar: 'Pompes classiques tempo contrôlé',
    incline_db: 'Pompes déclinées (pieds surélevés)',
    ohp_bar: 'Pompes piquées (épaules)',
    dips: hasDipBars ? 'Dips aux barres parallèles' : 'Dips entre chaises / bancs',
    flyes: hasBands ? 'Écartés poitrine à l’élastique' : 'Pompes prise large',
    lat_raise: hasBands ? 'Élévations latérales élastique' : 'Élévations latérales isométriques',
    row_bar: hasBands ? 'Rowing buste penché élastique' : 'Rowing inversé sous barre / table',
    lat_pulldown: hasPullupBar
      ? 'Tractions prise large'
      : hasBands
      ? 'Tirage vertical élastique'
      : 'Tractions glissées au sol',
    pull_up: hasPullupBar ? 'Tractions pronation strictes' : 'Rowing inversé sous table',
    cable_row: hasBands ? 'Tirage horizontal élastique' : 'Rowing inversé prise neutre',
    face_pull: hasBands ? 'Face pull élastique' : 'Oiseau au sol (Y-T-W)',
    squat_bar: 'Squats tempo 3-1-1 poids du corps',
    front_squat: 'Squats bulgares poids du corps',
    rdl_bar: hasBands ? 'Soulevé de terre roumain élastique' : 'Pont fessier unilatéral',
    leg_press: 'Fentes marchées contrôlées',
    bulgarian: 'Fentes bulgares poids du corps',
    leg_curl: 'Nordic curl assisté / glissé au sol',
    leg_ext: 'Sissy squat assisté / Chaise murale',
    hip_thrust: 'Pont fessier épaules surélevées',
    calf_stand: 'Mollets unilatéraux sur marche',
    calf_seat: 'Mollets genoux fléchis sur marche',
    curl_bar: hasBands ? 'Curl biceps élastique' : 'Tractions supination / Curl serviette',
    curl_db: hasBands ? 'Curl biceps unilatéral élastique' : 'Curl isométrique serviette',
    hammer_curl: hasPullupBar ? 'Tractions prise neutre' : 'Curl prise neutre élastique',
    triceps_push: hasBands ? 'Extension triceps élastique' : 'Pompes prise serrée (diamant)',
    skullcrusher: 'Extensions triceps poids du corps',
    plank: 'Gainage planche RKC',
    leg_raise: hasPullupBar ? 'Relevés de jambes suspendu' : 'Relevés de jambes au sol',
  };

  let name = bwNames[moveKey] || moveKey;
  let isBodyweight = true;

  if (isFullGym) {
    const fullGymNames: Record<string, string> = {
      bench_bar: 'Développé couché barre',
      incline_db: 'Développé incliné haltères',
      ohp_bar: 'Développé militaire',
      dips: 'Dips lestés / Machine pectoraux',
      flyes: 'Écartés poulie vis-à-vis',
      lat_raise: 'Élévations latérales',
      row_bar: 'Rowing barre buste penché',
      lat_pulldown: 'Tirage vertical poitrine',
      pull_up: 'Tractions lestées',
      cable_row: 'Tirage horizontal poulie basse',
      face_pull: 'Face pull corde',
      squat_bar: 'Squat barre arrière',
      front_squat: 'Hack squat / Front squat',
      rdl_bar: 'Soulevé de terre roumain',
      leg_press: 'Presse à cuisses',
      bulgarian: 'Fentes bulgares haltères',
      leg_curl: 'Leg curl assis',
      leg_ext: 'Leg extension',
      hip_thrust: 'Hip thrust barre / machine',
      calf_stand: 'Mollets debout',
      calf_seat: 'Mollets assis',
      curl_bar: 'Curl barre EZ',
      curl_db: 'Curl biceps haltères',
      hammer_curl: 'Curl marteau haltères',
      triceps_push: 'Extension triceps poulie',
      skullcrusher: 'Barre au front EZ',
      plank: 'Gainage planche lestée',
      leg_raise: 'Relevés de jambes / Crunch poulie',
    };
    name = fullGymNames[moveKey] || name;
    isBodyweight = moveKey === 'plank' || moveKey === 'leg_raise';
  } else if (!isBodyweightOnly) {
    // Custom Home Equipment intelligence
    const weightedMove = (
      barName: string,
      dbName: string,
      kbName: string,
      bwFallback: string,
      requiresRackForBar = false,
      requiresBenchForDb = false
    ) => {
      if (hasBarbell && (!requiresRackForBar || hasRack)) {
        isBodyweight = false;
        return barName;
      }
      if (hasDumbbells && (!requiresBenchForDb || hasBench)) {
        isBodyweight = false;
        return dbName;
      }
      if (hasKettlebells) {
        isBodyweight = false;
        return kbName;
      }
      if (hasDumbbells) {
        isBodyweight = false;
        return dbName;
      }
      isBodyweight = true;
      return bwFallback;
    };

    switch (moveKey) {
      case 'bench_bar':
        name = weightedMove(
          'Développé couché barre',
          hasBench ? 'Développé couché haltères' : 'Développé au sol haltères (Floor press)',
          'Floor press kettlebells',
          bwNames.bench_bar,
          !hasBench,
          false
        );
        break;
      case 'incline_db':
        name = hasBench && hasDumbbells
          ? (isBodyweight = false, 'Développé incliné haltères')
          : hasBench && hasBarbell
          ? (isBodyweight = false, 'Développé incliné barre')
          : bwNames.incline_db;
        break;
      case 'ohp_bar':
        name = weightedMove(
          'Développé militaire barre',
          'Développé épaules haltères',
          'Press militaire kettlebell',
          bwNames.ohp_bar
        );
        break;
      case 'dips':
        if (hasDipBars) {
          name = 'Dips aux barres parallèles';
          isBodyweight = true;
        } else if (hasBench && hasDumbbells) {
          name = 'Développé décliné / serré haltères';
          isBodyweight = false;
        } else {
          name = bwNames.dips;
          isBodyweight = true;
        }
        break;
      case 'flyes':
        if (hasCable) {
          name = 'Écartés poulie';
          isBodyweight = false;
        } else if (hasBench && hasDumbbells) {
          name = 'Écartés couchés haltères';
          isBodyweight = false;
        } else {
          name = bwNames.flyes;
          isBodyweight = true;
        }
        break;
      case 'lat_raise':
        if (hasDumbbells) {
          name = 'Élévations latérales haltères';
          isBodyweight = false;
        } else if (hasCable) {
          name = 'Élévations latérales poulie';
          isBodyweight = false;
        } else {
          name = bwNames.lat_raise;
          isBodyweight = true;
        }
        break;
      case 'row_bar':
        name = weightedMove(
          'Rowing barre buste penché',
          hasBench ? 'Rowing unilatéral haltère sur banc' : 'Rowing deux haltères buste penché',
          'Rowing kettlebell unilatéral',
          bwNames.row_bar
        );
        break;
      case 'lat_pulldown':
        if (hasCable) {
          name = 'Tirage vertical poulie';
          isBodyweight = false;
        } else if (hasPullupBar) {
          name = 'Tractions prise large';
          isBodyweight = true;
        } else if (hasDumbbells && hasBench) {
          name = 'Pull-over haltère sur banc';
          isBodyweight = false;
        } else {
          name = bwNames.lat_pulldown;
          isBodyweight = true;
        }
        break;
      case 'pull_up':
        if (hasPullupBar) {
          name = 'Tractions pronation strictes';
          isBodyweight = true;
        } else if (hasCable) {
          name = 'Tirage vertical poitrine';
          isBodyweight = false;
        } else {
          name = weightedMove(
            'Rowing barre Pendlay',
            'Rowing deux haltères',
            'Rowing deux kettlebells',
            bwNames.pull_up
          );
        }
        break;
      case 'cable_row':
        if (hasCable) {
          name = 'Tirage horizontal poulie';
          isBodyweight = false;
        } else if (hasBench && hasDumbbells) {
          name = 'Rowing poitrine appuyée sur banc incliné';
          isBodyweight = false;
        } else {
          name = bwNames.cable_row;
          isBodyweight = true;
        }
        break;
      case 'face_pull':
        if (hasCable) {
          name = 'Face pull poulie';
          isBodyweight = false;
        } else if (hasDumbbells) {
          name = 'Oiseau buste penché haltères';
          isBodyweight = false;
        } else {
          name = bwNames.face_pull;
          isBodyweight = true;
        }
        break;
      case 'squat_bar':
        name = weightedMove(
          'Squat barre arrière',
          'Goblet squat haltère',
          'Goblet squat kettlebell',
          bwNames.squat_bar,
          true
        );
        break;
      case 'front_squat':
      case 'leg_press':
        name = weightedMove(
          'Front squat barre',
          'Fentes marchées haltères',
          'Fentes marchées kettlebells',
          bwNames.leg_press,
          true
        );
        break;
      case 'bulgarian':
        if (hasDumbbells) {
          name = 'Fentes bulgares haltères';
          isBodyweight = false;
        } else if (hasKettlebells) {
          name = 'Fentes bulgares kettlebell';
          isBodyweight = false;
        } else {
          name = bwNames.bulgarian;
          isBodyweight = true;
        }
        break;
      case 'rdl_bar':
        name = weightedMove(
          'Soulevé de terre roumain barre',
          'Soulevé de terre roumain haltères',
          hasKettlebells ? 'Swing / Soulevé roumain kettlebell' : 'Soulevé de terre roumain kettlebell',
          bwNames.rdl_bar
        );
        break;
      case 'hip_thrust':
        if (hasBarbell && hasBench) {
          name = 'Hip thrust barre sur banc';
          isBodyweight = false;
        } else if (hasDumbbells && hasBench) {
          name = 'Hip thrust haltère sur banc';
          isBodyweight = false;
        } else if (hasKettlebells) {
          name = 'Pont fessier lesté kettlebell';
          isBodyweight = false;
        } else {
          name = bwNames.hip_thrust;
          isBodyweight = true;
        }
        break;
      case 'leg_curl':
        if (hasDumbbells) {
          name = 'Leg curl allongé avec haltère';
          isBodyweight = false;
        } else {
          name = bwNames.leg_curl;
          isBodyweight = true;
        }
        break;
      case 'leg_ext':
        if (hasDumbbells) {
          name = 'Squat talons surélevés haltères';
          isBodyweight = false;
        } else {
          name = bwNames.leg_ext;
          isBodyweight = true;
        }
        break;
      case 'calf_stand':
        if (hasDumbbells) {
          name = 'Mollets unilatéraux haltère';
          isBodyweight = false;
        } else {
          name = bwNames.calf_stand;
          isBodyweight = true;
        }
        break;
      case 'calf_seat':
        if (hasBench && hasDumbbells) {
          name = 'Mollets assis haltère sur genoux';
          isBodyweight = false;
        } else {
          name = bwNames.calf_seat;
          isBodyweight = true;
        }
        break;
      case 'curl_bar':
        name = weightedMove(
          'Curl barre droite',
          'Curl biceps haltères',
          'Curl kettlebell',
          bwNames.curl_bar
        );
        break;
      case 'curl_db':
        if (hasDumbbells) {
          name = hasBench ? 'Curl incliné haltères' : 'Curl biceps alterné haltères';
          isBodyweight = false;
        } else if (hasCable) {
          name = 'Curl biceps poulie';
          isBodyweight = false;
        } else {
          name = bwNames.curl_db;
          isBodyweight = true;
        }
        break;
      case 'hammer_curl':
        if (hasDumbbells) {
          name = 'Curl marteau haltères';
          isBodyweight = false;
        } else {
          name = bwNames.hammer_curl;
          isBodyweight = true;
        }
        break;
      case 'triceps_push':
        if (hasCable) {
          name = 'Extension triceps poulie';
          isBodyweight = false;
        } else if (hasDumbbells) {
          name = 'Extension nuque haltère';
          isBodyweight = false;
        } else {
          name = bwNames.triceps_push;
          isBodyweight = true;
        }
        break;
      case 'skullcrusher':
        if (hasBarbell && hasBench) {
          name = 'Barre au front';
          isBodyweight = false;
        } else if (hasDumbbells && hasBench) {
          name = 'Barre au front aux haltères';
          isBodyweight = false;
        } else {
          name = bwNames.skullcrusher;
          isBodyweight = true;
        }
        break;
      case 'plank':
        name = bwNames.plank;
        isBodyweight = true;
        break;
      case 'leg_raise':
        name = bwNames.leg_raise;
        isBodyweight = true;
        break;
    }
  }

  let note: string | undefined;

  // Injury / limitation adaptations
  if (limitationsLower.includes('épaule') || limitationsLower.includes('epaule')) {
    if (moveKey === 'ohp_bar' || moveKey === 'dips') {
      name = hasDumbbells
        ? 'Élévations latérales contrôlées haltères'
        : hasBands
        ? 'Élévations latérales élastique'
        : 'Élévations latérales isométriques (amplitude douce)';
      isBodyweight = !hasDumbbells;
      note = 'Adapté épaule · sans poussée verticale lourde';
    } else if (moveKey === 'bench_bar' && hasDumbbells) {
      name = hasBench
        ? 'Développé couché haltères prise neutre'
        : 'Floor press haltères prise neutre';
      isBodyweight = false;
      note = 'Prise neutre pour préserver la coiffe des rotateurs';
    }
  }

  if (limitationsLower.includes('dos') || limitationsLower.includes('lombaire')) {
    if (moveKey === 'squat_bar' || moveKey === 'front_squat') {
      name = isFullGym
        ? 'Presse à cuisses (dos calé)'
        : hasDumbbells
        ? 'Fentes bulgares buste droit haltères'
        : 'Fentes statiques buste droit';
      isBodyweight = !isFullGym && !hasDumbbells;
      note = 'Adapté bas du dos · décharge rachidienne';
    } else if (moveKey === 'rdl_bar') {
      name = isFullGym
        ? 'Leg curl allongé'
        : hasDumbbells || hasKettlebells
        ? 'Pont fessier contrôlé'
        : 'Pont fessier au sol';
      isBodyweight = !isFullGym && !hasDumbbells && !hasKettlebells;
      note = 'Adapté lombaires · flexion hanche sécurisée';
    } else if (moveKey === 'row_bar') {
      name = hasBench && hasDumbbells
        ? 'Rowing poitrine appuyée sur banc'
        : 'Rowing inversé corps gainé';
      isBodyweight = !(hasBench && hasDumbbells);
      note = 'Buste soutenu pour protéger les lombaires';
    }
  }

  if (limitationsLower.includes('genou')) {
    if (
      moveKey === 'squat_bar' ||
      moveKey === 'front_squat' ||
      moveKey === 'leg_press' ||
      moveKey === 'bulgarian' ||
      moveKey === 'leg_ext'
    ) {
      name = hasDumbbells || hasBarbell ? 'Hip thrust · Extension de hanche' : 'Pont fessier isométrique';
      isBodyweight = !(hasDumbbells || hasBarbell);
      note = 'Adapté genoux · faible cisaillement rotulien';
    }
  }

  if (limitationsLower.includes('poignet')) {
    if (name.toLowerCase().includes('barre')) {
      name = name
        .replace(/barre droite/gi, 'haltères prise neutre')
        .replace(/barre EZ/gi, 'haltères prise neutre')
        .replace(/barre/gi, 'haltères prise neutre');
      note = 'Prise neutre pour réduire la tension du poignet';
    } else if (moveKey === 'bench_bar' && isBodyweight) {
      name = 'Pompes sur poings ou poignées neutres';
      note = 'Poignets alignés';
    }
  }

  if (limitationsLower.includes('coude')) {
    if (moveKey === 'skullcrusher' || moveKey === 'triceps_push') {
      name = hasCable
        ? 'Extension triceps corde (amplitude fluide)'
        : hasBands
        ? 'Extension triceps élastique'
        : 'Pompes prise modérée tempo';
      isBodyweight = !hasCable;
      note = 'Adapté coudes · tension continue sans blocage';
    } else if (moveKey === 'curl_bar') {
      name = hasDumbbells ? 'Curl marteau haltères' : 'Tractions prise neutre';
      isBodyweight = !hasDumbbells;
      note = 'Prise neutre douce pour les tendons du coude';
    }
  }

  return { name, isBodyweight, note };
}

export function generateAdaptedPrograms(input: OnboardingInput): GeneratedProgramTemplate[] {
  const lim = input.limitations.toLowerCase();
  const eq = input.equipment.toLowerCase();

  const levelMult =
    input.level === 'beginner' ? 0.7 : input.level === 'intermediate' ? 1.0 : 1.28;
  const goalLoadMult =
    input.primaryGoal === 'strength'
      ? 1.15
      : input.primaryGoal === 'endurance'
      ? 0.72
      : input.primaryGoal === 'fat_loss'
      ? 0.92
      : 1.0;

  const baseSetsCompound =
    input.level === 'beginner' ? 3 : input.primaryGoal === 'strength' ? 4 : 4;
  const baseSetsAccessory = input.level === 'beginner' ? 3 : 3;
  const maxExercises =
    input.sessionDurationMin <= 35 ? 4 : input.sessionDurationMin <= 50 ? 5 : 6;

  const getRepAndRest = (role: ExerciseRole): { reps: string; restSeconds: number; sets: number } => {
    if (role === 'core') {
      return {
        reps: input.primaryGoal === 'strength' ? '45s' : '15-20',
        restSeconds: 45,
        sets: 3,
      };
    }
    if (input.primaryGoal === 'strength') {
      if (role === 'compound') return { reps: '4-6', restSeconds: 150, sets: baseSetsCompound };
      if (role === 'accessory') return { reps: '6-8', restSeconds: 120, sets: baseSetsAccessory };
      return { reps: '8-10', restSeconds: 90, sets: 3 };
    }
    if (input.primaryGoal === 'endurance') {
      if (role === 'compound') return { reps: '12-15', restSeconds: 60, sets: 3 };
      return { reps: '15-20', restSeconds: 45, sets: 3 };
    }
    if (input.primaryGoal === 'fat_loss') {
      if (role === 'compound') return { reps: '8-10', restSeconds: 75, sets: baseSetsCompound };
      if (role === 'accessory') return { reps: '10-12', restSeconds: 60, sets: 3 };
      return { reps: '12-15', restSeconds: 45, sets: 3 };
    }
    if (role === 'compound') return { reps: '6-10', restSeconds: 120, sets: baseSetsCompound };
    if (role === 'accessory') return { reps: '8-12', restSeconds: 90, sets: baseSetsAccessory };
    return { reps: '12-15', restSeconds: 60, sets: 3 };
  };

  const makeEx = (move: BlueprintMove): ProgramExercise => {
    const adapted = adaptMoveForEquipmentAndLimits(move.key, eq, lim);
    const { reps, restSeconds, sets } = getRepAndRest(move.role);
    const estWeight = adapted.isBodyweight
      ? 0
      : roundWeight(input.weightKg * move.loadFactor * levelMult * goalLoadMult);
    const muscles = getExerciseMuscleInfo(adapted.name);

    return {
      id: createId('ex'),
      name: adapted.name,
      targetSets: sets,
      targetReps: reps,
      defaultWeightKg: estWeight,
      restSeconds,
      muscleGroups: muscles.primaryLabels,
      ...(adapted.note ? { notes: adapted.note } : {}),
    };
  };

  const sessionsCount = Math.min(6, Math.max(2, Math.round(input.sessionsPerWeek)));

  let splits: Array<{
    name: string;
    subtitle: string;
    dayLabel: string;
    moves: BlueprintMove[];
  }> = [];

  if (sessionsCount === 2) {
    splits = [
      {
        name: 'Full Body A',
        subtitle: 'Quadriceps · Pectoraux · Tirage horizontal',
        dayLabel: 'Lundi',
        moves: [
          { key: 'squat_bar', role: 'compound', loadFactor: 0.95 },
          { key: 'bench_bar', role: 'compound', loadFactor: 0.8 },
          { key: 'row_bar', role: 'compound', loadFactor: 0.72 },
          { key: 'ohp_bar', role: 'accessory', loadFactor: 0.45 },
          { key: 'leg_curl', role: 'isolation', loadFactor: 0.5 },
          { key: 'plank', role: 'core', loadFactor: 0.12 },
        ],
      },
      {
        name: 'Full Body B',
        subtitle: 'Chaîne postérieure · Dos largeur · Épaules',
        dayLabel: 'Jeudi',
        moves: [
          { key: 'rdl_bar', role: 'compound', loadFactor: 1.0 },
          { key: 'incline_db', role: 'compound', loadFactor: 0.32 },
          { key: 'lat_pulldown', role: 'compound', loadFactor: 0.72 },
          { key: 'bulgarian', role: 'accessory', loadFactor: 0.25 },
          { key: 'lat_raise', role: 'isolation', loadFactor: 0.13 },
          { key: 'curl_bar', role: 'isolation', loadFactor: 0.38 },
        ],
      },
    ];
  } else if (sessionsCount === 3) {
    splits = [
      {
        name: 'Full Body A · Force',
        subtitle: 'Squat · Développé couché · Rowing',
        dayLabel: 'Lundi',
        moves: [
          { key: 'squat_bar', role: 'compound', loadFactor: 0.95 },
          { key: 'bench_bar', role: 'compound', loadFactor: 0.8 },
          { key: 'row_bar', role: 'compound', loadFactor: 0.72 },
          { key: 'lat_raise', role: 'isolation', loadFactor: 0.13 },
          { key: 'triceps_push', role: 'isolation', loadFactor: 0.3 },
          { key: 'plank', role: 'core', loadFactor: 0.12 },
        ],
      },
      {
        name: 'Full Body B · Postérieur',
        subtitle: 'Soulevé roumain · Incliné · Tirage vertical',
        dayLabel: 'Mercredi',
        moves: [
          { key: 'rdl_bar', role: 'compound', loadFactor: 1.0 },
          { key: 'incline_db', role: 'compound', loadFactor: 0.32 },
          { key: 'lat_pulldown', role: 'compound', loadFactor: 0.72 },
          { key: 'ohp_bar', role: 'accessory', loadFactor: 0.45 },
          { key: 'curl_bar', role: 'isolation', loadFactor: 0.38 },
          { key: 'calf_stand', role: 'isolation', loadFactor: 0.7 },
        ],
      },
      {
        name: 'Full Body C · Athlétique',
        subtitle: 'Unilatéral · Haut du dos · Bras & Gainage',
        dayLabel: 'Vendredi',
        moves: [
          { key: 'leg_press', role: 'compound', loadFactor: 1.5 },
          { key: 'dips', role: 'compound', loadFactor: 0.12 },
          { key: 'cable_row', role: 'accessory', loadFactor: 0.7 },
          { key: 'hip_thrust', role: 'accessory', loadFactor: 1.05 },
          { key: 'face_pull', role: 'isolation', loadFactor: 0.25 },
          { key: 'leg_raise', role: 'core', loadFactor: 0 },
        ],
      },
    ];
  } else if (sessionsCount === 4) {
    splits = [
      {
        name: 'Upper A · Force',
        subtitle: 'Pectoraux · Dos épaisseur · Épaules',
        dayLabel: 'Lundi',
        moves: [
          { key: 'bench_bar', role: 'compound', loadFactor: 0.82 },
          { key: 'row_bar', role: 'compound', loadFactor: 0.75 },
          { key: 'ohp_bar', role: 'accessory', loadFactor: 0.48 },
          { key: 'lat_pulldown', role: 'accessory', loadFactor: 0.72 },
          { key: 'triceps_push', role: 'isolation', loadFactor: 0.32 },
          { key: 'curl_bar', role: 'isolation', loadFactor: 0.38 },
        ],
      },
      {
        name: 'Lower A · Quadriceps',
        subtitle: 'Squat · Presse · Gainage',
        dayLabel: 'Mardi',
        moves: [
          { key: 'squat_bar', role: 'compound', loadFactor: 1.0 },
          { key: 'rdl_bar', role: 'compound', loadFactor: 0.95 },
          { key: 'leg_press', role: 'accessory', loadFactor: 1.55 },
          { key: 'leg_curl', role: 'isolation', loadFactor: 0.55 },
          { key: 'calf_stand', role: 'isolation', loadFactor: 0.75 },
          { key: 'plank', role: 'core', loadFactor: 0.12 },
        ],
      },
      {
        name: 'Upper B · Hypertrophie',
        subtitle: 'Incliné · Dos largeur · Deltoïdes & Bras',
        dayLabel: 'Jeudi',
        moves: [
          { key: 'incline_db', role: 'compound', loadFactor: 0.34 },
          { key: 'pull_up', role: 'compound', loadFactor: 0.08 },
          { key: 'cable_row', role: 'accessory', loadFactor: 0.7 },
          { key: 'lat_raise', role: 'isolation', loadFactor: 0.14 },
          { key: 'face_pull', role: 'isolation', loadFactor: 0.26 },
          { key: 'hammer_curl', role: 'isolation', loadFactor: 0.2 },
        ],
      },
      {
        name: 'Lower B · Postérieur',
        subtitle: 'Ischios · Fessiers · Unilatéral',
        dayLabel: 'Vendredi',
        moves: [
          { key: 'rdl_bar', role: 'compound', loadFactor: 1.05 },
          { key: 'bulgarian', role: 'compound', loadFactor: 0.26 },
          { key: 'hip_thrust', role: 'accessory', loadFactor: 1.1 },
          { key: 'leg_ext', role: 'isolation', loadFactor: 0.6 },
          { key: 'calf_seat', role: 'isolation', loadFactor: 0.55 },
          { key: 'leg_raise', role: 'core', loadFactor: 0 },
        ],
      },
    ];
  } else if (sessionsCount === 5) {
    splits = [
      {
        name: 'Upper · Force',
        subtitle: 'Haut du corps · Charges principales',
        dayLabel: 'Lundi',
        moves: [
          { key: 'bench_bar', role: 'compound', loadFactor: 0.84 },
          { key: 'row_bar', role: 'compound', loadFactor: 0.76 },
          { key: 'ohp_bar', role: 'accessory', loadFactor: 0.48 },
          { key: 'lat_pulldown', role: 'accessory', loadFactor: 0.74 },
          { key: 'skullcrusher', role: 'isolation', loadFactor: 0.35 },
          { key: 'curl_bar', role: 'isolation', loadFactor: 0.4 },
        ],
      },
      {
        name: 'Lower · Quadriceps',
        subtitle: 'Bas du corps · Force & Volume',
        dayLabel: 'Mardi',
        moves: [
          { key: 'squat_bar', role: 'compound', loadFactor: 1.02 },
          { key: 'leg_press', role: 'accessory', loadFactor: 1.6 },
          { key: 'leg_curl', role: 'isolation', loadFactor: 0.55 },
          { key: 'leg_ext', role: 'isolation', loadFactor: 0.6 },
          { key: 'calf_stand', role: 'isolation', loadFactor: 0.75 },
          { key: 'plank', role: 'core', loadFactor: 0.12 },
        ],
      },
      {
        name: 'Push · Hypertrophie',
        subtitle: 'Pectoraux haut · Épaules · Triceps',
        dayLabel: 'Jeudi',
        moves: [
          { key: 'incline_db', role: 'compound', loadFactor: 0.34 },
          { key: 'dips', role: 'compound', loadFactor: 0.1 },
          { key: 'flyes', role: 'isolation', loadFactor: 0.25 },
          { key: 'lat_raise', role: 'isolation', loadFactor: 0.15 },
          { key: 'triceps_push', role: 'isolation', loadFactor: 0.32 },
          { key: 'leg_raise', role: 'core', loadFactor: 0 },
        ],
      },
      {
        name: 'Pull · Dos & Bras',
        subtitle: 'Largeur & Épaisseur · Arrière d’épaules',
        dayLabel: 'Vendredi',
        moves: [
          { key: 'pull_up', role: 'compound', loadFactor: 0.08 },
          { key: 'cable_row', role: 'compound', loadFactor: 0.74 },
          { key: 'face_pull', role: 'isolation', loadFactor: 0.28 },
          { key: 'curl_db', role: 'isolation', loadFactor: 0.18 },
          { key: 'hammer_curl', role: 'isolation', loadFactor: 0.2 },
          { key: 'plank', role: 'core', loadFactor: 0.12 },
        ],
      },
      {
        name: 'Legs · Chaîne postérieure',
        subtitle: 'Ischios · Fessiers · Unilatéral',
        dayLabel: 'Samedi',
        moves: [
          { key: 'rdl_bar', role: 'compound', loadFactor: 1.05 },
          { key: 'bulgarian', role: 'compound', loadFactor: 0.26 },
          { key: 'hip_thrust', role: 'accessory', loadFactor: 1.15 },
          { key: 'leg_curl', role: 'isolation', loadFactor: 0.55 },
          { key: 'calf_seat', role: 'isolation', loadFactor: 0.55 },
          { key: 'leg_raise', role: 'core', loadFactor: 0 },
        ],
      },
    ];
  } else {
    splits = [
      {
        name: 'Push A · Pectoraux & Force',
        subtitle: 'Développé couché · Épaules · Triceps',
        dayLabel: 'Lundi',
        moves: [
          { key: 'bench_bar', role: 'compound', loadFactor: 0.85 },
          { key: 'ohp_bar', role: 'compound', loadFactor: 0.5 },
          { key: 'incline_db', role: 'accessory', loadFactor: 0.32 },
          { key: 'lat_raise', role: 'isolation', loadFactor: 0.14 },
          { key: 'triceps_push', role: 'isolation', loadFactor: 0.32 },
          { key: 'plank', role: 'core', loadFactor: 0.12 },
        ],
      },
      {
        name: 'Pull A · Largeur Dos',
        subtitle: 'Tractions · Tirage · Biceps',
        dayLabel: 'Mardi',
        moves: [
          { key: 'pull_up', role: 'compound', loadFactor: 0.08 },
          { key: 'row_bar', role: 'compound', loadFactor: 0.76 },
          { key: 'lat_pulldown', role: 'accessory', loadFactor: 0.72 },
          { key: 'face_pull', role: 'isolation', loadFactor: 0.26 },
          { key: 'curl_bar', role: 'isolation', loadFactor: 0.4 },
          { key: 'hammer_curl', role: 'isolation', loadFactor: 0.2 },
        ],
      },
      {
        name: 'Legs A · Quadriceps',
        subtitle: 'Squat · Presse · Mollets',
        dayLabel: 'Mercredi',
        moves: [
          { key: 'squat_bar', role: 'compound', loadFactor: 1.05 },
          { key: 'leg_press', role: 'accessory', loadFactor: 1.6 },
          { key: 'leg_ext', role: 'isolation', loadFactor: 0.6 },
          { key: 'leg_curl', role: 'isolation', loadFactor: 0.55 },
          { key: 'calf_stand', role: 'isolation', loadFactor: 0.78 },
          { key: 'leg_raise', role: 'core', loadFactor: 0 },
        ],
      },
      {
        name: 'Push B · Hypertrophie',
        subtitle: 'Incliné · Dips · Isolation pectoraux',
        dayLabel: 'Jeudi',
        moves: [
          { key: 'incline_db', role: 'compound', loadFactor: 0.35 },
          { key: 'dips', role: 'compound', loadFactor: 0.12 },
          { key: 'flyes', role: 'isolation', loadFactor: 0.25 },
          { key: 'lat_raise', role: 'isolation', loadFactor: 0.14 },
          { key: 'skullcrusher', role: 'isolation', loadFactor: 0.36 },
          { key: 'plank', role: 'core', loadFactor: 0.12 },
        ],
      },
      {
        name: 'Pull B · Épaisseur Dos',
        subtitle: 'Tirages horizontaux · Arrière d’épaules',
        dayLabel: 'Vendredi',
        moves: [
          { key: 'cable_row', role: 'compound', loadFactor: 0.76 },
          { key: 'lat_pulldown', role: 'compound', loadFactor: 0.74 },
          { key: 'face_pull', role: 'isolation', loadFactor: 0.28 },
          { key: 'curl_db', role: 'isolation', loadFactor: 0.18 },
          { key: 'hammer_curl', role: 'isolation', loadFactor: 0.2 },
          { key: 'leg_raise', role: 'core', loadFactor: 0 },
        ],
      },
      {
        name: 'Legs B · Chaîne postérieure',
        subtitle: 'Soulevé roumain · Fentes bulgares · Fessiers',
        dayLabel: 'Samedi',
        moves: [
          { key: 'rdl_bar', role: 'compound', loadFactor: 1.08 },
          { key: 'bulgarian', role: 'compound', loadFactor: 0.26 },
          { key: 'hip_thrust', role: 'accessory', loadFactor: 1.15 },
          { key: 'leg_curl', role: 'isolation', loadFactor: 0.56 },
          { key: 'calf_seat', role: 'isolation', loadFactor: 0.56 },
          { key: 'plank', role: 'core', loadFactor: 0.12 },
        ],
      },
    ];
  }

  return splits.map((s, idx) => ({
    id: createId(`prog_${idx}`),
    name: s.name,
    subtitle: s.subtitle,
    dayLabel: s.dayLabel,
    order: idx,
    exercises: s.moves.slice(0, maxExercises).map(makeEx),
  }));
}

export async function generateGeminiPrograms(
  input: OnboardingInput,
  options?: {
    focusNote?: string;
    recentWorkouts?: WorkoutSession[];
  }
): Promise<{ programs: GeneratedProgramTemplate[]; rationale: string }> {
  const recentWorkouts = (options?.recentWorkouts || []).slice(0, 8).map((w) => ({
    programName: w.programName,
    dateKey: w.dateKey,
    totalVolumeKg: w.totalVolumeKg,
    exercises: w.exercises
      .map((ex) => {
        const done = ex.sets.filter((s) => s.completed);
        if (done.length === 0) return null;
        const best = done.reduce((a, b) =>
          b.weightKg * b.reps > a.weightKg * a.reps ? b : a
        );
        return {
          name: ex.name,
          maxWeightKg: best.weightKg,
          bestReps: best.reps,
        };
      })
      .filter((x): x is { name: string; maxWeightKg: number; bestReps: number } => Boolean(x)),
  }));

  const response = await fetch('/api/generate-program', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      age: input.age,
      weightKg: input.weightKg,
      heightCm: input.heightCm,
      level: input.level,
      primaryGoal: input.primaryGoal,
      sessionsPerWeek: input.sessionsPerWeek,
      sessionDurationMin: input.sessionDurationMin,
      equipment: input.equipment,
      limitations: input.limitations,
      focusNote: options?.focusNote || '',
      recentWorkouts,
    }),
  });

  const data = (await response.json()) as {
    rationale?: string;
    programs?: Array<{
      name: string;
      subtitle: string;
      dayLabel: string;
      order: number;
      exercises: Array<{
        name: string;
        targetSets: number;
        targetReps: string;
        defaultWeightKg: number;
        restSeconds?: number;
        notes?: string;
      }>;
    }>;
    error?: string;
  };

  if (!response.ok || !Array.isArray(data.programs) || data.programs.length === 0) {
    throw new Error(data.error || 'Génération Gemini impossible pour le moment.');
  }

  const programs: GeneratedProgramTemplate[] = data.programs.map((p, idx) => ({
    id: createId(`prog_${idx}`),
    name: p.name,
    subtitle: p.subtitle,
    dayLabel: p.dayLabel,
    order: idx,
    exercises: p.exercises.map((ex) => {
      const muscles = getExerciseMuscleInfo(ex.name);
      return {
        id: createId('ex'),
        name: ex.name,
        targetSets: ex.targetSets,
        targetReps: ex.targetReps,
        defaultWeightKg: ex.defaultWeightKg,
        restSeconds: ex.restSeconds || 90,
        muscleGroups: muscles.primaryLabels,
        ...(ex.notes ? { notes: ex.notes } : {}),
      };
    }),
  }));

  return {
    programs,
    rationale: data.rationale || 'Programme optimisé par Gemini selon votre profil.',
  };
}
