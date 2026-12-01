'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, Link2, MonitorUp, ShieldCheck, Video } from 'lucide-react';
import { Brand } from '@/lib/Brand';
import { initials } from '@/lib/devices';
import { warmUpBackgroundEffects } from '@/lib/background';
import type { ActiveRoom } from './api/rooms/route';
import styles from '../styles/Landing.module.css';

// Versiones anteriores guardaban el PIN en localStorage. Se usa una vez para dejar la
// cookie de administrador y se borra.
const LEGACY_PIN_KEY = 'meet-pin';

type Admin = 'unknown' | 'yes' | 'no';

function since(ts: number, now: number) {
  const min = Math.max(0, Math.floor((now - ts) / 60000));
  if (min < 1) return 'Empezó hace un momento';
  if (min < 60) return `Empezó hace ${min} min`;
  const h = Math.floor(min / 60);
  return `Empezó hace ${h} h ${min % 60} min`;
}

function ActiveRooms(props: { rooms: ActiveRoom[] | null; onJoin: (r: ActiveRoom) => void }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);

  return (
    <section className={styles.rooms} aria-labelledby="rooms-title">
      <div className={styles.roomsHead}>
        <h2 id="rooms-title" className={styles.blockTitle}>
          Reuniones en curso
        </h2>
        {props.rooms && props.rooms.length > 0 && (
          <span className={styles.count}>{props.rooms.length}</span>
        )}
      </div>
      {props.rooms === null ? (
        <p className={styles.roomsEmpty}>Cargando…</p>
      ) : props.rooms.length === 0 ? (
        <p className={styles.roomsEmpty}>Ahora mismo no hay nadie en ninguna reunión.</p>
      ) : (
        <ul className={styles.roomList}>
          {props.rooms.map((r) => (
            <li key={r.name} className={styles.room}>
              <div className={styles.roomMain}>
                <div className={styles.faces} aria-hidden="true">
                  {r.participants.slice(0, 3).map((p, i) => (
                    <span key={i} className={styles.face}>
                      {initials(p.name)}
                    </span>
                  ))}
                  {r.participants.length > 3 && (
                    <span className={styles.face}>+{r.participants.length - 3}</span>
                  )}
                </div>
                <div className={styles.roomText}>
                  <p className={styles.roomNames}>{r.participants.map((p) => p.name).join(', ')}</p>
                  <p className={styles.roomMeta}>
                    <span className="mono">{r.name}</span> · {since(r.startedAt, now)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="btn btn--secondary"
                onClick={() => props.onJoin(r)}
                aria-label={`Unirme a la reunión ${r.name}`}
              >
                Unirme
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Home() {
  const router = useRouter();
  const params = useSearchParams();
  const [admin, setAdmin] = useState<Admin>('unknown');
  const [rooms, setRooms] = useState<ActiveRoom[] | null>(null);
  const prefetched = useRef(new Set<string>());
  const [pin, setPin] = useState('');
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ field: 'pin' | 'link'; text: string } | null>(
    params?.get('acceso') === 'denegado'
      ? { field: 'link', text: 'Ese enlace no es válido o ha caducado.' }
      : null,
  );

  const loadRooms = useCallback(async () => {
    const resp = await fetch('/api/rooms', { cache: 'no-store' }).catch(() => null);
    if (!resp) return;
    if (resp.status === 401) {
      setAdmin('no');
      return false;
    }
    setAdmin('yes');
    if (resp.ok) {
      const list = (await resp.json()) as ActiveRoom[];
      setRooms(list);
      // Precarga la sala para que "Unirme" abra al instante (una vez por sala).
      for (const r of list) {
        if (prefetched.current.has(r.name)) continue;
        prefetched.current.add(r.name);
        router.prefetch(`/rooms/${r.name}?k=${r.k}`);
      }
    }
    return true;
  }, [router]);

  // Mientras se elige sala, el navegador va bajando el motor de fondos.
  // También el código de la sala: la ruta no comprueba nada en el servidor, así que precargar
  // un nombre cualquiera deja listo el JavaScript para la sala que se cree.
  useEffect(() => {
    warmUpBackgroundEffects();
    router.prefetch('/rooms/precarga');
  }, [router]);

  // Al cargar: ¿este navegador ya tiene la cookie? Si no, prueba con el PIN antiguo.
  useEffect(() => {
    (async () => {
      const ok = await loadRooms();
      if (ok !== false) return;
      let legacy: string | null = null;
      try {
        legacy = localStorage.getItem(LEGACY_PIN_KEY);
      } catch {}
      if (!legacy) return;
      const resp = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: legacy }),
      }).catch(() => null);
      try {
        localStorage.removeItem(LEGACY_PIN_KEY);
      } catch {}
      if (resp?.ok) loadRooms();
    })();
  }, [loadRooms]);

  // Mientras la página está a la vista, refresca la lista cada 10 s.
  useEffect(() => {
    if (admin !== 'yes') return;
    const tick = () => document.visibilityState === 'visible' && loadRooms();
    const t = setInterval(tick, 10000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [admin, loadRooms]);

  async function startMeeting(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const resp = await fetch('/api/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(admin === 'yes' ? {} : { pin }),
      });
      if (resp.status === 401) {
        if (admin === 'yes') setAdmin('no');
        setError({ field: 'pin', text: 'El PIN no es correcto.' });
        setBusy(false);
        return;
      }
      if (!resp.ok) throw new Error(String(resp.status));
      const { room, k } = (await resp.json()) as { room: string; k: string };
      router.push(`/rooms/${room}?k=${k}`);
    } catch {
      setError({ field: 'pin', text: 'No se pudo crear la reunión. Prueba otra vez.' });
      setBusy(false);
    }
  }

  function joinWithLink(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      const url = new URL(link.trim(), window.location.origin);
      if (!url.pathname.startsWith('/rooms/') || !url.searchParams.get('k')) throw new Error();
      router.push(`${url.pathname}${url.search}`);
    } catch {
      setError({ field: 'link', text: 'Pega el enlace completo que te han enviado.' });
    }
  }

  async function forget() {
    await fetch('/api/logout', { method: 'POST' }).catch(() => null);
    setAdmin('no');
    setRooms(null);
    setPin('');
  }

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <Brand />
        {admin === 'yes' && (
          <button type="button" className={styles.forget} onClick={forget}>
            Olvidar este navegador
          </button>
        )}
      </header>

      <main className={styles.main}>
        <section className={styles.intro}>
          <h1 className={styles.title}>Videollamadas del equipo, directas en el navegador.</h1>
          <p className={styles.lead}>
            Crea una sala y envía el enlace. Quien lo recibe entra sin cuenta y sin instalar nada.
          </p>
          <ul className={styles.facts}>
            <li>
              <MonitorUp aria-hidden="true" />
              Pantalla compartida hasta 1440p
            </li>
            <li>
              <Video aria-hidden="true" />
              Fondo desenfocado o con imagen
            </li>
            <li>
              <ShieldCheck aria-hidden="true" />
              Servidor propio, enlaces firmados
            </li>
          </ul>
        </section>

        <div className={styles.column}>
          <section className={styles.panel} aria-label="Empezar">
            <form onSubmit={startMeeting} className={styles.block} noValidate>
              <h2 className={styles.blockTitle}>Nueva reunión</h2>
              {admin === 'no' && (
                <div className="field">
                  <label className="label" htmlFor="pin">
                    PIN de la organización
                  </label>
                  <input
                    id="pin"
                    className="input"
                    type="password"
                    autoComplete="current-password"
                    placeholder="Tu PIN"
                    value={pin}
                    onChange={(e) => setPin(e.target.value)}
                    aria-invalid={error?.field === 'pin'}
                    aria-describedby="pin-help"
                  />
                  <p id="pin-help" className={styles.help}>
                    Solo la primera vez: este navegador lo recordará.
                  </p>
                </div>
              )}
              {error?.field === 'pin' && (
                <p className={styles.error} role="alert">
                  {error.text}
                </p>
              )}
              <button
                className="btn btn--primary btn--block"
                type="submit"
                disabled={busy || admin === 'unknown' || (admin === 'no' && pin.length === 0)}
              >
                {busy ? 'Creando la sala…' : 'Crear reunión'}
                {!busy && <ArrowRight aria-hidden="true" />}
              </button>
            </form>

            <div className={styles.or}>
              <span>o</span>
            </div>

            <form onSubmit={joinWithLink} className={styles.block} noValidate>
              <h2 className={styles.blockTitle}>Unirse con un enlace</h2>
              <div className={styles.joinRow}>
                <div className="field" style={{ flex: 1 }}>
                  <label className="sr-only" htmlFor="link">
                    Enlace de la reunión
                  </label>
                  <div className={styles.inputIcon}>
                    <Link2 aria-hidden="true" />
                    <input
                      id="link"
                      className="input"
                      type="url"
                      inputMode="url"
                      placeholder="Pega el enlace de invitación"
                      value={link}
                      onChange={(e) => setLink(e.target.value)}
                      aria-invalid={error?.field === 'link'}
                      aria-describedby={error?.field === 'link' ? 'link-error' : undefined}
                    />
                  </div>
                </div>
                <button className="btn btn--secondary" type="submit" disabled={link.trim() === ''}>
                  Unirme
                </button>
              </div>
              {error?.field === 'link' && (
                <p id="link-error" className={styles.error} role="alert">
                  {error.text}
                </p>
              )}
            </form>
          </section>

          {admin === 'yes' && (
            <ActiveRooms rooms={rooms} onJoin={(r) => router.push(`/rooms/${r.name}?k=${r.k}`)} />
          )}
        </div>
      </main>
    </div>
  );
}

export default function Page() {
  return (
    <Suspense fallback={null}>
      <Home />
    </Suspense>
  );
}
