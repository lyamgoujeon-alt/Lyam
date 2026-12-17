import React, { useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Image as ImageIcon,
  Loader2,
  Minus,
  Plus,
  RefreshCw,
  Scale,
  ScanLine,
  Trash2,
  X,
} from 'lucide-react';
import { useLifeTrader } from '../context/LifeTraderContext';
import { formatFrenchDate, toDateKey } from '../lib/date';
import type { PhysiqueAnalysis, ProgressPhoto } from '../types';
import { PerformanceStats } from './PerformanceStats';
import { apiHeaders } from '../lib/api';

type ProgressSubTab = 'metrics' | 'performance' | 'photos';

async function compressProgressPhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 640;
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
          reject(new Error('Traitement image impossible'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.68));
      };
      img.onerror = () => reject(new Error('Image invalide'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Lecture impossible'));
    reader.readAsDataURL(file);
  });
}

export const ProgressView: React.FC = () => {
  const {
    profile,
    bodyMetrics,
    progressPhotos,
    addBodyMetric,
    deleteBodyMetric,
    addProgressPhoto,
    updateProgressPhotoAnalysis,
    deleteProgressPhoto,
  } = useLifeTrader();

  const [subTab, setSubTab] = useState<ProgressSubTab>('metrics');
  const [showMetricForm, setShowMetricForm] = useState(false);

  const [dateKey, setDateKey] = useState(() => toDateKey());
  const [weightKg, setWeightKg] = useState(String(profile?.weightKg || 75));
  const [waistCm, setWaistCm] = useState('');
  const [chestCm, setChestCm] = useState('');
  const [armCm, setArmCm] = useState('');
  const [thighCm, setThighCm] = useState('');
  const [bodyFatPct, setBodyFatPct] = useState('');
  const [note, setNote] = useState('');

  // Progress photos state
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const [photoLabel, setPhotoLabel] = useState('Check-in');
  const [photoWeight, setPhotoWeight] = useState(String(profile?.weightKg || 75));
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const [beforeId, setBeforeId] = useState<string>('');
  const [afterId, setAfterId] = useState<string>('');

  // Clickable photo detail + Evolve-style Physique Evaluation state
  const [selectedPhotoId, setSelectedPhotoId] = useState<string | null>(null);
  const [analyzingPhotoId, setAnalyzingPhotoId] = useState<string | null>(null);
  const [analysisError, setAnalysisError] = useState<string | null>(null);

  const selectedPhoto: ProgressPhoto | null = useMemo(
    () => progressPhotos.find((p) => p.id === selectedPhotoId) || null,
    [progressPhotos, selectedPhotoId]
  );

  const sortedAsc = useMemo(
    () => [...bodyMetrics].sort((a, b) => a.dateKey.localeCompare(b.dateKey)),
    [bodyMetrics]
  );

  const latestMetric = bodyMetrics[0];
  const firstMetric = sortedAsc[0];
  const currentWeight = latestMetric?.weightKg ?? profile?.weightKg ?? 0;
  const weightDelta =
    latestMetric && firstMetric && sortedAsc.length > 1
      ? Number((latestMetric.weightKg - firstMetric.weightKg).toFixed(1))
      : 0;

  // Chart calculations (last 10 entries)
  const chartPoints = useMemo(() => sortedAsc.slice(-10), [sortedAsc]);
  const weightBounds = useMemo(() => {
    if (chartPoints.length === 0) return { min: 60, max: 90 };
    const vals = chartPoints.map((p) => p.weightKg);
    const min = Math.floor(Math.min(...vals) - 1);
    const max = Math.ceil(Math.max(...vals) + 1);
    return { min, max: max === min ? min + 2 : max };
  }, [chartPoints]);

  // Before / After selection defaults
  const resolvedBefore =
    progressPhotos.find((p) => p.id === beforeId) ||
    progressPhotos[progressPhotos.length - 1] ||
    null;
  const resolvedAfter =
    progressPhotos.find((p) => p.id === afterId) || progressPhotos[0] || null;

  const handleAddMetric = async (e: React.FormEvent) => {
    e.preventDefault();
    await addBodyMetric({
      dateKey,
      weightKg: Number(weightKg) || 75,
      waistCm: Number(waistCm) || 0,
      chestCm: Number(chestCm) || 0,
      armCm: Number(armCm) || 0,
      thighCm: Number(thighCm) || 0,
      bodyFatPct: Number(bodyFatPct) || 0,
      note,
    });
    setNote('');
    setShowMetricForm(false);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const imageData = await compressProgressPhoto(file);
      await addProgressPhoto({
        dateKey: toDateKey(),
        label: photoLabel,
        weightKg: Number(photoWeight) || currentWeight,
        imageData,
      });
    } finally {
      setUploadingPhoto(false);
      if (photoInputRef.current) photoInputRef.current.value = '';
    }
  };

  const handleAnalyzePhysique = async (photo: ProgressPhoto) => {
    if (analyzingPhotoId) return;
    setAnalyzingPhotoId(photo.id);
    setAnalysisError(null);
    try {
      const res = await fetch('/api/analyze-physique', {
        method: 'POST',
        headers: await apiHeaders(),
        body: JSON.stringify({
          imageBase64: photo.imageData,
          mimeType: 'image/jpeg',
          weightKg: photo.weightKg || currentWeight,
          heightCm: profile?.heightCm,
          goal: profile?.primaryGoal,
        }),
      });
      const data = (await res.json()) as PhysiqueAnalysis & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Analyse impossible pour le moment.');
      }
      await updateProgressPhotoAnalysis(photo.id, data);
    } catch (err) {
      setAnalysisError(
        err instanceof Error ? err.message : 'Erreur lors de l’évaluation physique.'
      );
    } finally {
      setAnalyzingPhotoId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
            Progression
          </h1>
          <p className="text-xs text-[#878787]">
            Poids, performances, photos et évaluation physique
          </p>
        </div>

        <div className="grid grid-cols-3 p-1 rounded-xl glass self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setSubTab('metrics')}
            className={`min-h-[38px] px-4 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              subTab === 'metrics' ? 'bg-white text-black' : 'text-[#878787] hover:text-white'
            }`}
          >
            Poids
          </button>
          <button
            type="button"
            onClick={() => setSubTab('performance')}
            className={`min-h-[38px] px-4 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              subTab === 'performance' ? 'bg-white text-black' : 'text-[#878787] hover:text-white'
            }`}
          >
            Perfs
          </button>
          <button
            type="button"
            onClick={() => setSubTab('photos')}
            className={`min-h-[38px] px-4 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              subTab === 'photos' ? 'bg-white text-black' : 'text-[#878787] hover:text-white'
            }`}
          >
            Photos ({progressPhotos.length})
          </button>
        </div>
      </div>

      {subTab === 'metrics' && (
        <div className="space-y-5">
          {/* KPI Strip */}
          <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-2xl glass p-4 space-y-1">
              <span className="text-xs text-[#878787] block">Poids actuel</span>
              <span className="font-display text-3xl font-bold text-white tabular-nums">
                {currentWeight.toFixed(1)}
                <span className="text-sm text-[#878787] ml-1">kg</span>
              </span>
            </div>
            <div className="rounded-2xl glass p-4 space-y-1">
              <span className="text-xs text-[#878787] block">Évolution totale</span>
              <span className="font-display text-3xl font-bold text-white tabular-nums">
                {weightDelta > 0 ? `+${weightDelta}` : weightDelta}
                <span className="text-sm text-[#878787] ml-1">kg</span>
              </span>
            </div>
            <div className="rounded-2xl glass p-4 space-y-1">
              <span className="text-xs text-[#878787] block">Tour de taille</span>
              <span className="font-display text-3xl font-bold text-white tabular-nums">
                {latestMetric?.waistCm ? `${latestMetric.waistCm} cm` : '—'}
              </span>
            </div>
            <div className="rounded-2xl glass p-4 space-y-1">
              <span className="text-xs text-[#878787] block">Masse grasse</span>
              <span className="font-display text-3xl font-bold text-white tabular-nums">
                {latestMetric?.bodyFatPct ? `${latestMetric.bodyFatPct}%` : '—'}
              </span>
            </div>
          </section>

          {/* Weight Chart + Add Button */}
          <section className="rounded-2xl glass p-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Scale className="w-4 h-4 text-[#A1A1AA]" />
                <h2 className="font-display text-base font-semibold text-white">
                  Courbe de poids
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowMetricForm((v) => !v)}
                className="min-h-[40px] px-3.5 rounded-xl bg-white text-black text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Nouvelle mesure</span>
              </button>
            </div>

            {showMetricForm && (
              <form
                onSubmit={handleAddMetric}
                className="p-4 rounded-xl bg-white/[0.06] border border-white/10 space-y-4"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-white">
                    Enregistrer une pesée / mesure
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowMetricForm(false)}
                    className="text-[#878787] hover:text-white"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <label className="space-y-1">
                    <span className="text-[11px] text-[#878787]">Date</span>
                    <input
                      type="date"
                      value={dateKey}
                      onChange={(e) => setDateKey(e.target.value)}
                      className="w-full h-10 px-2.5 rounded-lg bg-black/40 border border-white/10 text-xs font-mono-num text-white"
                      required
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-[#878787]">Poids (kg)</span>
                    <input
                      type="number"
                      step="0.1"
                      min="25"
                      max="350"
                      value={weightKg}
                      onChange={(e) => setWeightKg(e.target.value)}
                      className="w-full h-10 px-2.5 rounded-lg bg-black/40 border border-white/10 text-center font-mono-num text-sm font-bold text-white"
                      required
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-[#878787]">Taille (cm)</span>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      value={waistCm}
                      onChange={(e) => setWaistCm(e.target.value)}
                      placeholder="0"
                      className="w-full h-10 px-2.5 rounded-lg bg-black/40 border border-white/10 text-center font-mono-num text-sm text-white"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-[#878787]">Poitrine (cm)</span>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      value={chestCm}
                      onChange={(e) => setChestCm(e.target.value)}
                      placeholder="0"
                      className="w-full h-10 px-2.5 rounded-lg bg-black/40 border border-white/10 text-center font-mono-num text-sm text-white"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-[#878787]">Bras (cm)</span>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      value={armCm}
                      onChange={(e) => setArmCm(e.target.value)}
                      placeholder="0"
                      className="w-full h-10 px-2.5 rounded-lg bg-black/40 border border-white/10 text-center font-mono-num text-sm text-white"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-[#878787]">Cuisse (cm)</span>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      value={thighCm}
                      onChange={(e) => setThighCm(e.target.value)}
                      placeholder="0"
                      className="w-full h-10 px-2.5 rounded-lg bg-black/40 border border-white/10 text-center font-mono-num text-sm text-white"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <label className="space-y-1">
                    <span className="text-[11px] text-[#878787]">Masse grasse (%)</span>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      max="70"
                      value={bodyFatPct}
                      onChange={(e) => setBodyFatPct(e.target.value)}
                      placeholder="0"
                      className="w-full h-10 px-2.5 rounded-lg bg-black/40 border border-white/10 text-center font-mono-num text-sm text-white"
                    />
                  </label>
                  <label className="sm:col-span-2 space-y-1">
                    <span className="text-[11px] text-[#878787]">Note</span>
                    <input
                      type="text"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="À jeun le matin..."
                      maxLength={200}
                      className="w-full h-10 px-3 rounded-lg bg-black/40 border border-white/10 text-xs text-white placeholder-[#878787]"
                    />
                  </label>
                </div>

                <button
                  type="submit"
                  className="w-full min-h-[44px] rounded-xl bg-white text-black text-xs font-semibold"
                >
                  Enregistrer la mesure
                </button>
              </form>
            )}

            {/* Monochrome SVG Line Chart */}
            {chartPoints.length < 2 ? (
              <div className="py-10 text-center text-xs text-[#878787]">
                Ajoutez au moins 2 pesées pour tracer l’évolution du poids.
              </div>
            ) : (
              <div className="w-full pt-2">
                <svg viewBox="0 0 600 180" className="w-full h-44 overflow-visible">
                  <line x1="0" y1="150" x2="600" y2="150" stroke="#1F1F1F" strokeWidth="1" />
                  <line
                    x1="0"
                    y1="80"
                    x2="600"
                    y2="80"
                    stroke="#1F1F1F"
                    strokeWidth="1"
                    strokeDasharray="4 4"
                  />
                  <line x1="0" y1="15" x2="600" y2="15" stroke="#1F1F1F" strokeWidth="1" />

                  {(() => {
                    const coords = chartPoints.map((pt, idx) => {
                      const x =
                        chartPoints.length === 1
                          ? 300
                          : 24 + (idx / (chartPoints.length - 1)) * 552;
                      const norm =
                        (pt.weightKg - weightBounds.min) / (weightBounds.max - weightBounds.min);
                      const y = 145 - norm * 125;
                      return { x, y, pt };
                    });
                    const poly = coords.map((c) => `${c.x},${c.y}`).join(' ');
                    return (
                      <>
                        <polyline fill="none" stroke="#FFFFFF" strokeWidth="2.5" points={poly} />
                        {coords.map(({ x, y, pt }) => (
                          <g key={pt.id}>
                            <circle
                              cx={x}
                              cy={y}
                              r="4"
                              fill="#FFFFFF"
                              stroke="#000000"
                              strokeWidth="2"
                            />
                            <text
                              x={x}
                              y={y - 10}
                              textAnchor="middle"
                              fill="#A1A1AA"
                              fontSize="11"
                              fontFamily="JetBrains Mono, monospace"
                            >
                              {pt.weightKg}
                            </text>
                            <text
                              x={x}
                              y="170"
                              textAnchor="middle"
                              fill="#71717A"
                              fontSize="10"
                              fontFamily="JetBrains Mono, monospace"
                            >
                              {pt.dateKey.slice(5)}
                            </text>
                          </g>
                        ))}
                      </>
                    );
                  })()}
                </svg>
              </div>
            )}
          </section>

          {/* Measurement History */}
          <section className="rounded-2xl glass p-5 space-y-3">
            <h2 className="font-display text-base font-semibold text-white">
              Historique des mesures
            </h2>
            {bodyMetrics.length === 0 ? (
              <p className="py-4 text-xs text-[#878787]">Aucune mesure enregistrée.</p>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {bodyMetrics.map((m) => (
                  <div key={m.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-sm font-mono-num font-bold text-white">
                        <span>{m.weightKg.toFixed(1)} kg</span>
                        {m.bodyFatPct > 0 && (
                          <span className="text-xs font-normal text-[#A1A1AA]">
                            · {m.bodyFatPct}% MG
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#878787] truncate mt-0.5">
                        {formatFrenchDate(m.dateKey)}
                        {m.waistCm > 0 ? ` · Taille ${m.waistCm}cm` : ''}
                        {m.chestCm > 0 ? ` · Poitrine ${m.chestCm}cm` : ''}
                        {m.armCm > 0 ? ` · Bras ${m.armCm}cm` : ''}
                        {m.thighCm > 0 ? ` · Cuisse ${m.thighCm}cm` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteBodyMetric(m.id)}
                      aria-label="Supprimer mesure"
                      className="min-h-[38px] min-w-[38px] flex items-center justify-center text-[#52525B] hover:text-white shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {subTab === 'performance' && <PerformanceStats />}

      {subTab === 'photos' && (
        <div className="space-y-5">
          {/* Add Private Photo & Physique Assistant Info */}
          <section className="rounded-2xl glass p-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold text-white">
                  Galerie &amp; Assistant Physique
                </h2>
                <p className="text-xs text-[#878787]">
                  Cliquez sur une photo pour obtenir la note, les points forts et les points faibles
                </p>
              </div>
              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                onChange={handlePhotoUpload}
                className="hidden"
              />
              <button
                type="button"
                disabled={uploadingPhoto}
                onClick={() => photoInputRef.current?.click()}
                className="min-h-[42px] px-4 rounded-xl bg-white text-black text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                <Camera className="w-4 h-4" />
                <span>{uploadingPhoto ? 'Import...' : 'Ajouter photo'}</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-[11px] text-[#878787]">Libellé</span>
                <input
                  type="text"
                  value={photoLabel}
                  onChange={(e) => setPhotoLabel(e.target.value)}
                  maxLength={60}
                  placeholder="Face, Dos, Semaine 4..."
                  className="w-full h-10 px-3 rounded-xl bg-white/[0.06] border border-white/10 text-xs text-white"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-[#878787]">Poids associé (kg)</span>
                <input
                  type="number"
                  step="0.1"
                  value={photoWeight}
                  onChange={(e) => setPhotoWeight(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-white/[0.06] border border-white/10 font-mono-num text-xs text-white"
                />
              </label>
            </div>
          </section>

          {/* Before / After Side-by-Side Comparison */}
          {progressPhotos.length >= 2 && resolvedBefore && resolvedAfter && (
            <section className="rounded-2xl glass p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-base font-semibold text-white">
                  Comparaison Avant / Après
                </h2>
                <span className="font-mono-num text-xs text-[#A1A1AA]">
                  Δ {(resolvedAfter.weightKg - resolvedBefore.weightKg).toFixed(1)} kg
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <select
                    value={resolvedBefore.id}
                    onChange={(e) => setBeforeId(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg bg-white/[0.06] border border-white/10 text-xs text-white"
                  >
                    {progressPhotos.map((p) => (
                      <option key={p.id} value={p.id}>
                        Avant : {p.dateKey} · {p.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      setAnalysisError(null);
                      setSelectedPhotoId(resolvedBefore.id);
                    }}
                    className="w-full aspect-[3/4] rounded-xl overflow-hidden bg-black/40 border border-white/[0.07] hover:border-white transition-colors relative block text-left"
                  >
                    <img
                      src={resolvedBefore.imageData}
                      alt={`Avant ${resolvedBefore.label}`}
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-x-0 bottom-0 p-2.5 bg-gradient-to-t from-black/90 via-black/50 to-transparent">
                      <p className="text-[11px] font-mono-num text-white font-semibold">
                        {resolvedBefore.weightKg} kg
                        {resolvedBefore.analysis
                          ? ` · Note ${resolvedBefore.analysis.overallScore}/100`
                          : ''}
                      </p>
                      <p className="text-[10px] text-[#A1A1AA]">{resolvedBefore.dateKey}</p>
                    </div>
                  </button>
                </div>

                <div className="space-y-2">
                  <select
                    value={resolvedAfter.id}
                    onChange={(e) => setAfterId(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg bg-white/[0.06] border border-white/10 text-xs text-white"
                  >
                    {progressPhotos.map((p) => (
                      <option key={p.id} value={p.id}>
                        Après : {p.dateKey} · {p.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      setAnalysisError(null);
                      setSelectedPhotoId(resolvedAfter.id);
                    }}
                    className="w-full aspect-[3/4] rounded-xl overflow-hidden bg-black/40 border border-white/[0.07] hover:border-white transition-colors relative block text-left"
                  >
                    <img
                      src={resolvedAfter.imageData}
                      alt={`Après ${resolvedAfter.label}`}
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-x-0 bottom-0 p-2.5 bg-gradient-to-t from-black/90 via-black/50 to-transparent">
                      <p className="text-[11px] font-mono-num text-white font-semibold">
                        {resolvedAfter.weightKg} kg
                        {resolvedAfter.analysis
                          ? ` · Note ${resolvedAfter.analysis.overallScore}/100`
                          : ''}
                      </p>
                      <p className="text-[10px] text-[#A1A1AA]">{resolvedAfter.dateKey}</p>
                    </div>
                  </button>
                </div>
              </div>
            </section>
          )}

          {/* Clickable Photo Grid */}
          {progressPhotos.length === 0 ? (
            <div className="rounded-2xl glass p-10 text-center space-y-2">
              <ImageIcon className="w-6 h-6 text-[#52525B] mx-auto" />
              <p className="text-sm text-white font-medium">Aucune photo enregistrée</p>
              <p className="text-xs text-[#878787]">
                Ajoutez une photo pour lancer l’évaluation physique ou comparer avant / après.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {progressPhotos.map((photo) => (
                <div
                  key={photo.id}
                  className="rounded-2xl glass hover:border-white/20 transition-colors overflow-hidden flex flex-col"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setAnalysisError(null);
                      setSelectedPhotoId(photo.id);
                    }}
                    className="aspect-[3/4] bg-black relative w-full text-left group"
                  >
                    <img
                      src={photo.imageData}
                      alt={photo.label}
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-x-0 top-0 p-2 flex justify-end">
                      <span className="px-2 py-0.5 rounded-md bg-black/85 border border-white/10 text-[10px] font-mono-num text-white">
                        {photo.analysis ? `${photo.analysis.overallScore}/100` : 'Évaluer'}
                      </span>
                    </div>
                  </button>

                  <div className="p-3 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setAnalysisError(null);
                        setSelectedPhotoId(photo.id);
                      }}
                      className="min-w-0 text-left flex-1"
                    >
                      <p className="text-xs font-medium text-white truncate">{photo.label}</p>
                      <p className="text-[11px] font-mono-num text-[#878787] truncate">
                        {photo.dateKey} · {photo.weightKg} kg
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (selectedPhotoId === photo.id) setSelectedPhotoId(null);
                        deleteProgressPhoto(photo.id);
                      }}
                      aria-label="Supprimer photo"
                      className="min-h-[34px] min-w-[34px] flex items-center justify-center text-[#52525B] hover:text-white shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Clickable Photo Detail + Evolve-Style Physique Evaluation Modal */}
      {selectedPhoto && (
        <div
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setSelectedPhotoId(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl max-h-[92dvh] overflow-y-auto rounded-t-2xl sm:rounded-2xl glass p-5 sm:p-6 space-y-5 pb-safe"
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-white/[0.07]">
              <div className="min-w-0">
                <h3 className="font-display text-lg font-bold text-white truncate">
                  {selectedPhoto.label}
                </h3>
                <p className="text-xs font-mono-num text-[#878787]">
                  {formatFrenchDate(selectedPhoto.dateKey)} · {selectedPhoto.weightKg} kg
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPhotoId(null)}
                aria-label="Fermer"
                className="min-h-[40px] min-w-[40px] rounded-xl bg-white/[0.06] border border-white/10 flex items-center justify-center text-[#A1A1AA] hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
              {/* Photo Preview */}
              <div className="md:col-span-5 space-y-3">
                <div className="aspect-[3/4] rounded-xl overflow-hidden bg-black/40 border border-white/[0.07]">
                  <img
                    src={selectedPhoto.imageData}
                    alt={selectedPhoto.label}
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>

              {/* Physique Evaluation Assistant Panel */}
              <div className="md:col-span-7 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ScanLine className="w-4 h-4 text-white" />
                    <h4 className="font-display text-base font-semibold text-white">
                      Assistant Physique
                    </h4>
                  </div>

                  {selectedPhoto.analysis && (
                    <button
                      type="button"
                      disabled={analyzingPhotoId === selectedPhoto.id}
                      onClick={() => handleAnalyzePhysique(selectedPhoto)}
                      className="min-h-[34px] px-3 rounded-lg border border-white/10 bg-white/[0.06] text-[11px] font-medium text-[#A1A1AA] hover:text-white flex items-center gap-1.5 disabled:opacity-50"
                    >
                      {analyzingPhotoId === selectedPhoto.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <RefreshCw className="w-3.5 h-3.5" />
                      )}
                      <span>Ré-analyser</span>
                    </button>
                  )}
                </div>

                {analysisError && (
                  <div className="rounded-xl bg-white/[0.06] border border-white/20 px-3.5 py-2.5 text-xs text-white">
                    {analysisError}
                  </div>
                )}

                {!selectedPhoto.analysis ? (
                  <div className="rounded-xl bg-white/[0.06] border border-white/[0.07] p-5 space-y-4">
                    <div className="space-y-1.5">
                      <p className="text-sm font-semibold text-white">
                        Évaluation physique détaillée
                      </p>
                      <p className="text-xs text-[#A1A1AA] leading-relaxed">
                        Obtenez une notation sur 100, une estimation de masse grasse, vos points forts musculaires et les axes à prioriser dans le style Evolve.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={analyzingPhotoId === selectedPhoto.id}
                      onClick={() => handleAnalyzePhysique(selectedPhoto)}
                      className="w-full min-h-[46px] rounded-xl bg-white text-black text-xs font-semibold flex items-center justify-center gap-2 active:scale-[0.98] transition-transform disabled:opacity-50"
                    >
                      {analyzingPhotoId === selectedPhoto.id ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Analyse du physique en cours...</span>
                        </>
                      ) : (
                        <>
                          <ScanLine className="w-4 h-4" />
                          <span>Noter ce physique</span>
                        </>
                      )}
                    </button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {/* Scores Strip */}
                    <div className="grid grid-cols-3 gap-2.5">
                      <div className="rounded-xl bg-white/[0.06] border border-white/[0.07] p-3">
                        <span className="text-[11px] text-[#878787] block">Note globale</span>
                        <span className="font-display text-2xl sm:text-3xl font-bold text-white tabular-nums">
                          {selectedPhoto.analysis.overallScore}
                          <span className="text-xs text-[#878787]">/100</span>
                        </span>
                      </div>
                      <div className="rounded-xl bg-white/[0.06] border border-white/[0.07] p-3">
                        <span className="text-[11px] text-[#878787] block">Symétrie</span>
                        <span className="font-display text-2xl sm:text-3xl font-bold text-white tabular-nums">
                          {selectedPhoto.analysis.symmetryScore}
                          <span className="text-xs text-[#878787]">/100</span>
                        </span>
                      </div>
                      <div className="rounded-xl bg-white/[0.06] border border-white/[0.07] p-3">
                        <span className="text-[11px] text-[#878787] block">Masse grasse</span>
                        <span className="font-mono-num text-sm sm:text-base font-bold text-white block mt-1">
                          {selectedPhoto.analysis.bodyFatEstimate}
                        </span>
                      </div>
                    </div>

                    {/* Global Bar */}
                    <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full bg-white transition-all duration-300"
                        style={{ width: `${selectedPhoto.analysis.overallScore}%` }}
                      />
                    </div>

                    {/* Summary */}
                    <p className="text-xs text-[#A1A1AA] leading-relaxed">
                      {selectedPhoto.analysis.summary}
                    </p>

                    {/* Points forts */}
                    <div className="rounded-xl bg-white/[0.06] border border-white/[0.07] p-4 space-y-2.5">
                      <span className="text-xs font-semibold text-white block">Points forts</span>
                      <ul className="space-y-2">
                        {selectedPhoto.analysis.strengths.map((item, idx) => (
                          <li key={idx} className="flex items-start gap-2.5 text-xs text-white">
                            <span className="w-4 h-4 rounded bg-white text-black flex items-center justify-center shrink-0 mt-0.5">
                              <Check className="w-3 h-3 stroke-[2.5]" />
                            </span>
                            <span className="leading-relaxed">{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    {/* Points faibles */}
                    <div className="rounded-xl bg-black/40 border border-white/[0.07] p-4 space-y-2.5">
                      <span className="text-xs font-semibold text-[#A1A1AA] block">
                        Points faibles · À prioriser
                      </span>
                      <ul className="space-y-2">
                        {selectedPhoto.analysis.weaknesses.map((item, idx) => (
                          <li key={idx} className="flex items-start gap-2.5 text-xs text-[#A1A1AA]">
                            <span className="w-4 h-4 rounded bg-[#18181B] border border-white/10 text-[#A1A1AA] flex items-center justify-center shrink-0 mt-0.5">
                              <Minus className="w-3 h-3" />
                            </span>
                            <span className="leading-relaxed">{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    {/* Recommendations */}
                    {selectedPhoto.analysis.recommendations.length > 0 && (
                      <div className="rounded-xl bg-black/40 border border-white/[0.07] p-4 space-y-2">
                        <span className="text-xs font-semibold text-white block">
                          Axes d’entraînement
                        </span>
                        <ul className="space-y-1.5 text-xs text-[#A1A1AA]">
                          {selectedPhoto.analysis.recommendations.map((rec, idx) => (
                            <li key={idx} className="leading-relaxed">
                              · {rec}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
