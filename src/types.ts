export type AppTab = 'dashboard' | 'daily' | 'sport' | 'progress' | 'goals' | 'settings';

export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack';

export type TaskPriority = 'high' | 'medium' | 'low';

export type FitnessLevel = 'beginner' | 'intermediate' | 'advanced';

export type PrimaryGoal =
  | 'muscle_gain'
  | 'fat_loss'
  | 'strength'
  | 'endurance'
  | 'fitness'
  | 'maintenance';

export type GoalAutoMetric = 'manual' | 'weight_kg' | 'workouts_count' | 'habits_streak';

export interface ReminderSettings {
  hydrationEnabled: boolean;
  hydrationIntervalHours: number;
  workoutEnabled: boolean;
  workoutTime: string;
  sleepEnabled: boolean;
  sleepTime: string;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  onboardingCompleted: boolean;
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
  calorieTarget: number;
  proteinTarget: number;
  carbsTarget: number;
  fatTarget: number;
  waterTargetMl: number;
  sleepTargetHours: number;
  reminders: ReminderSettings;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ProgramExercise {
  id: string;
  name: string;
  targetSets: number;
  targetReps: string;
  defaultWeightKg: number;
  restSeconds?: number;
  muscleGroups?: string[];
  notes?: string;
}

export interface WorkoutProgram {
  id: string;
  userId: string;
  name: string;
  subtitle: string;
  dayLabel: string;
  exercises: ProgramExercise[];
  order: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface WorkoutSetLog {
  id: string;
  weightKg: number;
  reps: number;
  completed: boolean;
}

export interface WorkoutExerciseLog {
  id: string;
  name: string;
  sets: WorkoutSetLog[];
}

export interface WorkoutSession {
  id: string;
  userId: string;
  programId: string;
  programName: string;
  dateKey: string;
  durationSeconds: number;
  totalVolumeKg: number;
  totalSets: number;
  exercises: WorkoutExerciseLog[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Habit {
  id: string;
  userId: string;
  title: string;
  category: string;
  archived: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DailyLog {
  userId: string;
  dateKey: string;
  waterMl: number;
  sleepBedtime: string;
  sleepWakeTime: string;
  sleepDurationMin: number;
  sleepQuality: number;
  sleepNote: string;
  completedHabitIds: string[];
  pomodoroCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MealEntry {
  id: string;
  userId: string;
  dateKey: string;
  mealType: MealType;
  name: string;
  portion: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  analyzedByAi: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BodyMetric {
  id: string;
  userId: string;
  dateKey: string;
  weightKg: number;
  waistCm: number;
  chestCm: number;
  armCm: number;
  thighCm: number;
  bodyFatPct: number;
  note: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PhysiqueAnalysis {
  overallScore: number;
  symmetryScore: number;
  bodyFatEstimate: string;
  summary: string;
  strengths: string[];
  weaknesses: string[];
  recommendations: string[];
  analyzedAt: string;
}

export interface ProgressPhoto {
  id: string;
  userId: string;
  dateKey: string;
  label: string;
  weightKg: number;
  imageData: string;
  analysis?: PhysiqueAnalysis;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Goal {
  id: string;
  userId: string;
  title: string;
  currentValue: number;
  targetValue: number;
  unit: string;
  autoMetric: GoalAutoMetric;
  completed: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Task {
  id: string;
  userId: string;
  title: string;
  priority: TaskPriority;
  completed: boolean;
  dateKey: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}
