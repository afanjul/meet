'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import React, { Suspense, useEffect, useState } from 'react';
import styles from '../styles/Landing.module.css';

const PIN_KEY = 'meet-pin';

function Chip(props: { children: React.ReactNode; icon: React.ReactNode }) {
  return (
    <span className={styles.chip}>
      {props.icon}
      {props.children}
    </span>
  );
}

function Home() {
  const router = useRouter();
  const params = useSearchParams();
  const [pin, setPin] = useState('');
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(
    params?.get('acceso') === 'denegado' ? 'Ese enlace no es válido o ha caducado.' : null,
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
        setError('PIN incorrecto.');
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
      setError('No se pudo crear la reunión. Inténtalo de nuevo.');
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
      setError('Pega el enlace completo de la reunión.');
    }
  }

  return (
    <div className={styles.content}>
      <div className={styles.brand}>
        <div className={styles.logo} aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h7A2.5 2.5 0 0 1 16 6.5v2.1l3.7-2.5a.9.9 0 0 1 1.4.75v10.3a.9.9 0 0 1-1.4.75L16 15.4v2.1a2.5 2.5 0 0 1-2.5 2.5h-7A2.5 2.5 0 0 1 4 17.5v-11Z" />
          </svg>
        </div>
        <span className={styles.brandName}>Meet</span>
      </div>

      <div className={styles.hero}>
        <h1 className={styles.title}>
          Reuniones al instante.
          <br />
          <em>Sin complicaciones.</em>
        </h1>
        <p className={styles.subtitle}>
          Vídeo, audio y pantalla compartida en alta calidad. Crea una sala y comparte el enlace.
        </p>
      </div>

      <div className={styles.card}>
        <form onSubmit={startMeeting} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          <div>
            <label className={styles.label} htmlFor="pin">
              PIN para crear reuniones
            </label>
            <input
              id="pin"
              className={styles.input}
              type="password"
              inputMode="text"
              autoComplete="current-password"
              placeholder="••••••••"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              required
            />
          </div>
          <button className={styles.primary} type="submit" disabled={busy || pin.length === 0}>
            {busy ? 'Creando sala…' : 'Nueva reunión'}
          </button>
        </form>

        <div className={styles.divider}>o</div>

        <form onSubmit={joinWithLink}>
          <label className={styles.label} htmlFor="link">
            ¿Te han invitado? Pega el enlace
          </label>
          <div className={styles.joinRow}>
            <input
              id="link"
              className={styles.input}
              type="text"
              placeholder="https://meet.mypalbin.com/rooms/…"
              value={link}
              onChange={(e) => setLink(e.target.value)}
              required
            />
            <button className={styles.ghost} type="submit">
              Unirme
            </button>
          </div>
        </form>

        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
      </div>

      <div className={styles.chips}>
        <Chip
          icon={
            <svg viewBox="0 0 24 24">
              <rect x="3" y="4" width="18" height="12" rx="2" />
              <path d="M8 20h8M12 16v4" />
            </svg>
          }
        >
          Compartir pantalla
        </Chip>
        <Chip
          icon={
            <svg viewBox="0 0 24 24">
              <path d="M12 3v18M7 8v8M17 8v8M2 11v2M22 11v2" />
            </svg>
          }
        >
          Audio y vídeo HD
        </Chip>
        <Chip
          icon={
            <svg viewBox="0 0 24 24">
              <circle cx="12" cy="8" r="3.5" />
              <path d="M5 20a7 7 0 0 1 14 0" />
            </svg>
          }
        >
          Sin instalar ni crear cuenta
        </Chip>
      </div>
    </div>
  );
}

export default function Page() {
  return (
    <main className={styles.page}>
      <div className={styles.aurora} aria-hidden="true">
        <div className={`${styles.blob} ${styles.blob1}`} />
        <div className={`${styles.blob} ${styles.blob2}`} />
        <div className={`${styles.blob} ${styles.blob3}`} />
      </div>
      <div className={styles.grid} aria-hidden="true" />
      <Suspense fallback={null}>
        <Home />
      </Suspense>
    </main>
  );
}
