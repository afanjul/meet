'use client';
import * as React from 'react';

/** Lista de dispositivos de un tipo; se recarga al conceder permisos o al conectar uno. */
export function useDevices(kind: MediaDeviceKind, refreshKey: unknown) {
  const [devices, setDevices] = React.useState<MediaDeviceInfo[]>([]);
  React.useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) return;
    let alive = true;
    const load = () =>
      navigator.mediaDevices
        .enumerateDevices()
        .then((all) => {
          if (alive) setDevices(all.filter((d) => d.kind === kind && d.deviceId !== ''));
        })
        .catch(() => {});
    load();
    navigator.mediaDevices.addEventListener?.('devicechange', load);
    return () => {
      alive = false;
      navigator.mediaDevices.removeEventListener?.('devicechange', load);
    };
  }, [kind, refreshKey]);
  return devices;
}

/** Nombre legible de un dispositivo, sin el identificador USB que añade Chrome. */
export function deviceLabel(d: MediaDeviceInfo, index: number, fallback: string) {
  const label = d.label.replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)\s*$/i, '').trim();
  return label || `${fallback} ${index + 1}`;
}

export type JoinPrefs = {
  username: string;
  audioEnabled: boolean;
  videoEnabled: boolean;
  audioDeviceId?: string;
  videoDeviceId?: string;
};

const PREFS_KEY = 'meet-join-prefs';

export function loadPrefs(): JoinPrefs {
  const fallback: JoinPrefs = { username: '', audioEnabled: true, videoEnabled: true };
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (raw) return { ...fallback, ...JSON.parse(raw) };
    // La pantalla previa de LiveKit (versión anterior) guardaba el nombre en otra clave.
    const legacy = JSON.parse(localStorage.getItem('lk-user-choices') ?? 'null');
    if (typeof legacy?.username === 'string') return { ...fallback, username: legacy.username };
    return fallback;
  } catch {
    return fallback;
  }
}

export function savePrefs(prefs: JoinPrefs) {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {}
}

/** Iniciales para el avatar cuando la cámara está apagada. */
export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  const first = parts[0][0] ?? '';
  const last = parts.length > 1 ? parts[parts.length - 1][0] : '';
  return (first + last).toUpperCase();
}
