import { BackgroundProcessor, supportsBackgroundProcessors } from '@livekit/track-processors';
import type { LocalVideoTrack, Track, TrackProcessor } from 'livekit-client';
import Desk from '../public/background-images/samantha-gades-BlIhVfXbi9s-unsplash.jpg';
import Nature from '../public/background-images/ali-kazal-tbw_KQE3Cbg-unsplash.jpg';

// Fondo de la cámara elegido por el usuario. Se guarda en localStorage para que la elección
// hecha en la pantalla previa siga aplicándose dentro de la reunión y en la siguiente visita.

export type BackgroundChoice =
  | { type: 'none' }
  | { type: 'blur'; radius?: number }
  | { type: 'image'; src: string; custom?: boolean };

export const BACKGROUND_IMAGES = [
  { name: 'Despacho', src: Desk.src },
  { name: 'Naturaleza', src: Nature.src },
];

const STORAGE_KEY = 'meet-background';
const CUSTOM_KEY = 'meet-background-custom';
export const BLUR_MIN = 4;
export const BLUR_MAX = 40;
export const BLUR_DEFAULT = 16;

export function blurRadius(choice: BackgroundChoice): number {
  if (choice.type !== 'blur' || typeof choice.radius !== 'number') return BLUR_DEFAULT;
  return Math.min(BLUR_MAX, Math.max(BLUR_MIN, choice.radius));
}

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

const BLUR_KEY = 'meet-blur-radius';

/** Última intensidad de desenfoque elegida, para recuperarla al volver a desenfocar. */
export function loadBlurRadius(): number {
  try {
    const v = Number(localStorage.getItem(BLUR_KEY));
    if (v >= BLUR_MIN && v <= BLUR_MAX) return v;
  } catch {}
  return BLUR_DEFAULT;
}

export function saveBackground(choice: BackgroundChoice) {
  try {
    if (choice.type === 'blur') localStorage.setItem(BLUR_KEY, String(blurRadius(choice)));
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

type SwitchOptions =
  | { mode: 'background-blur'; blurRadius: number }
  | { mode: 'virtual-background'; imagePath: string }
  | { mode: 'disabled' };

function switchOptions(choice: BackgroundChoice): SwitchOptions {
  if (choice.type === 'blur') return { mode: 'background-blur', blurRadius: blurRadius(choice) };
  if (choice.type === 'image') return { mode: 'virtual-background', imagePath: choice.src };
  return { mode: 'disabled' };
}

export function createBackgroundProcessor(
  choice: BackgroundChoice,
): TrackProcessor<Track.Kind.Video> | undefined {
  if (!backgroundEffectsSupported() || choice.type === 'none') return undefined;
  return BackgroundProcessor(switchOptions(choice)) as TrackProcessor<Track.Kind.Video>;
}

type Switchable = { switchTo: (o: SwitchOptions) => Promise<void> };

/**
 * Aplica (o quita) el fondo a una pista de cámara local. Si la pista ya tiene el procesador,
 * cambia su modo en caliente: no recarga el modelo ni hace parpadear la imagen.
 */
export async function applyBackground(track: LocalVideoTrack, choice: BackgroundChoice) {
  try {
    const current = track.getProcessor() as unknown as Partial<Switchable> | undefined;
    if (current && typeof current.switchTo === 'function') {
      await current.switchTo(switchOptions(choice));
      return;
    }
    const processor = createBackgroundProcessor(choice);
    if (processor) await track.setProcessor(processor);
  } catch (e) {
    console.warn('No se pudo aplicar el fondo', e);
  }
}

export function sameBackground(a: BackgroundChoice, b: BackgroundChoice): boolean {
  if (a.type !== b.type) return false;
  if (a.type === 'image' && b.type === 'image') return a.src === b.src;
  return true;
}

// Ficheros que descarga MediaPipe al activar el primer fondo (unos 9,7 MB en total).
// Deben coincidir con la versión de @mediapipe/tasks-vision que usa @livekit/track-processors
// (ver "dependencies" en su dist/index.mjs). Si no coinciden, la precarga solo desperdicia bytes.
const MEDIAPIPE_ASSETS = [
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm/vision_wasm_internal.js',
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm/vision_wasm_internal.wasm',
  'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite',
];

let warmedUp = false;

/**
 * Descarga en segundo plano el motor de fondos para que activarlo (en la pantalla previa o
 * en la sala) no espere a la red. Solo cuando el navegador está libre, nunca con ahorro de
 * datos o red lenta, y en móvil solo si la persona ya usa un fondo.
 */
export function warmUpBackgroundEffects() {
  if (warmedUp || !backgroundEffectsSupported()) return;
  const conn = (
    navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }
  ).connection;
  if (conn?.saveData || /2g/.test(conn?.effectiveType ?? '')) return;
  const inUse = loadBackground().type !== 'none';
  if (!inUse && !window.matchMedia('(pointer: fine)').matches) return;
  warmedUp = true;
  const run = () => {
    for (const url of MEDIAPIPE_ASSETS) {
      fetch(url, { mode: 'cors', credentials: 'omit', priority: 'low' } as RequestInit).catch(
        () => {},
      );
    }
  };
  if ('requestIdleCallback' in window) window.requestIdleCallback(run, { timeout: 5000 });
  else setTimeout(run, 2000);
}
