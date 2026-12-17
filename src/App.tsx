import React, { Component } from 'react';
import {
  CalendarCheck,
  Dumbbell,
  LayoutDashboard,
  Settings,
  Target,
  TrendingUp,
  WifiOff,
} from 'lucide-react';
import { LifeTraderProvider, useLifeTrader } from './context/LifeTraderContext';
import { AuthView } from './components/AuthView';
import { OnboardingView } from './components/OnboardingView';
import { DashboardView } from './components/DashboardView';
import { DailyView } from './components/DailyView';
import { SportView } from './components/SportView';
import { ProgressView } from './components/ProgressView';
import { GoalsView } from './components/GoalsView';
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
          <div className="w-full max-w-md rounded-2xl bg-[#0A0A0A] border border-[#1F1F1F] p-6 space-y-4">
            <h1 className="font-display text-xl font-bold">Une erreur est survenue</h1>
            <p className="text-xs text-[#A1A1AA] break-words">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full min-h-[44px] rounded-xl bg-white text-black text-sm font-semibold"
            >
              Recharger LifeTracker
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
  { id: 'dashboard', label: 'Accueil', icon: LayoutDashboard },
  { id: 'daily', label: 'Quotidien', icon: CalendarCheck },
  { id: 'sport', label: 'Sport', icon: Dumbbell },
  { id: 'progress', label: 'Progrès', icon: TrendingUp },
  { id: 'goals', label: 'Objectifs', icon: Target },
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
          <div className="font-display text-2xl font-bold tracking-tight">LifeTracker</div>
          <p className="text-xs text-[#71717A]">Synchronisation...</p>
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
    <div className="min-h-[100dvh] bg-black text-white flex flex-col lg:flex-row overflow-x-clip">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 lg:sticky lg:top-0 lg:h-[100dvh] bg-[#050505] border-r border-[#1F1F1F] p-5 justify-between">
        <div className="space-y-8">
          <div className="px-2 flex items-center gap-2.5">
            <BrandLogo size={28} />
            <span className="font-display text-2xl font-bold tracking-tight text-white">
              LifeTracker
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
                      ? 'bg-[#111111] text-white border border-[#1F1F1F]'
                      : 'text-[#71717A] hover:text-white border border-transparent'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-3 pt-4 border-t border-[#1F1F1F]">
          {!isOnline && (
            <div className="px-3 py-2 rounded-xl bg-[#111111] border border-[#27272A] flex items-center gap-2 text-xs text-[#A1A1AA]">
              <WifiOff className="w-3.5 h-3.5 shrink-0" />
              <span>Hors ligne</span>
            </div>
          )}
          <PWAInstallButton compact />
          <div className="px-2">
            <p className="text-xs font-medium text-white truncate">
              {profile?.firstName || user.displayName || 'Athlète'}
            </p>
            <p className="text-[11px] text-[#71717A] truncate">{user.email}</p>
          </div>
        </div>
      </aside>

      {/* Mobile Compact Header */}
      <header className="lg:hidden sticky top-0 z-30 pt-safe bg-black border-b border-[#1F1F1F] px-4">
        <div className="h-14 flex items-center justify-between">
          <div className="flex items-center gap-2 min-w-0">
            <BrandLogo size={24} />
            <span className="font-display text-lg font-bold tracking-tight text-white leading-none">
              LifeTracker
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
                activeTab === 'settings' ? 'text-white bg-[#111111]' : 'text-[#71717A] hover:text-white'
              }`}
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 min-w-0 px-4 py-5 pb-24 sm:px-6 lg:px-10 lg:py-8 lg:pb-10">
        <div className="max-w-5xl mx-auto">
          {activeTab === 'dashboard' && <DashboardView />}
          {activeTab === 'daily' && <DailyView />}
          {activeTab === 'sport' && <SportView />}
          {activeTab === 'progress' && <ProgressView />}
          {activeTab === 'goals' && <GoalsView />}
          {activeTab === 'settings' && <SettingsView />}
        </div>
      </main>

      {/* Mobile Fixed Monochrome Bottom Tab Bar */}
      <nav
        aria-label="Navigation principale"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-black/95 backdrop-blur-md border-t border-[#1F1F1F] pb-safe"
      >
        <div className="grid grid-cols-5 h-16 items-center">
          {MOBILE_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`h-full flex flex-col items-center justify-center gap-1 transition-colors ${
                  active ? 'text-white' : 'text-[#71717A]'
                }`}
              >
                <Icon className={`w-5 h-5 ${active ? 'stroke-[2.2]' : 'stroke-[1.75]'}`} />
                <span className="text-[10px] font-medium tracking-tight truncate max-w-full px-1">
                  {item.label}
                </span>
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
