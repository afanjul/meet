'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import React, { Suspense, useEffect, useState } from 'react';
import { ArrowRight, Link2, MonitorUp, ShieldCheck, Video } from 'lucide-react';
import { Brand } from '@/lib/Brand';
import styles from '../styles/Landing.module.css';

const PIN_KEY = 'meet-pin';

function Home() {
  const router = useRouter();
  const params = useSearchParams();
  const [pin, setPin] = useState('');
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ field: 'pin' | 'link'; text: string } | null>(
    params?.get('acceso') === 'denegado'
      ? { field: 'link', text: 'Ese enlace no es válido o ha caducado.' }
      : null,
  );

  // Recuerda el PIN en este navegador para que crear una reunión sea un clic.
  useEffect(() => {
    try {
      setPin(localStorage.getItem(PIN_KEY) ?? '');
    } catch {}
  }, []);

  async function startMeeting(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const resp = await fetch('/api/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin }),
      });
      if (resp.status === 401) {
        setError({ field: 'pin', text: 'El PIN no es correcto.' });
        setBusy(false);
        return;
      }
      if (!resp.ok) throw new Error(String(resp.status));
      const { room, k } = (await resp.json()) as { room: string; k: string };
      try {
        localStorage.setItem(PIN_KEY, pin);
      } catch {}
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

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <Brand />
      </header>

      <main className={styles.main}>
        <section className={styles.intro}>
          <h1 className={styles.title}>Videollamadas del equipo, directas en el navegador.</h1>
          <p className={styles.lead}>
            Crea una sala con el PIN y envía el enlace. Quien lo recibe entra sin cuenta y sin
            instalar nada.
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

        <section className={styles.panel} aria-label="Empezar">
          <form onSubmit={startMeeting} className={styles.block} noValidate>
            <h2 className={styles.blockTitle}>Nueva reunión</h2>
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
                aria-describedby={error?.field === 'pin' ? 'pin-error' : undefined}
              />
              {error?.field === 'pin' && (
                <p id="pin-error" className={styles.error} role="alert">
                  {error.text}
                </p>
              )}
            </div>
            <button
              className="btn btn--primary btn--block"
              type="submit"
              disabled={busy || pin.length === 0}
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
