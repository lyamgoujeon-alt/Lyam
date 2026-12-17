import React, { useState } from 'react';
import { Download, Share, PlusSquare, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={
          compact
            ? 'min-h-[40px] px-3 py-1.5 rounded-xl bg-white text-black text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 active:scale-[0.98] transition-transform'
            : 'w-full min-h-[48px] px-4 py-3 rounded-xl bg-white text-black text-sm font-semibold flex items-center justify-center gap-2 whitespace-nowrap shrink-0 active:scale-[0.98] transition-transform'
        }
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>Installer l’app</span>
      </button>
    );
  }

  if (isIOS || !compact) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={
            compact
              ? 'min-h-[40px] px-3 py-1.5 rounded-xl border border-[#27272A] bg-[#0A0A0A] text-white text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 hover:border-[#3F3F46] transition-colors'
              : 'w-full min-h-[48px] px-4 py-3 rounded-xl border border-[#27272A] bg-[#111111] text-white text-sm font-medium flex items-center justify-center gap-2 whitespace-nowrap shrink-0 hover:border-[#3F3F46] transition-colors'
          }
        >
          <Download className="w-4 h-4 shrink-0" />
          <span>{isIOS ? 'Installer sur iPhone' : 'Installer l’application'}</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-4"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="w-full max-w-md rounded-2xl bg-[#0A0A0A] border border-[#1F1F1F] p-6 space-y-5"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-semibold text-white">
                  Installer LifeTrader sur iPhone
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Fermer"
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#71717A] hover:text-white transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-4 text-sm text-[#A1A1AA]">
                <div className="flex items-start gap-3 pb-3 border-b border-[#1F1F1F]">
                  <div className="w-8 h-8 rounded-lg bg-[#111111] border border-[#1F1F1F] flex items-center justify-center text-white shrink-0">
                    <Share className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-white font-medium">1. Touchez Partager dans Safari</p>
                    <p className="text-xs text-[#71717A] mt-0.5">
                      Icône carrée avec une flèche vers le haut en bas de l’écran.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-lg bg-[#111111] border border-[#1F1F1F] flex items-center justify-center text-white shrink-0">
                    <PlusSquare className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-white font-medium">2. Sur l’écran d’accueil</p>
                    <p className="text-xs text-[#71717A] mt-0.5">
                      Faites défiler le menu et validez pour lancer LifeTrader en mode plein écran.
                    </p>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full min-h-[44px] rounded-xl bg-white text-black text-sm font-semibold active:scale-[0.98] transition-transform"
              >
                Compris
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
