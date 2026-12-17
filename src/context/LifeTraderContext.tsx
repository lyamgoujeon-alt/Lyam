import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  EmailAuthProvider,
  User,
  createUserWithEmailAndPassword,
  deleteUser,
  onAuthStateChanged,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut as firebaseSignOut,
  updateProfile,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../lib/firebase';
import { computeSleepDurationMinutes, createId, toDateKey } from '../lib/date';
import {
  computePersonalizedTargets,
  type GeneratedProgramTemplate,
  type OnboardingInput,
} from '../lib/programGenerator';
import {
  fetchCoachProgram,
  saveCoachError,
  saveCoachMeta,
  saveCoachNote,
  saveProgramMode,
  type CoachPlanMeta,
} from '../lib/coach';
import {
  loadLocalSports,
  loadLocalTrainingDays,
  sanitizeSports,
  sanitizeTrainingDays,
  saveLocalSports,
  saveLocalTrainingDays,
} from '../lib/sports';
import type {
  AppTab,
  BodyMetric,
  DailyLog,
  Goal,
  GoalAutoMetric,
  Habit,
  MealEntry,
  MealType,
  PhysiqueAnalysis,
  ProgramExercise,
  ProgressPhoto,
  ReminderSettings,
  SportEntry,
  Task,
  TaskPriority,
  UserProfile,
  WorkoutExerciseLog,
  WorkoutProgram,
  WorkoutSession,
} from '../types';

interface LifeTraderContextValue {
  user: User | null;
  authLoading: boolean;
  dataReady: boolean;
  authError: string | null;
  activeTab: AppTab;
  setActiveTab: (tab: AppTab) => void;
  selectedDate: string;
  setSelectedDate: (dateKey: string) => void;
  pendingProgramToStart: WorkoutProgram | null;
  setPendingProgramToStart: (prog: WorkoutProgram | null) => void;
  pendingAdaptProgram: WorkoutProgram | null;
  setPendingAdaptProgram: (prog: WorkoutProgram | null) => void;
  showOnboardingOverride: boolean;
  setShowOnboardingOverride: (val: boolean) => void;
  profile: UserProfile | null;
  programs: WorkoutProgram[];
  workouts: WorkoutSession[];
  habits: Habit[];
  dailyLogs: Record<string, DailyLog>;
  meals: MealEntry[];
  bodyMetrics: BodyMetric[];
  progressPhotos: ProgressPhoto[];
  goals: Goal[];
  tasks: Task[];
  signInWithGoogle: () => Promise<void>;
  /** Compte e-mail créé mais pas encore vérifié (l'app reste bloquée tant que l'e-mail n'est pas confirmé). */
  pendingVerificationEmail: string | null;
  signUpWithEmail: (firstName: string, email: string, password: string) => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  checkEmailVerified: () => Promise<boolean>;
  clearAuthError: () => void;
  signOut: () => Promise<void>;
  /** programMode : 'ai' = généré par le coach, 'manual' = l'utilisateur crée lui-même ses séances, 'keep' = garder le programme actuel. */
  /** Renvoie le message d'erreur du coach IA si la génération a échoué, sinon null. */
  completeOnboarding: (
    input: OnboardingInput,
    programMode?: 'ai' | 'manual' | 'keep',
    focusNote?: string
  ) => Promise<string | null>;
  regenerateProgramWithCoach: (focusNote?: string, trainingDays?: number[]) => Promise<CoachPlanMeta | null>;
  updateProfileTargets: (updates: Partial<UserProfile>) => Promise<void>;
  updateReminders: (reminders: ReminderSettings) => Promise<void>;
  saveSports: (sports: SportEntry[]) => Promise<void>;
  saveTrainingDays: (days: number[]) => Promise<void>;
  deleteAccount: () => Promise<void>;
  addWater: (dateKey: string, deltaMl: number) => Promise<void>;
  saveSleep: (
    dateKey: string,
    bedtime: string,
    wakeTime: string,
    quality: number,
    note: string
  ) => Promise<void>;
  toggleHabitForDate: (dateKey: string, habitId: string) => Promise<void>;
  addHabit: (title: string, category: string) => Promise<void>;
  deleteHabit: (habitId: string) => Promise<void>;
  incrementPomodoro: (dateKey: string) => Promise<void>;
  addProgram: (
    name: string,
    subtitle: string,
    dayLabel: string,
    exercises: ProgramExercise[]
  ) => Promise<void>;
  deleteProgram: (programId: string) => Promise<void>;
  updateProgram: (
    programId: string,
    data: { name: string; subtitle: string; dayLabel: string; exercises: ProgramExercise[] }
  ) => Promise<void>;
  /** Supprime toutes les séances du programme (pour repartir de zéro). */
  clearPrograms: () => Promise<void>;
  saveWorkoutSession: (payload: {
    programId: string;
    programName: string;
    dateKey: string;
    durationSeconds: number;
    totalVolumeKg: number;
    totalSets: number;
    exercises: WorkoutExerciseLog[];
  }) => Promise<void>;
  deleteWorkoutSession: (workoutId: string) => Promise<void>;
  addMeal: (payload: {
    dateKey: string;
    mealType: MealType;
    name: string;
    portion: string;
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    analyzedByAi: boolean;
  }) => Promise<void>;
  deleteMeal: (mealId: string) => Promise<void>;
  addBodyMetric: (payload: {
    dateKey: string;
    weightKg: number;
    waistCm: number;
    chestCm: number;
    armCm: number;
    thighCm: number;
    bodyFatPct: number;
    note: string;
  }) => Promise<void>;
  deleteBodyMetric: (metricId: string) => Promise<void>;
  addProgressPhoto: (payload: {
    dateKey: string;
    label: string;
    weightKg: number;
    imageData: string;
  }) => Promise<void>;
  updateProgressPhotoAnalysis: (photoId: string, analysis: PhysiqueAnalysis) => Promise<void>;
  deleteProgressPhoto: (photoId: string) => Promise<void>;
  addGoal: (
    title: string,
    currentValue: number,
    targetValue: number,
    unit: string,
    autoMetric?: GoalAutoMetric
  ) => Promise<void>;
  updateGoalProgress: (goalId: string, nextValue: number) => Promise<void>;
  deleteGoal: (goalId: string) => Promise<void>;
  addTask: (title: string, priority: TaskPriority, dateKey: string) => Promise<void>;
  toggleTask: (taskId: string) => Promise<void>;
  deleteTask: (taskId: string) => Promise<void>;
}

const LifeTraderContext = createContext<LifeTraderContextValue | null>(null);

const DEFAULT_REMINDERS: ReminderSettings = {
  hydrationEnabled: true,
  hydrationIntervalHours: 2,
  workoutEnabled: true,
  workoutTime: '18:00',
  sleepEnabled: true,
  sleepTime: '22:30',
};

function timestampMillis(value: unknown): number {
  if (!value || typeof value !== 'object') return Date.now();
  const v = value as { toMillis?: () => number; seconds?: number };
  if (typeof v.toMillis === 'function') return v.toMillis();
  if (typeof v.seconds === 'number') return v.seconds * 1000;
  return Date.now();
}

function authErrorCode(err: unknown): string {
  return err && typeof err === 'object' && 'code' in err ? String((err as { code: unknown }).code) : '';
}

const AUTH_ERRORS: Record<string, string> = {
  'auth/email-already-in-use': 'Un compte existe déjà avec cet e-mail. Connecte-toi (ou utilise Google si tu l’as créé avec).',
  'auth/invalid-email': 'Adresse e-mail invalide.',
  'auth/weak-password': 'Mot de passe trop faible : 8 caractères minimum.',
  'auth/password-does-not-meet-requirements': 'Mot de passe trop faible : 8 caractères minimum.',
  'auth/invalid-credential': 'E-mail ou mot de passe incorrect.',
  'auth/wrong-password': 'E-mail ou mot de passe incorrect.',
  'auth/user-not-found': 'Aucun compte avec cet e-mail.',
  'auth/user-disabled': 'Ce compte a été désactivé.',
  'auth/too-many-requests': 'Trop de tentatives. Patiente quelques minutes avant de réessayer.',
  'auth/network-request-failed': 'Connexion impossible. Vérifie ta connexion internet.',
  'auth/operation-not-allowed': 'Ce mode de connexion n’est pas activé pour le moment.',
  'auth/unauthorized-domain': 'Ce site n’est pas encore autorisé pour la connexion (domaine à ajouter dans Firebase).',
  'auth/popup-blocked': 'La fenêtre de connexion a été bloquée par le navigateur.',
};

function authErrorMessage(err: unknown): string {
  const code = authErrorCode(err);
  if (AUTH_ERRORS[code]) return AUTH_ERRORS[code];
  return err instanceof Error ? err.message : 'Erreur de connexion.';
}

export const LifeTraderProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [dataReady, setDataReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [pendingUser, setPendingUser] = useState<User | null>(null);
  const [activeTab, setActiveTab] = useState<AppTab>('dashboard');
  const [selectedDate, setSelectedDate] = useState<string>(() => toDateKey());
  const [pendingProgramToStart, setPendingProgramToStart] = useState<WorkoutProgram | null>(null);
  const [pendingAdaptProgram, setPendingAdaptProgram] = useState<WorkoutProgram | null>(null);
  const [showOnboardingOverride, setShowOnboardingOverride] = useState(false);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [programs, setPrograms] = useState<WorkoutProgram[]>([]);
  const [workouts, setWorkouts] = useState<WorkoutSession[]>([]);
  const [habits, setHabits] = useState<Habit[]>([]);
  const [dailyLogs, setDailyLogs] = useState<Record<string, DailyLog>>({});
  const [meals, setMeals] = useState<MealEntry[]>([]);
  const [bodyMetrics, setBodyMetrics] = useState<BodyMetric[]>([]);
  const [progressPhotos, setProgressPhotos] = useState<ProgressPhoto[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);

  const ensureUserBootstrapped = useCallback(async (firebaseUser: User) => {
    const userRef = doc(db, 'users', firebaseUser.uid);
    try {
      const snap = await getDoc(userRef);
      if (!snap.exists()) {
        const firstName = (firebaseUser.displayName || 'Athlète').split(' ')[0].slice(0, 60);
        const defaultProfile: UserProfile = {
          uid: firebaseUser.uid,
          displayName: (firebaseUser.displayName || 'Athlète').slice(0, 80),
          email: (firebaseUser.email || 'utilisateur@lifetracker.app').slice(0, 160),
          onboardingCompleted: false,
          firstName,
          age: 26,
          weightKg: 75,
          heightCm: 178,
          level: 'intermediate',
          primaryGoal: 'muscle_gain',
          sessionsPerWeek: 4,
          sessionDurationMin: 60,
          equipment: 'Salle complète',
          limitations: '',
          calorieTarget: 2400,
          proteinTarget: 165,
          carbsTarget: 250,
          fatTarget: 75,
          waterTargetMl: 2500,
          sleepTargetHours: 8,
          reminders: DEFAULT_REMINDERS,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        await setDoc(userRef, defaultProfile);

      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${firebaseUser.uid}`);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setAuthError(null);
      // Les règles Firestore exigent un e-mail vérifié : un compte e-mail non confirmé
      // reste sur l'écran de vérification, sans charger de données.
      if (nextUser && !nextUser.emailVerified) {
        setPendingUser(nextUser);
        setUser(null);
        setDataReady(false);
        setAuthLoading(false);
        return;
      }
      setPendingUser(null);
      setUser(nextUser);
      if (!nextUser) {
        setProfile(null);
        setPrograms([]);
        setWorkouts([]);
        setHabits([]);
        setDailyLogs({});
        setMeals([]);
        setBodyMetrics([]);
        setProgressPhotos([]);
        setGoals([]);
        setTasks([]);
        setDataReady(false);
        setAuthLoading(false);
        return;
      }

      try {
        await ensureUserBootstrapped(nextUser);
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Erreur d’initialisation');
      } finally {
        setAuthLoading(false);
      }
    });
    return () => unsub();
  }, [ensureUserBootstrapped]);

  useEffect(() => {
    if (!user) return;
    const uid = user.uid;

    const unsubProfile = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as Partial<UserProfile>;
          setProfile({
            uid,
            displayName: data.displayName || 'Athlète',
            email: data.email || user.email || 'utilisateur@lifetracker.app',
            onboardingCompleted: Boolean(data.onboardingCompleted),
            firstName: data.firstName || (data.displayName || 'Athlète').split(' ')[0],
            age: Number(data.age || 26),
            weightKg: Number(data.weightKg || 75),
            heightCm: Number(data.heightCm || 178),
            level: data.level || 'intermediate',
            primaryGoal: data.primaryGoal || 'muscle_gain',
            sessionsPerWeek: Number(data.sessionsPerWeek || 4),
            sessionDurationMin: Number(data.sessionDurationMin || 60),
            equipment: data.equipment || 'Salle complète',
            limitations: data.limitations || '',
            calorieTarget: Number(data.calorieTarget || 2400),
            proteinTarget: Number(data.proteinTarget || 165),
            carbsTarget: Number(data.carbsTarget || 250),
            fatTarget: Number(data.fatTarget || 75),
            waterTargetMl: Number(data.waterTargetMl || 2500),
            sleepTargetHours: Number(data.sleepTargetHours || 8),
            reminders: data.reminders || DEFAULT_REMINDERS,
            sports: Array.isArray(data.sports) ? data.sports : loadLocalSports(uid) || [],
            trainingDays: Array.isArray(data.trainingDays)
              ? sanitizeTrainingDays(data.trainingDays)
              : loadLocalTrainingDays(uid) || [],
            createdAt: data.createdAt,
            updatedAt: data.updatedAt,
          });
          setDataReady(true);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `users/${uid}`)
    );

    const unsubPrograms = onSnapshot(
      query(collection(db, 'users', uid, 'programs'), where('userId', '==', uid)),
      (snap) => {
        const items = snap.docs.map((d) => {
          const raw = d.data() as Omit<WorkoutProgram, 'id'>;
          return { id: d.id, ...raw, dayLabel: raw.dayLabel || '' };
        });
        items.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
        setPrograms(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/programs`)
    );

    const unsubWorkouts = onSnapshot(
      query(collection(db, 'users', uid, 'workouts'), where('userId', '==', uid)),
      (snap) => {
        const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<WorkoutSession, 'id'>) }));
        items.sort(
          (a, b) =>
            timestampMillis(b.createdAt) - timestampMillis(a.createdAt) ||
            b.dateKey.localeCompare(a.dateKey)
        );
        setWorkouts(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/workouts`)
    );

    const unsubHabits = onSnapshot(
      query(collection(db, 'users', uid, 'habits'), where('userId', '==', uid)),
      (snap) => {
        const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Habit, 'id'>) }));
        items.sort((a, b) => timestampMillis(a.createdAt) - timestampMillis(b.createdAt));
        setHabits(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/habits`)
    );

    const unsubLogs = onSnapshot(
      query(collection(db, 'users', uid, 'dailyLogs'), where('userId', '==', uid)),
      (snap) => {
        const map: Record<string, DailyLog> = {};
        snap.docs.forEach((d) => {
          map[d.id] = d.data() as DailyLog;
        });
        setDailyLogs(map);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/dailyLogs`)
    );

    const unsubMeals = onSnapshot(
      query(collection(db, 'users', uid, 'meals'), where('userId', '==', uid)),
      (snap) => {
        const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MealEntry, 'id'>) }));
        items.sort(
          (a, b) =>
            timestampMillis(b.createdAt) - timestampMillis(a.createdAt) ||
            b.dateKey.localeCompare(a.dateKey)
        );
        setMeals(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/meals`)
    );

    const unsubMetrics = onSnapshot(
      query(collection(db, 'users', uid, 'bodyMetrics'), where('userId', '==', uid)),
      (snap) => {
        const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<BodyMetric, 'id'>) }));
        items.sort(
          (a, b) =>
            b.dateKey.localeCompare(a.dateKey) ||
            timestampMillis(b.createdAt) - timestampMillis(a.createdAt)
        );
        setBodyMetrics(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/bodyMetrics`)
    );

    const unsubPhotos = onSnapshot(
      query(collection(db, 'users', uid, 'progressPhotos'), where('userId', '==', uid)),
      (snap) => {
        const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ProgressPhoto, 'id'>) }));
        items.sort(
          (a, b) =>
            timestampMillis(b.createdAt) - timestampMillis(a.createdAt) ||
            b.dateKey.localeCompare(a.dateKey)
        );
        setProgressPhotos(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/progressPhotos`)
    );

    const unsubGoals = onSnapshot(
      query(collection(db, 'users', uid, 'goals'), where('userId', '==', uid)),
      (snap) => {
        const items = snap.docs.map((d) => {
          const raw = d.data() as Omit<Goal, 'id'>;
          return { id: d.id, ...raw, autoMetric: raw.autoMetric || 'manual' };
        });
        items.sort((a, b) => timestampMillis(b.createdAt) - timestampMillis(a.createdAt));
        setGoals(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/goals`)
    );

    const unsubTasks = onSnapshot(
      query(collection(db, 'users', uid, 'tasks'), where('userId', '==', uid)),
      (snap) => {
        const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Task, 'id'>) }));
        items.sort(
          (a, b) =>
            timestampMillis(b.createdAt) - timestampMillis(a.createdAt) ||
            b.dateKey.localeCompare(a.dateKey)
        );
        setTasks(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/tasks`)
    );

    return () => {
      unsubProfile();
      unsubPrograms();
      unsubWorkouts();
      unsubHabits();
      unsubLogs();
      unsubMeals();
      unsubMetrics();
      unsubPhotos();
      unsubGoals();
      unsubTasks();
    };
  }, [user]);

  const signInWithGoogle = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code = authErrorCode(err);
      // Navigateurs intégrés (Instagram, TikTok…) ou pop-up bloquée : on passe par une redirection.
      if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
        try {
          await signInWithRedirect(auth, googleProvider);
          return;
        } catch (redirectErr) {
          setAuthError(authErrorMessage(redirectErr));
          return;
        }
      }
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return;
      setAuthError(authErrorMessage(err));
    }
  };

  const signUpWithEmail = async (firstName: string, email: string, password: string) => {
    setAuthError(null);
    try {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      const name = firstName.trim().slice(0, 60);
      if (name) await updateProfile(cred.user, { displayName: name });
      auth.languageCode = 'fr';
      await sendEmailVerification(cred.user);
    } catch (err) {
      setAuthError(authErrorMessage(err));
      throw err;
    }
  };

  const signInWithEmail = async (email: string, password: string) => {
    setAuthError(null);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (err) {
      setAuthError(authErrorMessage(err));
      throw err;
    }
  };

  const resetPassword = async (email: string) => {
    setAuthError(null);
    try {
      auth.languageCode = 'fr';
      await sendPasswordResetEmail(auth, email.trim());
    } catch (err) {
      setAuthError(authErrorMessage(err));
      throw err;
    }
  };

  const resendVerificationEmail = async () => {
    if (!pendingUser) return;
    setAuthError(null);
    try {
      auth.languageCode = 'fr';
      await sendEmailVerification(pendingUser);
    } catch (err) {
      setAuthError(authErrorMessage(err));
      throw err;
    }
  };

  /** Recharge le compte ; si l'e-mail est confirmé, ouvre l'app. */
  const checkEmailVerified = async () => {
    if (!pendingUser) return false;
    setAuthError(null);
    await reload(pendingUser);
    if (!pendingUser.emailVerified) return false;
    await pendingUser.getIdToken(true); // nouveau jeton avec email_verified = true
    const verified = pendingUser;
    setAuthLoading(true);
    setPendingUser(null);
    setUser(verified);
    try {
      await ensureUserBootstrapped(verified);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Erreur d’initialisation');
    } finally {
      setAuthLoading(false);
    }
    return true;
  };

  const signOut = async () => {
    setPendingUser(null);
    await firebaseSignOut(auth);
  };

  const completeOnboarding = async (
    input: OnboardingInput,
    programMode: 'ai' | 'manual' | 'keep' = 'ai',
    focusNote?: string
  ): Promise<string | null> => {
    if (!user || !profile) return null;
    const targets = computePersonalizedTargets(input);
    const cleanEquipment = input.equipment.trim().slice(0, 240) || 'Salle complète';
    const cleanLimitations = input.limitations.trim().slice(0, 240);
    const normalizedInput: OnboardingInput = {
      ...input,
      equipment: cleanEquipment,
      limitations: cleanLimitations,
    };

    // Plus de programme "standard" automatique : soit le vrai programme du coach IA,
    // soit rien (les séances actuelles sont conservées et l'erreur est affichée avec un bouton Réessayer).
    let adaptedPrograms: GeneratedProgramTemplate[] = [];
    let replacePrograms = programMode === 'manual';
    let coachFailure: string | null = null;
    if (programMode === 'manual') saveProgramMode(user.uid, 'manual');
    if (programMode === 'ai') {
      if (focusNote !== undefined) saveCoachNote(user.uid, focusNote);
      try {
        const coachResult = await fetchCoachProgram(normalizedInput, { focusNote, recentWorkouts: workouts });
        if (coachResult.programs.length > 0) {
          adaptedPrograms = coachResult.programs;
          replacePrograms = true;
          saveCoachMeta(user.uid, coachResult.meta);
        } else {
          coachFailure = 'Le coach IA n’a renvoyé aucune séance.';
        }
      } catch (err) {
        coachFailure = err instanceof Error ? err.message : 'Le coach IA n’a pas répondu.';
      }
      if (coachFailure) {
        console.warn('Coach IA indisponible :', coachFailure);
        saveCoachError(user.uid, coachFailure);
      }
    }

    if (input.sports) await saveSports(input.sports);
    if (input.trainingDays) await saveTrainingDays(input.trainingDays);
    const cleanFirst = input.firstName.trim().slice(0, 60) || 'Athlète';
    const path = `users/${user.uid}`;

    try {
      await updateDoc(doc(db, 'users', user.uid), {
        displayName: cleanFirst,
        email: profile.email,
        onboardingCompleted: true,
        firstName: cleanFirst,
        age: Math.min(120, Math.max(10, Math.round(input.age))),
        weightKg: Math.min(350, Math.max(25, Number(input.weightKg))),
        heightCm: Math.min(250, Math.max(100, Math.round(input.heightCm))),
        level: input.level,
        primaryGoal: input.primaryGoal,
        sessionsPerWeek: Math.min(7, Math.max(1, Math.round(input.sessionsPerWeek))),
        sessionDurationMin: Math.min(180, Math.max(15, Math.round(input.sessionDurationMin))),
        equipment: cleanEquipment,
        limitations: cleanLimitations,
        calorieTarget: targets.calorieTarget,
        proteinTarget: targets.proteinTarget,
        carbsTarget: targets.carbsTarget,
        fatTarget: targets.fatTarget,
        waterTargetMl: targets.waterTargetMl,
        sleepTargetHours: targets.sleepTargetHours,
        reminders: profile.reminders || DEFAULT_REMINDERS,
        updatedAt: serverTimestamp(),
      });

      const batch = writeBatch(db);
      // Nouveau programme (IA réussie ou page blanche) : on remplace l'ancien ; sinon on le conserve
      if (replacePrograms) {
        for (const existingProg of programs) {
          batch.delete(doc(db, 'users', user.uid, 'programs', existingProg.id));
        }
      }
      for (const prog of adaptedPrograms) {
        batch.set(doc(db, 'users', user.uid, 'programs', prog.id), {
          userId: user.uid,
          name: prog.name,
          subtitle: prog.subtitle,
          dayLabel: prog.dayLabel,
          exercises: prog.exercises,
          order: prog.order,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      // Log initial body weight
      const metricId = createId('met');
      batch.set(doc(db, 'users', user.uid, 'bodyMetrics', metricId), {
        userId: user.uid,
        dateKey: toDateKey(),
        weightKg: Math.min(350, Math.max(25, Number(input.weightKg))),
        waistCm: 0,
        chestCm: 0,
        armCm: 0,
        thighCm: 0,
        bodyFatPct: 0,
        note: 'Mesure initiale (onboarding)',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await batch.commit();
      setShowOnboardingOverride(false);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
    return coachFailure;
  };

  const regenerateProgramWithCoach = async (
    focusNote?: string,
    trainingDays?: number[]
  ): Promise<CoachPlanMeta | null> => {
    if (!user || !profile) return null;
    const input: OnboardingInput = {
      firstName: profile.firstName,
      age: profile.age,
      weightKg: bodyMetrics[0]?.weightKg ?? profile.weightKg,
      heightCm: profile.heightCm,
      level: profile.level,
      primaryGoal: profile.primaryGoal,
      sessionsPerWeek: profile.sessionsPerWeek,
      sessionDurationMin: profile.sessionDurationMin,
      equipment: profile.equipment,
      limitations: profile.limitations,
      sports: profile.sports,
      trainingDays: trainingDays ?? profile.trainingDays,
    };

    if (focusNote !== undefined) saveCoachNote(user.uid, focusNote);
    // Les erreurs du coach remontent à l'interface (message affiché à l'utilisateur)
    const result = await fetchCoachProgram(input, { focusNote, recentWorkouts: workouts });

    const path = `users/${user.uid}/programs`;
    try {
      const batch = writeBatch(db);
      for (const existingProg of programs) {
        batch.delete(doc(db, 'users', user.uid, 'programs', existingProg.id));
      }
      for (const prog of result.programs) {
        batch.set(doc(db, 'users', user.uid, 'programs', prog.id), {
          userId: user.uid,
          name: prog.name,
          subtitle: prog.subtitle,
          dayLabel: prog.dayLabel,
          exercises: prog.exercises,
          order: prog.order,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      saveCoachMeta(user.uid, result.meta);
      return result.meta;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
      return null;
    }
  };

  const updateProfileTargets = async (updates: Partial<UserProfile>) => {
    if (!user || !profile) return;
    const path = `users/${user.uid}`;
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        displayName: String(updates.displayName ?? profile.displayName).trim().slice(0, 80) || 'Athlète',
        email: String(updates.email ?? profile.email).trim().slice(0, 160),
        onboardingCompleted: updates.onboardingCompleted ?? profile.onboardingCompleted,
        firstName: String(updates.firstName ?? profile.firstName).trim().slice(0, 60),
        age: Math.min(120, Math.max(10, Number(updates.age ?? profile.age))),
        weightKg: Math.min(350, Math.max(25, Number(updates.weightKg ?? profile.weightKg))),
        heightCm: Math.min(250, Math.max(100, Number(updates.heightCm ?? profile.heightCm))),
        level: updates.level ?? profile.level,
        primaryGoal: updates.primaryGoal ?? profile.primaryGoal,
        sessionsPerWeek: Math.min(7, Math.max(1, Number(updates.sessionsPerWeek ?? profile.sessionsPerWeek))),
        sessionDurationMin: Math.min(180, Math.max(15, Number(updates.sessionDurationMin ?? profile.sessionDurationMin))),
        equipment: String(updates.equipment ?? profile.equipment).trim().slice(0, 240) || 'Salle complète',
        limitations: String(updates.limitations ?? profile.limitations).trim().slice(0, 240),
        calorieTarget: Math.min(10000, Math.max(800, Number(updates.calorieTarget ?? profile.calorieTarget))),
        proteinTarget: Math.min(600, Math.max(20, Number(updates.proteinTarget ?? profile.proteinTarget))),
        carbsTarget: Math.min(1500, Math.max(0, Number(updates.carbsTarget ?? profile.carbsTarget))),
        fatTarget: Math.min(500, Math.max(10, Number(updates.fatTarget ?? profile.fatTarget))),
        waterTargetMl: Math.min(10000, Math.max(500, Number(updates.waterTargetMl ?? profile.waterTargetMl))),
        sleepTargetHours: Math.min(16, Math.max(3, Number(updates.sleepTargetHours ?? profile.sleepTargetHours))),
        reminders: updates.reminders ?? profile.reminders ?? DEFAULT_REMINDERS,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  const updateReminders = async (reminders: ReminderSettings) => {
    await updateProfileTargets({ reminders });
  };

  /**
   * Enregistre la liste des sports. Copie locale systématique ; si les règles Firestore
   * déployées n'acceptent pas encore le champ `sports`, l'app continue avec la copie locale.
   */
  const saveSports = async (sports: SportEntry[]) => {
    if (!user) return;
    const clean = sanitizeSports(sports);
    saveLocalSports(user.uid, clean);
    setProfile((prev) => (prev ? { ...prev, sports: clean } : prev));
    try {
      await updateDoc(doc(db, 'users', user.uid), { sports: clean, updatedAt: serverTimestamp() });
    } catch (error) {
      console.warn('Sports enregistrés localement (règles Firestore à déployer) :', error);
    }
  };

  const saveTrainingDays = async (days: number[]) => {
    if (!user) return;
    const clean = sanitizeTrainingDays(days);
    saveLocalTrainingDays(user.uid, clean);
    setProfile((prev) => (prev ? { ...prev, trainingDays: clean } : prev));
    try {
      await updateDoc(doc(db, 'users', user.uid), { trainingDays: clean, updatedAt: serverTimestamp() });
    } catch (error) {
      console.warn('Jours enregistrés localement (règles Firestore à déployer) :', error);
    }
  };

  const deleteAccount = async () => {
    const currentUser = auth.currentUser;
    if (!currentUser) return;
    const uid = currentUser.uid;
    const subcollections = [
      'programs',
      'workouts',
      'habits',
      'dailyLogs',
      'meals',
      'bodyMetrics',
      'progressPhotos',
      'goals',
      'tasks',
    ];

    try {
      for (const colName of subcollections) {
        const snap = await getDocs(
          query(collection(db, 'users', uid, colName), where('userId', '==', uid))
        );
        if (!snap.empty) {
          const batch = writeBatch(db);
          snap.docs.forEach((d) => batch.delete(d.ref));
          await batch.commit();
        }
      }
      await deleteDoc(doc(db, 'users', uid));
      try {
        await deleteUser(currentUser);
      } catch (authErr: unknown) {
        if (
          authErr &&
          typeof authErr === 'object' &&
          'code' in authErr &&
          (authErr as { code: string }).code === 'auth/requires-recent-login'
        ) {
          const usesPassword = currentUser.providerData.some((p) => p.providerId === 'password');
          if (usesPassword && currentUser.email) {
            const password = window.prompt('Pour confirmer la suppression, saisis ton mot de passe :');
            if (!password) throw authErr;
            await reauthenticateWithCredential(
              currentUser,
              EmailAuthProvider.credential(currentUser.email, password)
            );
          } else {
            await reauthenticateWithPopup(currentUser, googleProvider);
          }
          await deleteUser(currentUser);
        } else {
          throw authErr;
        }
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `users/${uid}`);
    }
  };

  const buildEmptyLog = (uid: string, dateKey: string): DailyLog => ({
    userId: uid,
    dateKey,
    waterMl: 0,
    sleepBedtime: '23:00',
    sleepWakeTime: '07:00',
    sleepDurationMin: 0,
    sleepQuality: 0,
    sleepNote: '',
    completedHabitIds: [],
    pomodoroCount: 0,
  });

  const addWater = async (dateKey: string, deltaMl: number) => {
    if (!user) return;
    const existingLog = dailyLogs[dateKey];
    const nextWater = Math.min(20000, Math.max(0, (existingLog?.waterMl ?? 0) + deltaMl));
    const path = `users/${user.uid}/dailyLogs/${dateKey}`;
    try {
      if (!existingLog) {
        await setDoc(doc(db, 'users', user.uid, 'dailyLogs', dateKey), {
          ...buildEmptyLog(user.uid, dateKey),
          waterMl: nextWater,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(doc(db, 'users', user.uid, 'dailyLogs', dateKey), {
          waterMl: nextWater,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  };

  const saveSleep = async (
    dateKey: string,
    bedtime: string,
    wakeTime: string,
    quality: number,
    note: string
  ) => {
    if (!user) return;
    const existingLog = dailyLogs[dateKey];
    const durationMin = computeSleepDurationMinutes(bedtime, wakeTime);
    const cleanBed = bedtime.slice(0, 10);
    const cleanWake = wakeTime.slice(0, 10);
    const cleanQuality = Math.min(5, Math.max(0, Math.round(quality)));
    const cleanNote = note.trim().slice(0, 240);
    const path = `users/${user.uid}/dailyLogs/${dateKey}`;
    try {
      if (!existingLog) {
        await setDoc(doc(db, 'users', user.uid, 'dailyLogs', dateKey), {
          ...buildEmptyLog(user.uid, dateKey),
          sleepBedtime: cleanBed,
          sleepWakeTime: cleanWake,
          sleepDurationMin: durationMin,
          sleepQuality: cleanQuality,
          sleepNote: cleanNote,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(doc(db, 'users', user.uid, 'dailyLogs', dateKey), {
          sleepBedtime: cleanBed,
          sleepWakeTime: cleanWake,
          sleepDurationMin: durationMin,
          sleepQuality: cleanQuality,
          sleepNote: cleanNote,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  };

  const toggleHabitForDate = async (dateKey: string, habitId: string) => {
    if (!user) return;
    const existingLog = dailyLogs[dateKey];
    const current = existingLog?.completedHabitIds ?? [];
    const next = current.includes(habitId)
      ? current.filter((id) => id !== habitId)
      : [...current, habitId].slice(0, 50);
    const path = `users/${user.uid}/dailyLogs/${dateKey}`;
    try {
      if (!existingLog) {
        await setDoc(doc(db, 'users', user.uid, 'dailyLogs', dateKey), {
          ...buildEmptyLog(user.uid, dateKey),
          completedHabitIds: next,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(doc(db, 'users', user.uid, 'dailyLogs', dateKey), {
          completedHabitIds: next,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  };

  const addHabit = async (title: string, category: string) => {
    if (!user) return;
    const id = createId('hab');
    const path = `users/${user.uid}/habits/${id}`;
    try {
      await setDoc(doc(db, 'users', user.uid, 'habits', id), {
        userId: user.uid,
        title: title.trim().slice(0, 80),
        category: category.trim().slice(0, 40) || 'Quotidien',
        archived: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  };

  const deleteHabit = async (habitId: string) => {
    if (!user) return;
    const path = `users/${user.uid}/habits/${habitId}`;
    try {
      await deleteDoc(doc(db, 'users', user.uid, 'habits', habitId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  };

  const incrementPomodoro = async (dateKey: string) => {
    if (!user) return;
    const existingLog = dailyLogs[dateKey];
    const nextCount = Math.min(100, (existingLog?.pomodoroCount ?? 0) + 1);
    const path = `users/${user.uid}/dailyLogs/${dateKey}`;
    try {
      if (!existingLog) {
        await setDoc(doc(db, 'users', user.uid, 'dailyLogs', dateKey), {
          ...buildEmptyLog(user.uid, dateKey),
          pomodoroCount: nextCount,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(doc(db, 'users', user.uid, 'dailyLogs', dateKey), {
          pomodoroCount: nextCount,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  };

  const addProgram = async (
    name: string,
    subtitle: string,
    dayLabel: string,
    exercises: ProgramExercise[]
  ) => {
    if (!user) return;
    const id = createId('prog');
    const path = `users/${user.uid}/programs/${id}`;
    try {
      await setDoc(doc(db, 'users', user.uid, 'programs', id), {
        userId: user.uid,
        name: name.trim().slice(0, 80),
        subtitle: subtitle.trim().slice(0, 120),
        dayLabel: dayLabel.trim().slice(0, 40),
        exercises: exercises.slice(0, 25),
        order: programs.length,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  };

  const updateProgram = async (
    programId: string,
    data: { name: string; subtitle: string; dayLabel: string; exercises: ProgramExercise[] }
  ) => {
    if (!user) return;
    const path = `users/${user.uid}/programs/${programId}`;
    try {
      await updateDoc(doc(db, 'users', user.uid, 'programs', programId), {
        name: data.name.trim().slice(0, 80) || 'Séance',
        subtitle: data.subtitle.trim().slice(0, 120),
        dayLabel: data.dayLabel.trim().slice(0, 40),
        exercises: data.exercises.slice(0, 25),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  const clearPrograms = async () => {
    if (!user || programs.length === 0) return;
    const batch = writeBatch(db);
    for (const p of programs) batch.delete(doc(db, 'users', user.uid, 'programs', p.id));
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `users/${user.uid}/programs`);
    }
  };

  const deleteProgram = async (programId: string) => {
    if (!user) return;
    const path = `users/${user.uid}/programs/${programId}`;
    try {
      await deleteDoc(doc(db, 'users', user.uid, 'programs', programId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  };

  const saveWorkoutSession = async (payload: {
    programId: string;
    programName: string;
    dateKey: string;
    durationSeconds: number;
    totalVolumeKg: number;
    totalSets: number;
    exercises: WorkoutExerciseLog[];
  }) => {
    if (!user) return;
    const id = createId('wrk');
    const path = `users/${user.uid}/workouts/${id}`;
    try {
      await setDoc(doc(db, 'users', user.uid, 'workouts', id), {
        userId: user.uid,
        programId: payload.programId.slice(0, 128),
        programName: payload.programName.trim().slice(0, 80),
        dateKey: payload.dateKey,
        durationSeconds: Math.min(86400, Math.max(0, Math.round(payload.durationSeconds))),
        totalVolumeKg: Math.min(1000000, Math.max(0, Math.round(payload.totalVolumeKg))),
        totalSets: Math.min(500, Math.max(0, Math.round(payload.totalSets))),
        exercises: payload.exercises.slice(0, 30),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  };

  const deleteWorkoutSession = async (workoutId: string) => {
    if (!user) return;
    const path = `users/${user.uid}/workouts/${workoutId}`;
    try {
      await deleteDoc(doc(db, 'users', user.uid, 'workouts', workoutId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  };

  const addMeal = async (payload: {
    dateKey: string;
    mealType: MealType;
    name: string;
    portion: string;
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    analyzedByAi: boolean;
  }) => {
    if (!user) return;
    const id = createId('meal');
    const path = `users/${user.uid}/meals/${id}`;
    try {
      await setDoc(doc(db, 'users', user.uid, 'meals', id), {
        userId: user.uid,
        dateKey: payload.dateKey,
        mealType: payload.mealType,
        name: payload.name.trim().slice(0, 100),
        portion: payload.portion.trim().slice(0, 60) || '1 portion',
        calories: Math.min(15000, Math.max(0, Math.round(payload.calories))),
        protein: Math.min(1000, Math.max(0, Math.round(payload.protein))),
        carbs: Math.min(1500, Math.max(0, Math.round(payload.carbs))),
        fat: Math.min(1000, Math.max(0, Math.round(payload.fat))),
        analyzedByAi: payload.analyzedByAi,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  };

  const deleteMeal = async (mealId: string) => {
    if (!user) return;
    const path = `users/${user.uid}/meals/${mealId}`;
    try {
      await deleteDoc(doc(db, 'users', user.uid, 'meals', mealId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  };

  const addBodyMetric = async (payload: {
    dateKey: string;
    weightKg: number;
    waistCm: number;
    chestCm: number;
    armCm: number;
    thighCm: number;
    bodyFatPct: number;
    note: string;
  }) => {
    if (!user) return;
    const id = createId('met');
    const path = `users/${user.uid}/bodyMetrics/${id}`;
    try {
      await setDoc(doc(db, 'users', user.uid, 'bodyMetrics', id), {
        userId: user.uid,
        dateKey: payload.dateKey,
        weightKg: Math.min(350, Math.max(25, Number(payload.weightKg))),
        waistCm: Math.min(250, Math.max(0, Number(payload.waistCm || 0))),
        chestCm: Math.min(250, Math.max(0, Number(payload.chestCm || 0))),
        armCm: Math.min(120, Math.max(0, Number(payload.armCm || 0))),
        thighCm: Math.min(150, Math.max(0, Number(payload.thighCm || 0))),
        bodyFatPct: Math.min(70, Math.max(0, Number(payload.bodyFatPct || 0))),
        note: payload.note.trim().slice(0, 200),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      // Sync latest weight to profile if today
      if (profile && payload.dateKey === toDateKey()) {
        await updateProfileTargets({ weightKg: payload.weightKg });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  };

  const deleteBodyMetric = async (metricId: string) => {
    if (!user) return;
    const path = `users/${user.uid}/bodyMetrics/${metricId}`;
    try {
      await deleteDoc(doc(db, 'users', user.uid, 'bodyMetrics', metricId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  };

  const addProgressPhoto = async (payload: {
    dateKey: string;
    label: string;
    weightKg: number;
    imageData: string;
  }) => {
    if (!user) return;
    const id = createId('pho');
    const path = `users/${user.uid}/progressPhotos/${id}`;
    try {
      await setDoc(doc(db, 'users', user.uid, 'progressPhotos', id), {
        userId: user.uid,
        dateKey: payload.dateKey,
        label: payload.label.trim().slice(0, 60) || 'Progression',
        weightKg: Math.min(350, Math.max(0, Number(payload.weightKg || 0))),
        imageData: payload.imageData.slice(0, 350000),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  };

  const updateProgressPhotoAnalysis = async (photoId: string, analysis: PhysiqueAnalysis) => {
    if (!user) return;
    const path = `users/${user.uid}/progressPhotos/${photoId}`;
    const safeList = (arr: string[], fallback: string[]) => {
      const cleaned = (arr || [])
        .map((s) => String(s || '').trim().slice(0, 140))
        .filter(Boolean)
        .slice(0, 6);
      return cleaned.length > 0 ? cleaned : fallback;
    };
    const sanitized: PhysiqueAnalysis = {
      overallScore: Math.min(100, Math.max(0, Math.round(Number(analysis.overallScore || 0)))),
      symmetryScore: Math.min(100, Math.max(0, Math.round(Number(analysis.symmetryScore || 0)))),
      bodyFatEstimate: String(analysis.bodyFatEstimate || '—').trim().slice(0, 40) || '—',
      summary: String(analysis.summary || 'Évaluation complétée.').trim().slice(0, 480) || 'Évaluation complétée.',
      strengths: safeList(analysis.strengths, ['Structure générale']),
      weaknesses: safeList(analysis.weaknesses, ['Axes d’amélioration à cibler']),
      recommendations: safeList(analysis.recommendations, ['Poursuivre la progression']),
      analyzedAt: String(analysis.analyzedAt || toDateKey()).trim().slice(0, 40) || toDateKey(),
    };
    try {
      await updateDoc(doc(db, 'users', user.uid, 'progressPhotos', photoId), {
        analysis: sanitized,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  const deleteProgressPhoto = async (photoId: string) => {
    if (!user) return;
    const path = `users/${user.uid}/progressPhotos/${photoId}`;
    try {
      await deleteDoc(doc(db, 'users', user.uid, 'progressPhotos', photoId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  };

  const addGoal = async (
    title: string,
    currentValue: number,
    targetValue: number,
    unit: string,
    autoMetric: GoalAutoMetric = 'manual'
  ) => {
    if (!user) return;
    const id = createId('goal');
    const safeTarget = Math.max(1, targetValue);
    const path = `users/${user.uid}/goals/${id}`;
    try {
      await setDoc(doc(db, 'users', user.uid, 'goals', id), {
        userId: user.uid,
        title: title.trim().slice(0, 100),
        currentValue,
        targetValue: safeTarget,
        unit: unit.trim().slice(0, 24) || 'pts',
        autoMetric,
        completed: currentValue >= safeTarget,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  };

  const updateGoalProgress = async (goalId: string, nextValue: number) => {
    if (!user) return;
    const goal = goals.find((g) => g.id === goalId);
    if (!goal) return;
    const path = `users/${user.uid}/goals/${goalId}`;
    try {
      await updateDoc(doc(db, 'users', user.uid, 'goals', goalId), {
        currentValue: nextValue,
        completed: nextValue >= goal.targetValue,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  const deleteGoal = async (goalId: string) => {
    if (!user) return;
    const path = `users/${user.uid}/goals/${goalId}`;
    try {
      await deleteDoc(doc(db, 'users', user.uid, 'goals', goalId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  };

  const addTask = async (title: string, priority: TaskPriority, dateKey: string) => {
    if (!user) return;
    const id = createId('task');
    const path = `users/${user.uid}/tasks/${id}`;
    try {
      await setDoc(doc(db, 'users', user.uid, 'tasks', id), {
        userId: user.uid,
        title: title.trim().slice(0, 120),
        priority,
        completed: false,
        dateKey,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  };

  const toggleTask = async (taskId: string) => {
    if (!user) return;
    const task = tasks.find((t) => t.id === taskId);
    if (!task) return;
    const path = `users/${user.uid}/tasks/${taskId}`;
    try {
      await updateDoc(doc(db, 'users', user.uid, 'tasks', taskId), {
        completed: !task.completed,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  const deleteTask = async (taskId: string) => {
    if (!user) return;
    const path = `users/${user.uid}/tasks/${taskId}`;
    try {
      await deleteDoc(doc(db, 'users', user.uid, 'tasks', taskId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  };

  return (
    <LifeTraderContext.Provider
      value={{
        user,
        authLoading,
        dataReady,
        authError,
        activeTab,
        setActiveTab,
        selectedDate,
        setSelectedDate,
        pendingProgramToStart,
        setPendingProgramToStart,
        pendingAdaptProgram,
        setPendingAdaptProgram,
        showOnboardingOverride,
        setShowOnboardingOverride,
        profile,
        programs,
        workouts,
        habits,
        dailyLogs,
        meals,
        bodyMetrics,
        progressPhotos,
        goals,
        tasks,
        signInWithGoogle,
        pendingVerificationEmail: pendingUser?.email || null,
        signUpWithEmail,
        signInWithEmail,
        resetPassword,
        resendVerificationEmail,
        checkEmailVerified,
        clearAuthError: () => setAuthError(null),
        signOut,
        completeOnboarding,
        regenerateProgramWithCoach,
        updateProfileTargets,
        updateReminders,
        saveSports,
        saveTrainingDays,
        deleteAccount,
        addWater,
        saveSleep,
        toggleHabitForDate,
        addHabit,
        deleteHabit,
        incrementPomodoro,
        addProgram,
        deleteProgram,
        updateProgram,
        clearPrograms,
        saveWorkoutSession,
        deleteWorkoutSession,
        addMeal,
        deleteMeal,
        addBodyMetric,
        deleteBodyMetric,
        addProgressPhoto,
        updateProgressPhotoAnalysis,
        deleteProgressPhoto,
        addGoal,
        updateGoalProgress,
        deleteGoal,
        addTask,
        toggleTask,
        deleteTask,
      }}
    >
      {children}
    </LifeTraderContext.Provider>
  );
};

export function useLifeTrader() {
  const ctx = useContext(LifeTraderContext);
  if (!ctx) throw new Error('useLifeTrader must be used within LifeTraderProvider');
  return ctx;
}
