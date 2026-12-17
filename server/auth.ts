/**
 * Protection des routes IA quand l'app est publique :
 * - seul un utilisateur connecté (jeton Firebase vérifié) peut les appeler ;
 * - chaque compte a une limite d'appels par jour, pour que le quota Gemini gratuit
 *   soit partagé équitablement entre les testeurs.
 */
import type { NextFunction, Request, Response } from 'express';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

function readProjectId(): string {
  if (process.env.FIREBASE_PROJECT_ID) return process.env.FIREBASE_PROJECT_ID;
  try {
    const cfg = JSON.parse(readFileSync(path.join(here, '..', 'firebase-applet-config.json'), 'utf8'));
    return String(cfg.projectId || '');
  } catch {
    return '';
  }
}

const PROJECT_ID = readProjectId();
const JWKS = createRemoteJWKSet(
  new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com')
);

/** Appels autorisés par compte et par jour. */
export const DAILY_LIMITS = {
  program: 6,
  adapt: 15,
  meal: 30,
  physique: 6,
} as const;
export type LimitKind = keyof typeof DAILY_LIMITS;

const usage = new Map<string, number>();
let usageDay = '';

function consume(uid: string, kind: LimitKind): boolean {
  const today = new Date().toISOString().slice(0, 10);
  if (today !== usageDay) {
    usage.clear();
    usageDay = today;
  }
  const key = `${uid}:${kind}`;
  const used = usage.get(key) || 0;
  if (used >= DAILY_LIMITS[kind]) return false;
  usage.set(key, used + 1);
  return true;
}

function refund(uid: string, kind: LimitKind) {
  const key = `${uid}:${kind}`;
  const used = usage.get(key) || 0;
  if (used > 0) usage.set(key, used - 1);
}

/** kind = null : authentification seule, sans décompte (ex : suivi d'une tâche du coach). */
export function requireUser(kind: LimitKind | null) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    if (!token || !PROJECT_ID) {
      res.status(401).json({ error: 'Connecte-toi pour utiliser les fonctions IA.' });
      return;
    }
    let uid = '';
    try {
      const { payload } = await jwtVerify(token, JWKS, {
        issuer: `https://securetoken.google.com/${PROJECT_ID}`,
        audience: PROJECT_ID,
      });
      uid = String(payload.sub || '');
      if (payload.email_verified !== true) {
        res.status(403).json({ error: 'Confirme ton e-mail pour utiliser les fonctions IA.' });
        return;
      }
    } catch {
      res.status(401).json({ error: 'Session expirée : reconnecte-toi.' });
      return;
    }
    if (!uid) {
      res.status(401).json({ error: 'Connecte-toi pour utiliser les fonctions IA.' });
      return;
    }
    res.locals.uid = uid;
    if (kind === null) {
      next();
      return;
    }
    // Un appel qui échoue est "remboursé" : seules les réussites comptent dans la limite du jour.
    res.locals.refundQuota = () => refund(uid, kind);
    if (!consume(uid, kind)) {
      res.status(429).json({
        error: `Limite du jour atteinte (${DAILY_LIMITS[kind]} par jour pendant la phase de test). Réessaie demain.`,
      });
      return;
    }
    next();
  };
}
