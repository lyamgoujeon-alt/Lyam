import React, { Component } from 'react';
import {
  Dumbbell,
  House,
  Settings,
  TrendingUp,
  Utensils,
  WifiOff,
} from 'lucide-react';
import { LifeTraderProvider, useLifeTrader } from './context/LifeTraderContext';
import { AuthView } from './components/AuthView';
import { OnboardingView } from './components/OnboardingView';
import { DashboardView } from './components/DashboardView';
import { NutritionView } from './components/NutritionView';
import { SportView } from './components/SportView';
import { ProgressView } from './components/ProgressView';
import { SettingsView } from './components/SettingsView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { BrandLogo } from './components/BrandLogo';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import type { AppTab } from './types';

class AppErrorBoundary extends Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-[100dvh] bg-black text-white flex items-center justify-center p-6">
          <div className="w-full max-w-md rounded-2xl glass p-6 space-y-4">
            <h1 className="font-display text-xl font-bold">Une erreur est survenue</h1>
            <p className="text-xs text-[#A1A1AA] break-words">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full min-h-[44px] rounded-xl bg-white text-black text-sm font-semibold"
            >
              Recharger Sport Tracker
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const MOBILE_NAV_ITEMS: Array<{
  id: AppTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Accueil', icon: House },
  { id: 'sport', label: 'Sport', icon: Dumbbell },
  { id: 'nutrition', label: 'Nutrition', icon: Utensils },
  { id: 'progress', label: 'Progrès', icon: TrendingUp },
];

const DESKTOP_NAV_ITEMS: Array<{
  id: AppTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  ...MOBILE_NAV_ITEMS,
  { id: 'settings', label: 'Paramètres', icon: Settings },
];

const LifeTrackerShell: React.FC = () => {
  const {
    user,
    authLoading,
    dataReady,
    profile,
    activeTab,
    setActiveTab,
    showOnboardingOverride,
  } = useLifeTrader();
  const isOnline = useOnlineStatus();

  if (authLoading || (user && !dataReady)) {
    return (
      <div className="min-h-[100dvh] bg-black text-white flex items-center justify-center p-6">
        <div className="space-y-3 text-center flex flex-col items-center">
          <BrandLogo size={44} />
          <div className="font-display text-2xl font-bold tracking-tight">Sport Tracker</div>
          <p className="text-xs text-[#878787]">Synchronisation...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthView />;
  }

  if (profile && (!profile.onboardingCompleted || showOnboardingOverride)) {
    return <OnboardingView />;
  }

  return (
    <div className="min-h-[100dvh] text-white flex flex-col lg:flex-row overflow-x-clip">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 lg:sticky lg:top-0 lg:h-[100dvh] bg-black/40 backdrop-blur-xl border-r border-white/[0.06] p-5 justify-between">
        <div className="space-y-8">
          <div className="px-2 flex items-center gap-2.5">
            <BrandLogo size={28} />
            <span className="font-display text-2xl font-bold tracking-tight text-white">
              Sport Tracker
            </span>
          </div>

          <nav className="space-y-1">
            {DESKTOP_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full min-h-[44px] px-3 rounded-xl flex items-center gap-3 text-sm font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#2e2e2e] text-white border border-white/[0.08]'
                      : 'text-[#878787] hover:text-white border border-transparent'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-3 pt-4 border-t border-white/[0.07]">
          {!isOnline && (
            <div className="px-3 py-2 rounded-xl bg-white/[0.06] border border-white/10 flex items-center gap-2 text-xs text-[#A1A1AA]">
              <WifiOff className="w-3.5 h-3.5 shrink-0" />
              <span>Hors ligne</span>
            </div>
          )}
          <PWAInstallButton compact />
          <div className="px-2">
            <p className="text-xs font-medium text-white truncate">
              {profile?.firstName || user.displayName || 'Athlète'}
            </p>
            <p className="text-[11px] text-[#878787] truncate">{user.email}</p>
          </div>
        </div>
      </aside>

      {/* Mobile Compact Header */}
      <header className="lg:hidden sticky top-0 z-30 pt-safe bg-black/70 backdrop-blur-xl border-b border-white/[0.06] px-4">
        <div className="h-14 flex items-center justify-between">
          <div className="flex items-center gap-2 min-w-0">
            <BrandLogo size={24} />
            <span className="font-display text-lg font-bold tracking-tight text-white leading-none">
              Sport Tracker
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {!isOnline && (
              <span className="flex items-center gap-1 text-[11px] text-[#A1A1AA]">
                <WifiOff className="w-3.5 h-3.5" />
                <span>Hors ligne</span>
              </span>
            )}
            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              aria-label="Paramètres"
              className={`min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center transition-colors ${
                activeTab === 'settings' ? 'text-white bg-white/[0.06]' : 'text-[#878787] hover:text-white'
              }`}
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 min-w-0 px-4 py-5 pb-28 sm:px-6 lg:px-10 lg:py-8 lg:pb-10">
        <div className="max-w-5xl mx-auto">
          <div key={activeTab} className="animate-fade-up">
            {activeTab === 'dashboard' && <DashboardView />}
            {activeTab === 'sport' && <SportView />}
            {activeTab === 'nutrition' && <NutritionView />}
            {activeTab === 'progress' && <ProgressView />}
            {activeTab === 'settings' && <SettingsView />}
          </div>
        </div>
      </main>

      {/* Mobile floating pill tab bar */}
      <nav
        aria-label="Navigation principale"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 px-3"
        style={{ paddingBottom: 'calc(0.5rem + env(safe-area-inset-bottom))' }}
      >
        <div className="max-w-md mx-auto flex items-center gap-1 p-1.5 rounded-full glass-strong shadow-[0_10px_30px_rgba(0,0,0,0.6)]">
          {MOBILE_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`flex-1 flex flex-col items-center justify-center gap-0.5 px-2 py-2 rounded-full text-[11px] font-semibold transition-colors touch-manipulation ${
                  active ? 'bg-[#2e2e2e] text-white' : 'text-[#878787] hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate max-w-full">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};

export default function App() {
  return (
    <AppErrorBoundary>
      <LifeTraderProvider>
        <LifeTrackerShell />
      </LifeTraderProvider>
    </AppErrorBoundary>
  );
}
