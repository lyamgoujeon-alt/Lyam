import { auth } from './firebase';

/** En-têtes JSON + jeton Firebase de l'utilisateur connecté (exigé par les routes IA du serveur). */
export async function apiHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const token = await auth.currentUser?.getIdToken().catch(() => null);
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}
