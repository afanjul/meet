import { generateRoomId } from '@/lib/client-utils';
import { pinOk, signRoom } from '@/lib/auth';
import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
  let pin: string | undefined;
  try {
    const body = await request.json();
    pin = typeof body?.pin === 'string' ? body.pin : undefined;
  } catch {
    return new NextResponse('Solicitud no valida', { status: 400 });
  }
  if (!pinOk(pin)) {
    // Retraso fijo para frenar la fuerza bruta del PIN.
    await new Promise((resolve) => setTimeout(resolve, 800));
    return new NextResponse('PIN incorrecto', { status: 401 });
  }
  const room = generateRoomId();
  return NextResponse.json({ room, k: signRoom(room) });
}
