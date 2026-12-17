import React from 'react';
import { useLifeTrader } from '../context/LifeTraderContext';
import { TodayView } from './TodayView';
import { NutritionView } from './NutritionView';

export const DailyView: React.FC = () => {
  const { dailySubTab, setDailySubTab } = useLifeTrader();

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 p-1 rounded-xl bg-[#0A0A0A] border border-[#1F1F1F] max-w-sm">
        <button
          type="button"
          onClick={() => setDailySubTab('habits_sleep')}
          className={`min-h-[40px] px-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap truncate ${
            dailySubTab === 'habits_sleep' ? 'bg-white text-black' : 'text-[#71717A] hover:text-white'
          }`}
        >
          Habitudes &amp; Sommeil
        </button>
        <button
          type="button"
          onClick={() => setDailySubTab('nutrition')}
          className={`min-h-[40px] px-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap truncate ${
            dailySubTab === 'nutrition' ? 'bg-white text-black' : 'text-[#71717A] hover:text-white'
          }`}
        >
          Nutrition &amp; Photo
        </button>
      </div>

      {dailySubTab === 'habits_sleep' ? <TodayView /> : <NutritionView />}
    </div>
  );
};
