import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, Type } from '@google/genai';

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

  app.post('/api/analyze-meal', async (req, res) => {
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

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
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

  app.post('/api/analyze-physique', async (req, res) => {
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

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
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

  app.post('/api/generate-program', async (req, res) => {
    try {
      if (!ai) {
        res.status(503).json({
          error: 'Service Gemini de génération de programme non configuré sur le serveur.',
        });
        return;
      }

      const body = req.body as {
        age?: number;
        weightKg?: number;
        heightCm?: number;
        level?: string;
        primaryGoal?: string;
        sessionsPerWeek?: number;
        sessionDurationMin?: number;
        equipment?: string;
        limitations?: string;
        focusNote?: string;
        recentWorkouts?: Array<{
          programName: string;
          dateKey: string;
          totalVolumeKg: number;
          exercises: Array<{ name: string; maxWeightKg: number; bestReps: number }>;
        }>;
      };

      const sessionsPerWeek = Math.min(6, Math.max(2, Math.round(Number(body?.sessionsPerWeek || 4))));
      const sessionDurationMin = Math.min(
        120,
        Math.max(20, Math.round(Number(body?.sessionDurationMin || 60)))
      );
      const targetExCount = sessionDurationMin <= 35 ? 4 : sessionDurationMin <= 50 ? 5 : 6;
      const equipment = String(body?.equipment || 'Salle complète').slice(0, 240);
      const limitations = String(body?.limitations || 'Aucune').slice(0, 240);
      const focusNote = String(body?.focusNote || '').trim().slice(0, 240);
      const recentWorkouts = Array.isArray(body?.recentWorkouts)
        ? body.recentWorkouts.slice(0, 8)
        : [];

      const historySummary =
        recentWorkouts.length > 0
          ? `Historique récent (${recentWorkouts.length} séances) :\n` +
            recentWorkouts
              .map(
                (w) =>
                  `- ${w.dateKey} (${w.programName}, ${w.totalVolumeKg} kg): ` +
                  (w.exercises || [])
                    .slice(0, 6)
                    .map((e) => `${e.name} ${e.maxWeightKg}kg×${e.bestReps}`)
                    .join(', ')
              )
              .join('\n')
          : 'Aucun historique de séance enregistré pour le moment.';

      const prompt = `Construis un programme de musculation complet et optimisé en français pour ce profil :
- Âge : ${Number(body?.age || 26)} ans
- Poids : ${Number(body?.weightKg || 75)} kg
- Taille : ${Number(body?.heightCm || 178)} cm
- Niveau : ${String(body?.level || 'intermediate')}
- Objectif principal : ${String(body?.primaryGoal || 'muscle_gain')}
- Fréquence : EXACTEMENT ${sessionsPerWeek} séances par semaine (chaque séance doit avoir un nom, un jour et des exercices complémentaires distincts, aucune séance dupliquée)
- Durée cible par séance : ${sessionDurationMin} min (environ ${targetExCount} exercices par séance)
- Matériel disponible : ${equipment}
- Douleurs / Limitations articulaires : ${limitations || 'Aucune'}
${focusNote ? `- Demande spécifique d'optimisation : ${focusNote}\n` : ''}
${historySummary}

RÈGLES STRICTES :
1. Respecte IMPÉRATIVEMENT le matériel disponible. Si le matériel est à la maison, n'utilise QUE les équipements explicitement listés dans "${equipment}" (jamais de machine à poulie, presse à cuisses ou barre olympique si non listés). Si "Poids du corps", mets defaultWeightKg à 0.
2. Si une limitation/douleur est mentionnée, remplace tout mouvement à risque par une alternative sûre et précise-le brièvement dans "notes".
3. Calibre les charges de départ (defaultWeightKg), séries (targetSets), répétitions (targetReps) et repos (restSeconds) selon le niveau, le poids de corps, l'objectif et les performances récentes.
4. Utilise des noms d'exercices clairs et standards en français (ex: "Développé couché haltères", "Squat bulgare haltères", "Rowing unilatéral haltère", "Tractions pronation", "Élévations latérales élastique").`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'Tu es un préparateur physique et coach de musculation d’élite (approche minimaliste, scientifique et progressive de type Evolve). Tu conçois des programmes hebdomadaires parfaitement équilibrés sur tous les groupes musculaires, sans jamais prescrire un exercice incompatible avec le matériel ou les blessures de l’athlète.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              rationale: {
                type: Type.STRING,
                description:
                  'Explication concise en français (1 à 2 phrases) de la structure du split et des choix d’optimisation.',
              },
              programs: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: {
                      type: Type.STRING,
                      description: 'Nom court de la séance (ex: "Upper A · Force").',
                    },
                    subtitle: {
                      type: Type.STRING,
                      description: 'Muscles ciblés séparés par " · ".',
                    },
                    dayLabel: {
                      type: Type.STRING,
                      description: 'Jour de la semaine (ex: "Lundi").',
                    },
                    exercises: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          name: {
                            type: Type.STRING,
                            description: 'Nom précis de l’exercice en français.',
                          },
                          targetSets: {
                            type: Type.INTEGER,
                            description: 'Nombre de séries de travail (2 à 5).',
                          },
                          targetReps: {
                            type: Type.STRING,
                            description: 'Plage de répétitions (ex: "8-10", "6-8", "45s").',
                          },
                          defaultWeightKg: {
                            type: Type.NUMBER,
                            description: 'Charge recommandée en kg (0 si poids du corps).',
                          },
                          restSeconds: {
                            type: Type.INTEGER,
                            description: 'Repos recommandé entre séries en secondes (45 à 180).',
                          },
                          notes: {
                            type: Type.STRING,
                            description: 'Consigne courte d’exécution ou d’adaptation articulaire.',
                          },
                        },
                        required: [
                          'name',
                          'targetSets',
                          'targetReps',
                          'defaultWeightKg',
                          'restSeconds',
                        ],
                      },
                    },
                  },
                  required: ['name', 'subtitle', 'dayLabel', 'exercises'],
                },
              },
            },
            required: ['rationale', 'programs'],
          },
        },
      });

      const rawText = (response.text || '{}').trim();
      const parsed = JSON.parse(rawText) as {
        rationale?: string;
        programs?: Array<{
          name?: string;
          subtitle?: string;
          dayLabel?: string;
          exercises?: Array<{
            name?: string;
            targetSets?: number;
            targetReps?: string;
            defaultWeightKg?: number;
            restSeconds?: number;
            notes?: string;
          }>;
        }>;
      };

      const isPureBw = equipment.toLowerCase().includes('poids du corps');
      const rawPrograms = Array.isArray(parsed.programs) ? parsed.programs.slice(0, 7) : [];
      if (rawPrograms.length === 0) {
        throw new Error('Réponse Gemini vide pour le programme.');
      }

      const normalizedPrograms = rawPrograms.map((prog, pIdx) => ({
        name: String(prog.name || `Séance ${pIdx + 1}`).trim().slice(0, 80) || `Séance ${pIdx + 1}`,
        subtitle: String(prog.subtitle || 'Programme optimisé').trim().slice(0, 120),
        dayLabel: String(prog.dayLabel || `Jour ${pIdx + 1}`).trim().slice(0, 40),
        order: pIdx,
        exercises: (Array.isArray(prog.exercises) ? prog.exercises : [])
          .slice(0, 12)
          .map((ex) => {
            const rawWeight = Number(ex.defaultWeightKg || 0);
            const cleanWeight = isPureBw
              ? 0
              : Math.min(400, Math.max(0, Math.round(rawWeight * 2) / 2));
            const cleanNote = ex.notes ? String(ex.notes).trim().slice(0, 140) : '';
            return {
              name: String(ex.name || 'Exercice').trim().slice(0, 80) || 'Exercice',
              targetSets: Math.min(8, Math.max(1, Math.round(Number(ex.targetSets || 3)))),
              targetReps: String(ex.targetReps || '8-12').trim().slice(0, 20) || '8-12',
              defaultWeightKg: cleanWeight,
              restSeconds: Math.min(240, Math.max(30, Math.round(Number(ex.restSeconds || 90)))),
              ...(cleanNote ? { notes: cleanNote } : {}),
            };
          }),
      }));

      res.json({
        rationale: String(
          parsed.rationale || 'Programme optimisé selon votre profil et votre matériel.'
        )
          .trim()
          .slice(0, 320),
        programs: normalizedPrograms,
      });
    } catch (error) {
      console.error('Program generation error:', error);
      res.status(500).json({
        error:
          error instanceof Error
            ? error.message
            : 'Erreur lors de la génération du programme avec Gemini.',
      });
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
    console.log(`LifeTrader server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
