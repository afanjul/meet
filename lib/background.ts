import {
  BackgroundBlur,
  supportsBackgroundProcessors,
  VirtualBackground,
} from '@livekit/track-processors';
import type { LocalVideoTrack, Track, TrackProcessor } from 'livekit-client';
import Desk from '../public/background-images/samantha-gades-BlIhVfXbi9s-unsplash.jpg';
import Nature from '../public/background-images/ali-kazal-tbw_KQE3Cbg-unsplash.jpg';

// Fondo de la cámara elegido por el usuario. Se guarda en localStorage para que la elección
// hecha en la pantalla previa siga aplicándose dentro de la reunión y en la siguiente visita.

export type BackgroundChoice =
  | { type: 'none' }
  | { type: 'blur' }
  | { type: 'image'; src: string; custom?: boolean };

export const BACKGROUND_IMAGES = [
  { name: 'Despacho', src: Desk.src },
  { name: 'Naturaleza', src: Nature.src },
];

const STORAGE_KEY = 'meet-background';
const CUSTOM_KEY = 'meet-background-custom';
const BLUR_RADIUS = 12;

export function backgroundEffectsSupported(): boolean {
  try {
    return typeof window !== 'undefined' && supportsBackgroundProcessors();
  } catch {
    return false;
  }
}

export function loadBackground(): BackgroundChoice {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { type: 'none' };
    const parsed = JSON.parse(raw) as BackgroundChoice;
    if (parsed.type === 'image' && parsed.custom) {
      const custom = loadCustomImage();
      return custom ? { type: 'image', src: custom, custom: true } : { type: 'none' };
    }
    if (parsed.type === 'blur' || parsed.type === 'none' || parsed.type === 'image') return parsed;
  } catch {}
  return { type: 'none' };
}

export function saveBackground(choice: BackgroundChoice) {
  try {
    // La imagen propia va en otra clave: no se duplica el data URL.
    const stored =
      choice.type === 'image' && choice.custom ? { type: 'image', custom: true } : choice;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
  } catch {}
}

export function loadCustomImage(): string | null {
  try {
    return localStorage.getItem(CUSTOM_KEY);
  } catch {
    return null;
  }
}

function saveCustomImage(dataUrl: string) {
  try {
    localStorage.setItem(CUSTOM_KEY, dataUrl);
  } catch {}
}

/** Reduce la imagen subida a 1280 px de ancho en JPEG para que quepa en localStorage. */
export async function prepareCustomImage(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('No se pudo leer la imagen'));
      el.src = url;
    });
    const scale = Math.min(1, 1280 / img.naturalWidth);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    saveCustomImage(dataUrl);
    return dataUrl;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function createBackgroundProcessor(
  choice: BackgroundChoice,
): TrackProcessor<Track.Kind.Video> | undefined {
  if (!backgroundEffectsSupported()) return undefined;
  if (choice.type === 'blur') return BackgroundBlur(BLUR_RADIUS);
  if (choice.type === 'image') return VirtualBackground(choice.src);
  return undefined;
}

/** Aplica (o quita) el fondo a una pista de cámara local. */
export async function applyBackground(track: LocalVideoTrack, choice: BackgroundChoice) {
  const processor = createBackgroundProcessor(choice);
  try {
    if (processor) {
      await track.setProcessor(processor);
    } else if (track.getProcessor()) {
      await track.stopProcessor();
    }
  } catch (e) {
    console.warn('No se pudo aplicar el fondo', e);
  }
}

export function sameBackground(a: BackgroundChoice, b: BackgroundChoice): boolean {
  if (a.type !== b.type) return false;
  if (a.type === 'image' && b.type === 'image') return a.src === b.src;
  return true;
}
