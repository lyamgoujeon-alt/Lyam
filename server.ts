import 'dotenv/config';
import express from 'express';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ApiError, GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  CoachUnavailableError,
  adaptSession,
  generateProgram,
  generateWithFallback,
  availableCoachModels,
  coachTrace,
  getCoachAI,
  type CoachProfile,
  type PlannedSession,
  type RecentWorkout,
} from './server/coach.ts';
import { requireUser } from './server/auth.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);

const ai = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/analyze-meal', requireUser('meal'), async (req, res) => {
    try {
      if (!ai) {
        res.status(503).json({
          error: 'Service d’analyse photo non configuré sur le serveur.',
        });
        return;
      }

      const body = req.body as { imageBase64?: string; mimeType?: string };
      const imageBase64 = body?.imageBase64;
      const mimeType = body?.mimeType || 'image/jpeg';

      if (!imageBase64 || typeof imageBase64 !== 'string') {
        res.status(400).json({ error: 'Image manquante pour analyse.' });
        return;
      }

      const cleanBase64 = imageBase64.includes(',')
        ? imageBase64.split(',')[1]
        : imageBase64;

      const response = await generateWithFallback(ai, {
        contents: {
          parts: [
            {
              inlineData: {
                mimeType,
                data: cleanBase64,
              },
            },
            {
              text:
                'Analyse ce repas sur la photo en français. Donne un nom concis et réaliste, une estimation de la portion (ex: "1 assiette · 350 g"), et les valeurs nutritionnelles réalistes (calories en kcal, protéines, glucides, lipides en grammes entiers).',
            },
          ],
        },
        config: {
          systemInstruction:
            'Tu es un nutritionniste précis. Retourne uniquement des estimations réalistes et arrondies en entiers.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              name: {
                type: Type.STRING,
                description: 'Nom court du repas en français (max 80 caractères).',
              },
              portion: {
                type: Type.STRING,
                description: 'Estimation concise de la portion (ex: "320 g").',
              },
              calories: {
                type: Type.INTEGER,
                description: 'Calories totales estimées en kcal.',
              },
              protein: {
                type: Type.INTEGER,
                description: 'Protéines estimées en grammes.',
              },
              carbs: {
                type: Type.INTEGER,
                description: 'Glucides estimés en grammes.',
              },
              fat: {
                type: Type.INTEGER,
                description: 'Lipides estimés en grammes.',
              },
            },
            required: ['name', 'portion', 'calories', 'protein', 'carbs', 'fat'],
          },
        },
      });

      const rawText = (response.text || '{}').trim();
      const parsed = JSON.parse(rawText) as {
        name?: string;
        portion?: string;
        calories?: number;
        protein?: number;
        carbs?: number;
        fat?: number;
      };

      res.json({
        name: String(parsed.name || 'Repas analysé').slice(0, 100),
        portion: String(parsed.portion || '1 portion').slice(0, 60),
        calories: Math.max(0, Math.round(Number(parsed.calories || 0))),
        protein: Math.max(0, Math.round(Number(parsed.protein || 0))),
        carbs: Math.max(0, Math.round(Number(parsed.carbs || 0))),
        fat: Math.max(0, Math.round(Number(parsed.fat || 0))),
      });
    } catch (error) {
      console.error('Meal analysis error:', error);
      res.status(500).json({
        error:
          error instanceof Error
            ? error.message
            : 'Erreur lors de l’analyse nutritionnelle.',
      });
    }
  });

  app.post('/api/analyze-physique', requireUser('physique'), async (req, res) => {
    try {
      if (!ai) {
        res.status(503).json({
          error: 'Service d’évaluation physique non configuré sur le serveur.',
        });
        return;
      }

      const body = req.body as {
        imageBase64?: string;
        mimeType?: string;
        weightKg?: number;
        heightCm?: number;
        goal?: string;
      };
      const imageBase64 = body?.imageBase64;
      const mimeType = body?.mimeType || 'image/jpeg';

      if (!imageBase64 || typeof imageBase64 !== 'string') {
        res.status(400).json({ error: 'Photo manquante pour l’évaluation.' });
        return;
      }

      const cleanBase64 = imageBase64.includes(',')
        ? imageBase64.split(',')[1]
        : imageBase64;

      const contextLines = [
        body?.weightKg ? `Poids actuel : ${body.weightKg} kg.` : '',
        body?.heightCm ? `Taille : ${body.heightCm} cm.` : '',
        body?.goal ? `Objectif principal : ${body.goal}.` : '',
      ]
        .filter(Boolean)
        .join(' ');

      const response = await generateWithFallback(ai, {
        contents: {
          parts: [
            {
              inlineData: {
                mimeType,
                data: cleanBase64,
              },
            },
            {
              text: `Évalue objectivement ce physique sur la photo (style carnet de musculation Evolve). ${contextLines} Note la condition globale (/100), la symétrie/harmonie (/100), estime la fourchette de masse grasse visible (ex: "13 - 15%"), rédige une synthèse factuelle concise (2 phrases max), puis liste clairement 3 à 4 points forts musculaires/posturaux, 3 à 4 points faibles / zones à prioriser, et 3 recommandations d'entraînement ciblées en français.`,
            },
          ],
        },
        config: {
          systemInstruction:
            'Tu es un coach expert en musculation et esthétique athlétique (style analytique, neutre, précis et bienveillant, inspiré d’Evolve). Réponds uniquement en français avec des observations constructives basées sur ce qui est visible sur la photo (épaules, pectoraux, dorsaux, taille, bras, jambes, posture, définition).',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              overallScore: {
                type: Type.INTEGER,
                description: 'Note physique globale sur 100 (entre 40 et 98).',
              },
              symmetryScore: {
                type: Type.INTEGER,
                description: 'Note de symétrie et proportions sur 100 (entre 40 et 98).',
              },
              bodyFatEstimate: {
                type: Type.STRING,
                description: 'Fourchette estimée de masse grasse (ex: "12 - 14%").',
              },
              summary: {
                type: Type.STRING,
                description: 'Synthèse concise et factuelle de la condition physique (max 400 caractères).',
              },
              strengths: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '3 à 4 points forts précis (groupes musculaires développés, V-taper, définition).',
              },
              weaknesses: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '3 à 4 points faibles ou zones en retard à développer en priorité.',
              },
              recommendations: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '2 à 3 actions concrètes d’entraînement ou de composition corporelle.',
              },
            },
            required: [
              'overallScore',
              'symmetryScore',
              'bodyFatEstimate',
              'summary',
              'strengths',
              'weaknesses',
              'recommendations',
            ],
          },
        },
      });

      const rawText = (response.text || '{}').trim();
      const parsed = JSON.parse(rawText) as {
        overallScore?: number;
        symmetryScore?: number;
        bodyFatEstimate?: string;
        summary?: string;
        strengths?: string[];
        weaknesses?: string[];
        recommendations?: string[];
      };

      const sanitizeList = (arr: unknown, fallback: string[]): string[] => {
        if (!Array.isArray(arr)) return fallback;
        const cleaned = arr
          .map((item) => String(item || '').trim().slice(0, 140))
          .filter(Boolean)
          .slice(0, 6);
        return cleaned.length > 0 ? cleaned : fallback;
      };

      res.json({
        overallScore: Math.min(100, Math.max(0, Math.round(Number(parsed.overallScore || 72)))),
        symmetryScore: Math.min(100, Math.max(0, Math.round(Number(parsed.symmetryScore || 74)))),
        bodyFatEstimate: String(parsed.bodyFatEstimate || '14 - 16%').slice(0, 40),
        summary: String(
          parsed.summary || 'Condition athlétique équilibrée avec une base solide pour progresser.'
        ).slice(0, 480),
        strengths: sanitizeList(parsed.strengths, ['Structure athlétique équilibrée']),
        weaknesses: sanitizeList(parsed.weaknesses, ['Densité musculaire globale à accentuer']),
        recommendations: sanitizeList(parsed.recommendations, [
          'Maintenir une surcharge progressive régulière sur les exercices polyarticulaires.',
        ]),
        analyzedAt: new Date().toISOString().slice(0, 10),
      });
    } catch (error) {
      console.error('Physique analysis error:', error);
      res.status(500).json({
        error:
          error instanceof Error
            ? error.message
            : 'Erreur lors de l’évaluation physique.',
      });
    }
  });

  app.get('/api/coach/status', (_req, res) => {
    res.json({ available: Boolean(getCoachAI()) });
  });

  /**
   * Les générations du coach peuvent durer plus d'une minute (nouveaux essais, modèle de secours,
   * correction). L'hébergement coupe les requêtes longues : on lance donc une tâche en arrière-plan,
   * on répond tout de suite avec son id, et le navigateur vient chercher le résultat toutes les
   * quelques secondes (/api/coach/job/:id). Chaque requête reste ainsi très courte.
   */
  type CoachJob = {
    uid: string;
    label: string;
    started: number;
    status: 'pending' | 'done' | 'error';
    trace: string[];
    result?: unknown;
    error?: Record<string, unknown>;
  };
  const coachJobs = new Map<string, CoachJob>();
  const JOB_TTL_MS = 15 * 60 * 1000;
  setInterval(() => {
    const now = Date.now();
    for (const [id, job] of coachJobs) if (now - job.started > JOB_TTL_MS) coachJobs.delete(id);
  }, 60 * 1000).unref();

  const startCoachJob = (res: express.Response, label: string, work: () => Promise<unknown>) => {
    const id = crypto.randomUUID();
    const job: CoachJob = { uid: String(res.locals.uid || ''), label, started: Date.now(), status: 'pending', trace: [] };
    coachJobs.set(id, job);
    const refund = res.locals.refundQuota as (() => void) | undefined;
    res.status(202).json({ jobId: id });

    coachTrace
      .run(job.trace, work)
      .then((result) => {
        console.log(`${label} OK en ${Math.round((Date.now() - job.started) / 1000)} s`);
        job.result = result;
        job.status = 'done';
      })
      .catch((error) => {
        console.error(`${label} échec après ${Math.round((Date.now() - job.started) / 1000)} s`);
        refund?.();
        const captured = { status: 500, body: {} as Record<string, unknown> };
        const fake = {
          status(code: number) {
            captured.status = code;
            return fake;
          },
          json(body: Record<string, unknown>) {
            captured.body = body;
            return fake;
          },
        };
        coachError(fake as unknown as express.Response, error, label);
        job.error = { ...captured.body, httpStatus: captured.status };
        job.status = 'error';
      });
  };

  // Diagnostic : modèles Gemini ouverts à la clé (réservé aux comptes connectés)
  app.get('/api/coach/models', requireUser(null), async (req, res) => {
    const ai = getCoachAI();
    if (!ai) {
      res.status(503).json({ error: 'Clé GEMINI_API_KEY absente.' });
      return;
    }
    const { models, listError } = await availableCoachModels(ai);
    if (req.query.ping !== '1') {
      res.json({ models, listError });
      return;
    }
    // ?ping=1 : petit appel à chaque modèle pour mesurer disponibilité et rapidité
    // Options de test : &model=… (un seul modèle), &thinking=minimal|low|medium|high|none, &timeout=ms
    const only = typeof req.query.model === 'string' ? [req.query.model] : models;
    const thinking = String(req.query.thinking || '').toUpperCase();
    const timeout = Math.min(170_000, Math.max(5_000, Number(req.query.timeout) || 30_000));
    const thinkingConfig =
      thinking === 'NONE'
        ? { thinkingBudget: 0 }
        : ['MINIMAL', 'LOW', 'MEDIUM', 'HIGH'].includes(thinking)
          ? { thinkingLevel: thinking as ThinkingLevel }
          : undefined;
    const pings = await Promise.all(
      only.map(async (model) => {
        const t = Date.now();
        try {
          const r = await ai.models.generateContent({
            model,
            contents: 'Réponds simplement OK.',
            config: { ...(thinkingConfig ? { thinkingConfig } : {}), httpOptions: { timeout } },
          });
          return { model, ok: true, ms: Date.now() - t, text: (r.text || '').slice(0, 40), usage: r.usageMetadata };
        } catch (error) {
          return {
            model,
            ok: false,
            ms: Date.now() - t,
            status: error instanceof ApiError ? error.status : null,
            error: (error instanceof Error ? error.message : String(error)).slice(0, 160),
          };
        }
      })
    );
    res.json({ models, listError, pings });
  });

  app.get('/api/coach/job/:id', requireUser(null), (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const job = coachJobs.get(String(req.params.id));
    if (!job || job.uid !== res.locals.uid) {
      res.status(404).json({
        error: 'La génération a été interrompue côté serveur (redémarrage). Relance-la.',
        code: 'job_lost',
      });
      return;
    }
    if (job.status === 'pending') {
      res.json({ status: 'pending', elapsed: Math.round((Date.now() - job.started) / 1000), trace: job.trace });
      return;
    }
    coachJobs.delete(String(req.params.id));
    if (job.status === 'done') res.json({ status: 'done', result: job.result, trace: job.trace });
    else res.json({ status: 'error', ...job.error, trace: job.trace });
  });

  const coachError = (res: express.Response, error: unknown, label: string) => {
    console.error(`${label}:`, error);
    if (error instanceof CoachUnavailableError) {
      res.status(503).json({ error: error.message, code: 'coach_unavailable' });
      return;
    }
    if (error instanceof ApiError) {
      if (error.status === 401 || error.status === 403) {
        res.status(503).json({
          error: 'Clé GEMINI_API_KEY invalide. Vérifie-la dans les Secrets d’AI Studio.',
          code: 'coach_unavailable',
        });
        return;
      }
      if (error.status === 429) {
        res.status(429).json({
          error: 'Quota gratuit du coach IA atteint pour le moment, réessaie dans quelques minutes.',
        });
        return;
      }
      if (error.status === 503 || error.status === 500 || error.status === 504) {
        res.status(503).json({
          error: 'Les serveurs Gemini sont surchargés en ce moment (erreur ' + error.status + '). Réessaie dans quelques minutes.',
        });
        return;
      }
      if (error.status === 404) {
        res.status(502).json({
          error: 'Aucun modèle Gemini disponible pour cette clé (erreur 404). Vérifie la clé dans les Secrets d’AI Studio.',
        });
        return;
      }
      res.status(502).json({ error: `Erreur du coach IA (${error.status}). Réessaie.` });
      return;
    }
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Erreur du coach IA.',
    });
  };

  app.post('/api/generate-program', requireUser('program'), async (req, res) => {
    const body = (req.body || {}) as {
      profile?: CoachProfile;
      focusNote?: string;
      recentWorkouts?: RecentWorkout[];
    };
    startCoachJob(res, 'Génération du programme', () =>
      generateProgram({
        profile: body.profile || {},
        focusNote: body.focusNote,
        recentWorkouts: Array.isArray(body.recentWorkouts) ? body.recentWorkouts.slice(0, 12) : [],
      })
    );
  });

  app.post('/api/adapt-session', requireUser('adapt'), async (req, res) => {
    {
      const body = (req.body || {}) as {
        profile?: CoachProfile;
        reason?: string;
        details?: string;
        availableMinutes?: number;
        plannedSession?: PlannedSession;
        weekProgram?: PlannedSession[];
        recentWorkouts?: RecentWorkout[];
      };
      if (!body.plannedSession || !Array.isArray(body.plannedSession.exercises)) {
        res.locals.refundQuota?.();
        res.status(400).json({ error: 'Séance prévue manquante.' });
        return;
      }
      const planned = body.plannedSession;
      startCoachJob(res, 'Séance alternative', () => adaptSession({
        profile: body.profile || {},
        reason: String(body.reason || 'other'),
        details: body.details,
        availableMinutes: body.availableMinutes,
        plannedSession: planned,
        weekProgram: Array.isArray(body.weekProgram) ? body.weekProgram.slice(0, 7) : [],
        recentWorkouts: Array.isArray(body.recentWorkouts) ? body.recentWorkouts.slice(0, 8) : [],
      }));
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Sport Tracker server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
