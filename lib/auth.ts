import { createHmac, timingSafeEqual } from 'crypto';

// El PIN compartido (MEET_PIN) solo sirve para CREAR reuniones.
// Cada sala lleva una firma HMAC en el enlace (?k=...): quien recibe el enlace entra sin PIN,
// pero nadie puede pedir un token para una sala inventada.
// Sin MEET_PIN configurado, se deniega todo (falla cerrado).

const PIN = process.env.MEET_PIN ?? '';
const SECRET = process.env.LIVEKIT_API_SECRET ?? '';

function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function pinOk(pin: string | null | undefined): boolean {
  if (!PIN || !pin) return false;
  return safeEqual(pin, PIN);
}

export function signRoom(room: string): string {
  return createHmac('sha256', SECRET).update(`room:${room}`).digest('hex').slice(0, 24);
}

export function roomKeyOk(room: string, key: string | null | undefined): boolean {
  if (!SECRET || !key) return false;
  return safeEqual(key, signRoom(room));
}

// Cookie de administrador: quien ha metido el PIN una vez en este navegador no tiene que
// volver a hacerlo. La cookie no lleva el PIN, sino una firma derivada de él: si cambia el
// PIN, todas las cookies dejan de valer.
export const ADMIN_COOKIE = 'meet_admin';
export const ADMIN_COOKIE_MAX_AGE = 60 * 60 * 24 * 180; // 180 días

export function adminToken(): string {
  return createHmac('sha256', SECRET).update(`admin:${PIN}`).digest('hex').slice(0, 40);
}

export function adminCookieOk(value: string | null | undefined): boolean {
  if (!PIN || !SECRET || !value) return false;
  return safeEqual(value, adminToken());
}

export const adminCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  path: '/',
  maxAge: ADMIN_COOKIE_MAX_AGE,
};
