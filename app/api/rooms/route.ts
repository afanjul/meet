import { ADMIN_COOKIE, adminCookieOk, signRoom } from '@/lib/auth';
import { RoomServiceClient } from 'livekit-server-sdk';
import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export type ActiveRoom = {
  name: string;
  k: string;
  startedAt: number;
  participants: Array<{ name: string; joinedAt: number }>;
};

function apiHost() {
  // LIVEKIT_URL es la URL wss del navegador; la API de servidor va por https al mismo host.
  const url = process.env.LIVEKIT_API_HOST ?? process.env.LIVEKIT_URL ?? '';
  return url.replace(/^ws(s?):\/\//, 'http$1://');
}

/** Reuniones con alguien dentro. Solo para navegadores con la cookie de administrador. */
export async function GET(request: NextRequest) {
  if (!adminCookieOk(request.cookies.get(ADMIN_COOKIE)?.value)) {
    return new NextResponse('No autorizado', { status: 401 });
  }
  const { LIVEKIT_API_KEY, LIVEKIT_API_SECRET } = process.env;
  if (!LIVEKIT_API_KEY || !LIVEKIT_API_SECRET || !apiHost()) {
    return new NextResponse('Servidor sin configurar', { status: 500 });
  }
  try {
    const client = new RoomServiceClient(apiHost(), LIVEKIT_API_KEY, LIVEKIT_API_SECRET);
    const rooms = await client.listRooms();
    const active = await Promise.all(
      rooms
        .filter((r) => r.numParticipants > 0)
        .map(async (r): Promise<ActiveRoom> => {
          const people = await client.listParticipants(r.name).catch(() => []);
          return {
            name: r.name,
            k: signRoom(r.name),
            startedAt: Number(r.creationTime) * 1000,
            participants: people
              .filter((p) => !p.permission?.hidden)
              .map((p) => ({ name: p.name || p.identity, joinedAt: Number(p.joinedAt) * 1000 }))
              .sort((a, b) => a.joinedAt - b.joinedAt),
          };
        }),
    );
    active.sort((a, b) => b.startedAt - a.startedAt);
    return NextResponse.json(
      active.filter((r) => r.participants.length > 0),
      {
        headers: { 'Cache-Control': 'no-store' },
      },
    );
  } catch (e) {
    console.error('listRooms failed', e);
    return new NextResponse('No se pudo consultar el servidor de vídeo', { status: 502 });
  }
}
