import React, { useEffect, useState } from 'react';
import {
  Bell,
  Download,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { useLifeTrader } from '../context/LifeTraderContext';
import { toDateKey } from '../lib/date';
import { PWAInstallButton } from './PWAInstallButton';
import type { ReminderSettings } from '../types';

export const SettingsView: React.FC = () => {
  const {
    user,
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
    updateProfileTargets,
    updateReminders,
    setShowOnboardingOverride,
    signOut,
    deleteAccount,
  } = useLifeTrader();

  const [firstName, setFirstName] = useState(profile?.firstName || '');
  const [calorieTarget, setCalorieTarget] = useState(String(profile?.calorieTarget || 2400));
  const [proteinTarget, setProteinTarget] = useState(String(profile?.proteinTarget || 165));
  const [carbsTarget, setCarbsTarget] = useState(String(profile?.carbsTarget || 250));
  const [fatTarget, setFatTarget] = useState(String(profile?.fatTarget || 75));
  const [waterTargetMl, setWaterTargetMl] = useState(String(profile?.waterTargetMl || 2500));
  const [sleepTargetHours, setSleepTargetHours] = useState(String(profile?.sleepTargetHours || 8));
  const [savedBanner, setSavedBanner] = useState(false);

  // Reminders state
  const [reminders, setReminders] = useState<ReminderSettings>(
    profile?.reminders || {
      hydrationEnabled: true,
      hydrationIntervalHours: 2,
      workoutEnabled: true,
      workoutTime: '18:00',
      sleepEnabled: true,
      sleepTime: '22:30',
    }
  );
  const [remindersSaved, setRemindersSaved] = useState(false);
  const [notifStatus, setNotifStatus] = useState<string>(
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );

  // Account deletion modal
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    if (!profile) return;
    setFirstName(profile.firstName);
    setCalorieTarget(String(profile.calorieTarget));
    setProteinTarget(String(profile.proteinTarget));
    setCarbsTarget(String(profile.carbsTarget));
    setFatTarget(String(profile.fatTarget));
    setWaterTargetMl(String(profile.waterTargetMl));
    setSleepTargetHours(String(profile.sleepTargetHours));
    if (profile.reminders) setReminders(profile.reminders);
  }, [profile]);

  const handleSaveTargets = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateProfileTargets({
      firstName,
      displayName: firstName || profile?.displayName || 'Athlète',
      calorieTarget: Number(calorieTarget) || 2400,
      proteinTarget: Number(proteinTarget) || 165,
      carbsTarget: Number(carbsTarget) || 250,
      fatTarget: Number(fatTarget) || 75,
      waterTargetMl: Number(waterTargetMl) || 2500,
      sleepTargetHours: Number(sleepTargetHours) || 8,
    });
    setSavedBanner(true);
    setTimeout(() => setSavedBanner(false), 2000);
  };

  const handleSaveReminders = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateReminders(reminders);
    setRemindersSaved(true);
    setTimeout(() => setRemindersSaved(false), 2000);
  };

  const handleRequestNotifications = async () => {
    if (typeof Notification === 'undefined') return;
    const perm = await Notification.requestPermission();
    setNotifStatus(perm);
  };

  const handleExportJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      app: 'LifeTracker',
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
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lifetracker-export-${toDateKey()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleConfirmDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (deleteConfirmText.trim().toUpperCase() !== 'SUPPRIMER' || deleting) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteAccount();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Erreur lors de la suppression');
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
          Paramètres
        </h1>
        <p className="text-xs text-[#71717A]">
          Profil, configuration des rappels, export JSON et gestion du compte
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Profile, Targets & Reminders */}
        <div className="lg:col-span-7 space-y-5">
          <section className="rounded-2xl bg-[#0A0A0A] border border-[#1F1F1F] p-5 space-y-5">
            <div className="flex items-center justify-between gap-3 pb-4 border-b border-[#1F1F1F]">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-[#A1A1AA] shrink-0" />
                  <h2 className="font-display text-lg font-semibold text-white truncate">
                    {profile?.firstName || user?.displayName || 'Athlète'}
                  </h2>
                </div>
                <p className="text-xs text-[#71717A] truncate mt-0.5">{user?.email}</p>
              </div>
              <button
                type="button"
                onClick={signOut}
                className="min-h-[40px] px-3.5 rounded-xl border border-[#27272A] bg-[#111111] text-xs font-medium text-white flex items-center gap-1.5 hover:border-white transition-colors whitespace-nowrap shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Déconnexion</span>
              </button>
            </div>

            <form onSubmit={handleSaveTargets} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1.5">
                  <span className="text-xs text-[#71717A]">Prénom</span>
                  <input
                    type="text"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    maxLength={60}
                    className="w-full h-11 px-3 rounded-xl bg-[#111111] border border-[#27272A] text-sm text-white focus:outline-none focus:border-white"
                  />
                </label>
                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={() => setShowOnboardingOverride(true)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[#27272A] bg-[#111111] text-xs font-medium text-[#A1A1AA] hover:text-white hover:border-white flex items-center justify-center gap-2 transition-colors"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Recalculer le programme</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <label className="space-y-1.5">
                  <span className="text-xs text-[#71717A]">Calories (kcal)</span>
                  <input
                    type="number"
                    min="800"
                    max="10000"
                    value={calorieTarget}
                    onChange={(e) => setCalorieTarget(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl bg-[#111111] border border-[#27272A] font-mono-num text-sm font-bold text-white focus:outline-none focus:border-white"
                  />
                </label>
                <label className="space-y-1.5">
                  <span className="text-xs text-[#71717A]">Protéines (g)</span>
                  <input
                    type="number"
                    min="20"
                    max="600"
                    value={proteinTarget}
                    onChange={(e) => setProteinTarget(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl bg-[#111111] border border-[#27272A] font-mono-num text-sm font-bold text-white focus:outline-none focus:border-white"
                  />
                </label>
                <label className="space-y-1.5">
                  <span className="text-xs text-[#71717A]">Glucides (g)</span>
                  <input
                    type="number"
                    min="0"
                    max="1500"
                    value={carbsTarget}
                    onChange={(e) => setCarbsTarget(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl bg-[#111111] border border-[#27272A] font-mono-num text-sm font-bold text-white focus:outline-none focus:border-white"
                  />
                </label>
                <label className="space-y-1.5">
                  <span className="text-xs text-[#71717A]">Lipides (g)</span>
                  <input
                    type="number"
                    min="10"
                    max="500"
                    value={fatTarget}
                    onChange={(e) => setFatTarget(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl bg-[#111111] border border-[#27272A] font-mono-num text-sm font-bold text-white focus:outline-none focus:border-white"
                  />
                </label>
                <label className="space-y-1.5">
                  <span className="text-xs text-[#71717A]">Eau (ml)</span>
                  <input
                    type="number"
                    min="500"
                    max="10000"
                    step="250"
                    value={waterTargetMl}
                    onChange={(e) => setWaterTargetMl(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl bg-[#111111] border border-[#27272A] font-mono-num text-sm font-bold text-white focus:outline-none focus:border-white"
                  />
                </label>
                <label className="space-y-1.5">
                  <span className="text-xs text-[#71717A]">Sommeil (h)</span>
                  <input
                    type="number"
                    min="3"
                    max="16"
                    step="0.5"
                    value={sleepTargetHours}
                    onChange={(e) => setSleepTargetHours(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl bg-[#111111] border border-[#27272A] font-mono-num text-sm font-bold text-white focus:outline-none focus:border-white"
                  />
                </label>
              </div>

              <button
                type="submit"
                className="w-full min-h-[46px] rounded-xl bg-white text-black text-sm font-semibold active:scale-[0.98] transition-transform"
              >
                {savedBanner ? 'Objectifs enregistrés' : 'Enregistrer le profil'}
              </button>
            </form>
          </section>

          {/* Reminders Configuration */}
          <section className="rounded-2xl bg-[#0A0A0A] border border-[#1F1F1F] p-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-[#A1A1AA]" />
                <h2 className="font-display text-lg font-semibold text-white">Rappels quotidiens</h2>
              </div>
              {notifStatus !== 'granted' && notifStatus !== 'unsupported' && (
                <button
                  type="button"
                  onClick={handleRequestNotifications}
                  className="text-xs text-[#A1A1AA] hover:text-white underline underline-offset-4"
                >
                  Autoriser notifications
                </button>
              )}
            </div>

            <form onSubmit={handleSaveReminders} className="space-y-3">
              <div className="p-3.5 rounded-xl bg-[#111111] border border-[#1F1F1F] flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-white">Rappel hydratation</p>
                  <p className="text-xs text-[#71717A]">Toutes les {reminders.hydrationIntervalHours} heures</p>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={reminders.hydrationIntervalHours}
                    onChange={(e) =>
                      setReminders((r) => ({ ...r, hydrationIntervalHours: Number(e.target.value) }))
                    }
                    className="h-9 px-2 rounded-lg bg-black border border-[#27272A] font-mono-num text-xs text-white"
                  >
                    {[1, 2, 3, 4].map((h) => (
                      <option key={h} value={h}>
                        {h}h
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() =>
                      setReminders((r) => ({ ...r, hydrationEnabled: !r.hydrationEnabled }))
                    }
                    className={`min-h-[36px] px-3 rounded-lg border text-xs font-semibold transition-colors ${
                      reminders.hydrationEnabled
                        ? 'bg-white text-black border-white'
                        : 'bg-black text-[#71717A] border-[#27272A]'
                    }`}
                  >
                    {reminders.hydrationEnabled ? 'Actif' : 'Off'}
                  </button>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-[#111111] border border-[#1F1F1F] flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-white">Rappel séance sport</p>
                  <p className="text-xs text-[#71717A]">Heure prévue d’entraînement</p>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="time"
                    value={reminders.workoutTime}
                    onChange={(e) => setReminders((r) => ({ ...r, workoutTime: e.target.value }))}
                    className="h-9 px-2 rounded-lg bg-black border border-[#27272A] font-mono-num text-xs text-white"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setReminders((r) => ({ ...r, workoutEnabled: !r.workoutEnabled }))
                    }
                    className={`min-h-[36px] px-3 rounded-lg border text-xs font-semibold transition-colors ${
                      reminders.workoutEnabled
                        ? 'bg-white text-black border-white'
                        : 'bg-black text-[#71717A] border-[#27272A]'
                    }`}
                  >
                    {reminders.workoutEnabled ? 'Actif' : 'Off'}
                  </button>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-[#111111] border border-[#1F1F1F] flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-white">Rappel coucher</p>
                  <p className="text-xs text-[#71717A]">Préparation au sommeil</p>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="time"
                    value={reminders.sleepTime}
                    onChange={(e) => setReminders((r) => ({ ...r, sleepTime: e.target.value }))}
                    className="h-9 px-2 rounded-lg bg-black border border-[#27272A] font-mono-num text-xs text-white"
                  />
                  <button
                    type="button"
                    onClick={() => setReminders((r) => ({ ...r, sleepEnabled: !r.sleepEnabled }))}
                    className={`min-h-[36px] px-3 rounded-lg border text-xs font-semibold transition-colors ${
                      reminders.sleepEnabled
                        ? 'bg-white text-black border-white'
                        : 'bg-black text-[#71717A] border-[#27272A]'
                    }`}
                  >
                    {reminders.sleepEnabled ? 'Actif' : 'Off'}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                className="w-full min-h-[44px] rounded-xl bg-[#111111] border border-[#27272A] hover:border-white text-white text-xs font-semibold transition-colors"
              >
                {remindersSaved ? 'Rappels enregistrés' : 'Enregistrer les rappels'}
              </button>
            </form>
          </section>
        </div>

        {/* Right: PWA, Export, Security & Account Deletion */}
        <div className="lg:col-span-5 space-y-5">
          <section className="rounded-2xl bg-[#0A0A0A] border border-[#1F1F1F] p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-[#A1A1AA]" />
              <h2 className="font-display text-lg font-semibold text-white">Application iPhone &amp; PWA</h2>
            </div>
            <p className="text-xs text-[#A1A1AA] leading-relaxed">
              Installez LifeTracker sur l’écran d’accueil pour une expérience plein écran native et une mise en cache hors ligne.
            </p>
            <PWAInstallButton />
          </section>

          <section className="rounded-2xl bg-[#0A0A0A] border border-[#1F1F1F] p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Download className="w-4 h-4 text-[#A1A1AA]" />
              <h2 className="font-display text-lg font-semibold text-white">Export JSON complet</h2>
            </div>
            <p className="text-xs text-[#A1A1AA] leading-relaxed">
              Téléchargez toutes vos données (séances, programmes, habitudes, sommeil, repas, mensurations, objectifs et tâches).
            </p>
            <div className="text-xs font-mono-num text-[#71717A] flex flex-wrap gap-x-3 gap-y-1">
              <span>{workouts.length} séances</span>
              <span>·</span>
              <span>{meals.length} repas</span>
              <span>·</span>
              <span>{bodyMetrics.length} pesées</span>
              <span>·</span>
              <span>{progressPhotos.length} photos</span>
            </div>
            <button
              type="button"
              onClick={handleExportJson}
              className="w-full min-h-[46px] rounded-xl bg-[#111111] border border-[#27272A] text-white text-sm font-semibold flex items-center justify-center gap-2 hover:border-white transition-colors"
            >
              <Download className="w-4 h-4" />
              <span>Exporter en JSON</span>
            </button>
          </section>

          <section className="rounded-2xl bg-[#0A0A0A] border border-[#1F1F1F] p-5 space-y-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#A1A1AA]" />
              <h2 className="font-display text-base font-semibold text-white">Sécurité &amp; Suppression</h2>
            </div>
            <p className="text-xs text-[#71717A] leading-relaxed">
              Données isolées sous votre identifiant Firebase ({user?.uid.slice(0, 8)}...). Vous pouvez supprimer définitivement votre compte et l’ensemble de vos archives à tout moment.
            </p>
            <button
              type="button"
              onClick={() => setShowDeleteModal(true)}
              className="w-full min-h-[44px] rounded-xl border border-[#27272A] bg-black text-xs font-semibold text-[#A1A1AA] hover:text-white hover:border-white flex items-center justify-center gap-2 transition-colors"
            >
              <Trash2 className="w-4 h-4" />
              <span>Supprimer mon compte</span>
            </button>
          </section>
        </div>
      </div>

      {/* Delete Account Confirmation Modal */}
      {showDeleteModal && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/85 backdrop-blur-sm p-4"
          onClick={() => setShowDeleteModal(false)}
        >
          <form
            onSubmit={handleConfirmDeleteAccount}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-[#0A0A0A] border border-[#27272A] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-white">
                Supprimer définitivement le compte
              </h3>
              <button
                type="button"
                onClick={() => setShowDeleteModal(false)}
                aria-label="Fermer"
                className="min-h-[38px] min-w-[38px] flex items-center justify-center text-[#71717A] hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-[#A1A1AA] leading-relaxed">
              Cette action efface irréversiblement toutes vos séances, habitudes, photos, mesures et votre profil Firebase. Tapez <strong className="text-white">SUPPRIMER</strong> pour confirmer.
            </p>

            <input
              type="text"
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              placeholder="SUPPRIMER"
              className="w-full h-11 px-3 rounded-xl bg-black border border-[#27272A] text-sm font-mono-num text-white focus:outline-none focus:border-white"
              required
            />

            {deleteError && <p className="text-xs text-[#A1A1AA]">{deleteError}</p>}

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setShowDeleteModal(false)}
                className="min-h-[44px] rounded-xl border border-[#27272A] text-xs font-medium text-white"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={deleteConfirmText.trim().toUpperCase() !== 'SUPPRIMER' || deleting}
                className="min-h-[44px] rounded-xl bg-white text-black text-xs font-semibold disabled:opacity-40"
              >
                {deleting ? 'Suppression...' : 'Confirmer'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
