import React from 'react';
import { ArrowRight, ShieldCheck } from 'lucide-react';
import { useLifeTrader } from '../context/LifeTraderContext';
import { PWAInstallButton } from './PWAInstallButton';
import { BrandLogo } from './BrandLogo';

export const AuthView: React.FC = () => {
  const { signInWithGoogle, authError } = useLifeTrader();

  return (
    <div className="min-h-[100dvh] bg-black text-white pt-safe pb-safe">
      <div className="min-h-[100dvh] flex flex-col justify-between px-6 py-8 max-w-xl mx-auto">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <BrandLogo size={26} />
          <span className="font-display text-xl font-bold tracking-tight text-white">
            LifeTracker
          </span>
        </div>
        <PWAInstallButton compact />
      </div>

      <main className="my-auto py-12 space-y-8">
        <div className="space-y-4">
          <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-white leading-[1.08] text-balance">
            Discipline mesurée. Chaque jour.
          </h1>
          <p className="text-base text-[#A1A1AA] leading-relaxed max-w-md">
            Carnet de musculation, programme adapté, habitudes, hydratation, sommeil, nutrition et progression corporelle dans une interface monochrome sans distraction.
          </p>
        </div>

        <div className="rounded-2xl bg-[#0A0A0A] border border-[#1F1F1F] divide-y divide-[#1F1F1F]">
          <div className="p-4 flex items-center justify-between gap-4">
            <span className="text-sm text-white font-medium">Programme &amp; Sport</span>
            <span className="text-xs text-[#71717A] font-mono-num">Séries · Charges · Volume</span>
          </div>
          <div className="p-4 flex items-center justify-between gap-4">
            <span className="text-sm text-white font-medium">Tracker quotidien &amp; Nutrition</span>
            <span className="text-xs text-[#71717A] font-mono-num">Habitudes · Eau · Photo IA</span>
          </div>
          <div className="p-4 flex items-center justify-between gap-4">
            <span className="text-sm text-white font-medium">Progression &amp; Objectifs</span>
            <span className="text-xs text-[#71717A] font-mono-num">Poids · Mesures · Avant/Après</span>
          </div>
        </div>

        {authError && (
          <div className="rounded-xl bg-[#111111] border border-[#3F3F46] px-4 py-3 text-sm text-white">
            {authError}
          </div>
        )}

        <div className="space-y-3">
          <button
            type="button"
            onClick={signInWithGoogle}
            className="w-full min-h-[52px] rounded-xl bg-white text-black font-semibold text-sm flex items-center justify-center gap-2.5 active:scale-[0.98] transition-transform"
          >
            <span>Continuer avec Google</span>
            <ArrowRight className="w-4 h-4" />
          </button>
          <div className="flex items-center justify-center gap-2 text-xs text-[#71717A]">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Synchronisation chiffrée via Firebase</span>
          </div>
        </div>
      </main>

      <footer className="text-xs text-[#71717A] flex items-center justify-between">
        <span>LifeTracker</span>
        <span>PWA Mobile-First</span>
      </footer>
      </div>
    </div>
  );
};
