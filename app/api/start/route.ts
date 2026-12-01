import { generateRoomId } from '@/lib/client-utils';
import {
  ADMIN_COOKIE,
  adminCookieOk,
  adminCookieOptions,
  adminToken,
  pinOk,
  signRoom,
} from '@/lib/auth';
import { NextRequest, NextResponse } from 'next/server';

/**
 * Crea una sala nueva y devuelve su enlace firmado.
 * Vale con la cookie de administrador o con el PIN; con el PIN, además deja la cookie.
 */
export async function POST(request: NextRequest) {
  let pin: string | undefined;
  try {
    const body = await request.json().catch(() => ({}));
    pin = typeof body?.pin === 'string' ? body.pin : undefined;
  } catch {
    return new NextResponse('Solicitud no valida', { status: 400 });
  }
  const viaCookie = adminCookieOk(request.cookies.get(ADMIN_COOKIE)?.value);
  const viaPin = !viaCookie && pinOk(pin);
  if (!viaCookie && !viaPin) {
    // Retraso fijo para frenar la fuerza bruta del PIN.
    await new Promise((resolve) => setTimeout(resolve, 800));
    return new NextResponse('PIN incorrecto', { status: 401 });
  }
  const room = generateRoomId();
  const response = NextResponse.json({ room, k: signRoom(room) });
  if (viaPin) response.cookies.set(ADMIN_COOKIE, adminToken(), adminCookieOptions);
  return response;
}
