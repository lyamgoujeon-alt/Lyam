import React, { useMemo, useRef, useState } from 'react';
import { Camera, Plus, Trash2, Utensils, X } from 'lucide-react';
import { useLifeTrader } from '../context/LifeTraderContext';
import type { MealType } from '../types';
import { HydrationCard } from './WellnessCards';
import { apiHeaders } from '../lib/api';

const MEAL_SECTIONS: Array<{ id: MealType; label: string }> = [
  { id: 'breakfast', label: 'Petit-déjeuner' },
  { id: 'lunch', label: 'Déjeuner' },
  { id: 'dinner', label: 'Dîner' },
  { id: 'snack', label: 'Collation' },
];

const QUICK_FOODS = [
  { name: 'Flocons d’avoine', portion: '80 g', calories: 304, protein: 11, carbs: 52, fat: 6 },
  { name: 'Œufs entiers (×3)', portion: '180 g', calories: 234, protein: 20, carbs: 2, fat: 16 },
  { name: 'Blanc de poulet', portion: '150 g', calories: 165, protein: 35, carbs: 0, fat: 2 },
  { name: 'Riz basmati cuit', portion: '200 g', calories: 260, protein: 5, carbs: 56, fat: 1 },
  { name: 'Whey Isolate', portion: '30 g', calories: 112, protein: 26, carbs: 1, fat: 0 },
  { name: 'Saumon grillé', portion: '150 g', calories: 312, protein: 30, carbs: 0, fat: 20 },
];

async function compressImageToBase64(file: File): Promise<{ base64: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 1024;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Impossible de traiter l’image'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        resolve({ base64: dataUrl, mimeType: 'image/jpeg' });
      };
      img.onerror = () => reject(new Error('Format image invalide'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Lecture du fichier impossible'));
    reader.readAsDataURL(file);
  });
}

export const NutritionView: React.FC = () => {
  const { selectedDate, profile, meals, addMeal, deleteMeal } = useLifeTrader();

  const [modalMealType, setModalMealType] = useState<MealType | null>(null);
  const [name, setName] = useState('');
  const [portion, setPortion] = useState('1 portion');
  const [calories, setCalories] = useState('');
  const [protein, setProtein] = useState('');
  const [carbs, setCarbs] = useState('');
  const [fat, setFat] = useState('');
  const [analyzedByAi, setAnalyzedByAi] = useState(false);

  const [analyzingPhoto, setAnalyzingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const dayMeals = useMemo(
    () => meals.filter((m) => m.dateKey === selectedDate),
    [meals, selectedDate]
  );

  const totals = useMemo(() => {
    return dayMeals.reduce(
      (acc, m) => ({
        calories: acc.calories + m.calories,
        protein: acc.protein + m.protein,
        carbs: acc.carbs + m.carbs,
        fat: acc.fat + m.fat,
      }),
      { calories: 0, protein: 0, carbs: 0, fat: 0 }
    );
  }, [dayMeals]);

  const calTarget = profile?.calorieTarget || 2400;
  const protTarget = profile?.proteinTarget || 165;
  const carbsTarget = profile?.carbsTarget || 250;
  const fatTarget = profile?.fatTarget || 75;

  const calRemaining = calTarget - totals.calories;
  const calPct = Math.min(100, Math.round((totals.calories / calTarget) * 100));

  const openModal = (type: MealType) => {
    setModalMealType(type);
    setName('');
    setPortion('1 portion');
    setCalories('');
    setProtein('');
    setCarbs('');
    setFat('');
    setAnalyzedByAi(false);
    setPhotoError(null);
  };

  const handlePhotoSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAnalyzingPhoto(true);
    setPhotoError(null);
    try {
      const { base64, mimeType } = await compressImageToBase64(file);
      const res = await fetch('/api/analyze-meal', {
        method: 'POST',
        headers: await apiHeaders(),
        body: JSON.stringify({ imageBase64: base64, mimeType }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Analyse impossible');
      }
      setName(data.name || 'Repas analysé');
      setPortion(data.portion || '1 portion');
      setCalories(String(data.calories ?? 0));
      setProtein(String(data.protein ?? 0));
      setCarbs(String(data.carbs ?? 0));
      setFat(String(data.fat ?? 0));
      setAnalyzedByAi(true);
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Erreur d’analyse photo');
    } finally {
      setAnalyzingPhoto(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSubmitMeal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalMealType || !name.trim()) return;
    await addMeal({
      dateKey: selectedDate,
      mealType: modalMealType,
      name,
      portion,
      calories: Number(calories) || 0,
      protein: Number(protein) || 0,
      carbs: Number(carbs) || 0,
      fat: Number(fat) || 0,
      analyzedByAi,
    });
    setModalMealType(null);
  };

  const handleQuickAdd = async (food: (typeof QUICK_FOODS)[number]) => {
    if (!modalMealType) return;
    await addMeal({
      dateKey: selectedDate,
      mealType: modalMealType,
      name: food.name,
      portion: food.portion,
      calories: food.calories,
      protein: food.protein,
      carbs: food.carbs,
      fat: food.fat,
      analyzedByAi: false,
    });
    setModalMealType(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
            Nutrition
          </h1>
          <p className="text-xs text-[#878787]">Journal calorique et macronutriments</p>
        </div>
        <button
          type="button"
          onClick={() => openModal('lunch')}
          className="min-h-[42px] px-4 rounded-xl bg-white text-black text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 active:scale-[0.98] transition-transform"
        >
          <Camera className="w-4 h-4" />
          <span>Scanner / Ajouter</span>
        </button>
      </div>

      {/* Macro Hero Card */}
      <section className="rounded-2xl glass p-5 space-y-5">
        <div className="flex flex-wrap items-baseline justify-between gap-4">
          <div>
            <span className="text-xs text-[#878787] block">Calories consommées</span>
            <div className="font-display text-4xl sm:text-5xl font-bold text-white tabular-nums mt-1">
              {totals.calories.toLocaleString('fr-FR')}
              <span className="text-lg text-[#878787] font-medium ml-2">
                / {calTarget.toLocaleString('fr-FR')} kcal
              </span>
            </div>
          </div>

          <div className="text-left sm:text-right">
            <span className="text-xs text-[#878787] block">
              {calRemaining >= 0 ? 'Restant' : 'Dépassement'}
            </span>
            <span className="font-mono-num text-2xl font-bold text-white">
              {Math.abs(calRemaining).toLocaleString('fr-FR')} kcal
            </span>
          </div>
        </div>

        <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
          <div
            className="h-full bg-white transition-all duration-200"
            style={{ width: `${calPct}%` }}
          />
        </div>

        <div className="grid grid-cols-3 gap-4 pt-2 border-t border-white/[0.07]">
          {[
            { label: 'Protéines', val: totals.protein, target: protTarget },
            { label: 'Glucides', val: totals.carbs, target: carbsTarget },
            { label: 'Lipides', val: totals.fat, target: fatTarget },
          ].map((macro) => {
            const pct = Math.min(100, Math.round((macro.val / Math.max(1, macro.target)) * 100));
            return (
              <div key={macro.label} className="space-y-1.5 min-w-0">
                <span className="text-xs text-[#878787] block truncate">{macro.label}</span>
                <div className="font-mono-num text-base sm:text-lg font-bold text-white truncate">
                  {macro.val}
                  <span className="text-xs text-[#878787] font-normal">/{macro.target}g</span>
                </div>
                <div className="h-1 w-full rounded-full bg-white/10 overflow-hidden">
                  <div className="h-full bg-white" style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <HydrationCard dateKey={selectedDate} />

      {/* Meal Sections */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {MEAL_SECTIONS.map((section) => {
          const items = dayMeals.filter((m) => m.mealType === section.id);
          const sectionCal = items.reduce((acc, m) => acc + m.calories, 0);

          return (
            <section
              key={section.id}
              className="rounded-2xl glass p-5 space-y-3"
            >
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/[0.07]">
                <div>
                  <h2 className="font-display text-base font-semibold text-white">
                    {section.label}
                  </h2>
                  <p className="text-xs font-mono-num text-[#878787]">
                    {sectionCal.toLocaleString('fr-FR')} kcal
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => openModal(section.id)}
                  className="min-h-[40px] px-3 rounded-xl border border-white/10 bg-white/[0.06] text-xs font-medium text-white flex items-center gap-1.5 hover:border-white transition-colors whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Ajouter</span>
                </button>
              </div>

              {items.length === 0 ? (
                <div className="py-5 flex items-center justify-center gap-2 text-xs text-[#52525B]">
                  <Utensils className="w-3.5 h-3.5" />
                  <span>Aucun aliment enregistré</span>
                </div>
              ) : (
                <div className="divide-y divide-white/[0.06]">
                  {items.map((item) => (
                    <div key={item.id} className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-white truncate">
                          {item.name}
                        </p>
                        <p className="text-xs font-mono-num text-[#878787] truncate mt-0.5">
                          {item.portion} · {item.protein}g P · {item.carbs}g G · {item.fat}g L
                          {item.analyzedByAi ? ' · Photo' : ''}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono-num text-sm font-bold text-white">
                          {item.calories} kcal
                        </span>
                        <button
                          type="button"
                          onClick={() => deleteMeal(item.id)}
                          aria-label={`Supprimer ${item.name}`}
                          className="min-h-[38px] min-w-[38px] flex items-center justify-center text-[#52525B] hover:text-white transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          );
        })}
      </div>

      {/* Add / Photo Analyze Modal */}
      {modalMealType && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-4"
          onClick={() => setModalMealType(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-2xl glass p-5 sm:p-6 space-y-5"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-white">
                Ajouter · {MEAL_SECTIONS.find((s) => s.id === modalMealType)?.label}
              </h3>
              <button
                type="button"
                onClick={() => setModalMealType(null)}
                aria-label="Fermer"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center text-[#878787] hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Meal slot switcher */}
            <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-black/40 border border-white/[0.07]">
              {MEAL_SECTIONS.map((sec) => (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => setModalMealType(sec.id)}
                  className={`min-h-[36px] rounded-lg text-[11px] font-medium truncate px-1 transition-colors ${
                    modalMealType === sec.id ? 'bg-white text-black' : 'text-[#878787] hover:text-white'
                  }`}
                >
                  {sec.label}
                </button>
              ))}
            </div>

            {/* Photo Analyzer */}
            <div className="rounded-xl bg-white/[0.06] border border-white/10 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-white">Analyse par photo</p>
                  <p className="text-xs text-[#878787]">
                    Estime automatiquement calories et macros d’une assiette
                  </p>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handlePhotoSelected}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={analyzingPhoto}
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[42px] px-3.5 rounded-xl bg-white text-black text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50"
                >
                  <Camera className="w-4 h-4" />
                  <span>{analyzingPhoto ? 'Analyse...' : 'Choisir photo'}</span>
                </button>
              </div>
              {photoError && <p className="text-xs text-[#A1A1AA]">{photoError}</p>}
            </div>

            {/* Manual Entry Form */}
            <form onSubmit={handleSubmitMeal} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Nom de l’aliment ou repas"
                  maxLength={100}
                  required
                  className="sm:col-span-2 h-11 px-3 rounded-xl bg-black/40 border border-white/10 text-sm text-white placeholder-[#878787] focus:outline-none focus:border-white"
                />
                <input
                  type="text"
                  value={portion}
                  onChange={(e) => setPortion(e.target.value)}
                  placeholder="Portion"
                  maxLength={60}
                  className="h-11 px-3 rounded-xl bg-black/40 border border-white/10 text-sm text-white placeholder-[#878787] focus:outline-none focus:border-white"
                />
              </div>

              <div className="grid grid-cols-4 gap-2">
                <label className="space-y-1">
                  <span className="text-[11px] text-[#878787] block">kcal</span>
                  <input
                    type="number"
                    min="0"
                    value={calories}
                    onChange={(e) => setCalories(e.target.value)}
                    placeholder="0"
                    required
                    className="w-full h-11 px-2 rounded-xl bg-black/40 border border-white/10 text-center font-mono-num text-sm font-bold text-white focus:outline-none focus:border-white"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-[#878787] block">Prot (g)</span>
                  <input
                    type="number"
                    min="0"
                    value={protein}
                    onChange={(e) => setProtein(e.target.value)}
                    placeholder="0"
                    className="w-full h-11 px-2 rounded-xl bg-black/40 border border-white/10 text-center font-mono-num text-sm font-bold text-white focus:outline-none focus:border-white"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-[#878787] block">Gluc (g)</span>
                  <input
                    type="number"
                    min="0"
                    value={carbs}
                    onChange={(e) => setCarbs(e.target.value)}
                    placeholder="0"
                    className="w-full h-11 px-2 rounded-xl bg-black/40 border border-white/10 text-center font-mono-num text-sm font-bold text-white focus:outline-none focus:border-white"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-[#878787] block">Lip (g)</span>
                  <input
                    type="number"
                    min="0"
                    value={fat}
                    onChange={(e) => setFat(e.target.value)}
                    placeholder="0"
                    className="w-full h-11 px-2 rounded-xl bg-black/40 border border-white/10 text-center font-mono-num text-sm font-bold text-white focus:outline-none focus:border-white"
                  />
                </label>
              </div>

              <button
                type="submit"
                className="w-full min-h-[46px] rounded-xl bg-white text-black text-sm font-semibold active:scale-[0.98] transition-transform"
              >
                Ajouter au journal
              </button>
            </form>

            {/* Quick Staples */}
            <div className="space-y-2 pt-2 border-t border-white/[0.07]">
              <span className="text-xs text-[#878787] block">Ajout rapide</span>
              <div className="grid grid-cols-2 gap-2">
                {QUICK_FOODS.map((food) => (
                  <button
                    key={food.name}
                    type="button"
                    onClick={() => handleQuickAdd(food)}
                    className="min-h-[48px] p-2.5 rounded-xl bg-white/[0.06] border border-white/[0.07] hover:border-white/20 text-left transition-colors"
                  >
                    <p className="text-xs font-medium text-white truncate">{food.name}</p>
                    <p className="text-[11px] font-mono-num text-[#878787] truncate">
                      {food.portion} · {food.calories} kcal
                    </p>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
