import { ADMIN_COOKIE } from '@/lib/auth';
import { NextResponse } from 'next/server';

/** Olvida este navegador: borra la cookie de administrador. */
export async function POST() {
  const response = new NextResponse(null, { status: 204 });
  response.cookies.set(ADMIN_COOKIE, '', { path: '/', maxAge: 0 });
  return response;
}
