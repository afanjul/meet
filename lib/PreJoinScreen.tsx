'use client';
import * as React from 'react';
import {
  createLocalAudioTrack,
  createLocalVideoTrack,
  LocalAudioTrack,
  LocalVideoTrack,
  VideoPresets,
} from 'livekit-client';
import type { LocalUserChoices } from '@livekit/components-react';
import { Check, Link2, Mic, MicOff, Video, VideoOff } from 'lucide-react';
import styles from '../styles/PreJoin.module.css';
import { Brand } from './Brand';
import { BackgroundPicker } from './BackgroundPicker';
import { MicLevel } from './MicLevel';
import {
  applyBackground,
  BackgroundChoice,
  backgroundEffectsSupported,
  loadBackground,
  saveBackground,
  warmUpBackgroundEffects,
} from './background';
import { deviceLabel, initials, JoinPrefs, loadPrefs, savePrefs, useDevices } from './devices';

function mediaErrorText(e: unknown, what: 'cámara' | 'micrófono') {
  const name = (e as { name?: string })?.name;
  const the = what === 'cámara' ? 'la cámara' : 'el micrófono';
  if (name === 'NotAllowedError' || name === 'SecurityError')
    return `El navegador no deja usar ${the}. Dale permiso junto a la barra de direcciones.`;
  if (name === 'NotFoundError' || name === 'OverconstrainedError')
    return what === 'cámara'
      ? 'No se encuentra ninguna cámara.'
      : 'No se encuentra ningún micrófono.';
  if (name === 'NotReadableError') return `Otra aplicación está usando ${the}.`;
  return `No se pudo abrir ${the}.`;
}

/** Pistas de la vista previa que pasan a la sala, para no volver a abrir cámara y micro. */
export type JoinTracks = { video?: LocalVideoTrack; audio?: LocalAudioTrack };

export function PreJoinScreen(props: {
  roomName: string;
  onSubmit: (choices: LocalUserChoices, tracks: JoinTracks) => Promise<void> | void;
}) {
  const [prefs, setPrefs] = React.useState<JoinPrefs>({
    username: '',
    audioEnabled: true,
    videoEnabled: true,
  });
  const [ready, setReady] = React.useState(false);
  const [background, setBackground] = React.useState<BackgroundChoice>({ type: 'none' });
  const [effects, setEffects] = React.useState(false);
  const [videoTrack, setVideoTrack] = React.useState<LocalVideoTrack>();
  const [audioTrack, setAudioTrack] = React.useState<LocalAudioTrack>();
  const [videoError, setVideoError] = React.useState<string>();
  const [audioError, setAudioError] = React.useState<string>();
  const [joining, setJoining] = React.useState(false);
  const [copied, setCopied] = React.useState(false);
  const videoEl = React.useRef<HTMLVideoElement>(null);
  const nameRef = React.useRef<HTMLInputElement>(null);
  // Al entrar, las pistas pasan a la sala: desmontar esta pantalla no debe pararlas.
  const handedOff = React.useRef(false);

  React.useEffect(() => {
    setPrefs(loadPrefs());
    setBackground(loadBackground());
    warmUpBackgroundEffects();
    setEffects(backgroundEffectsSupported());
    setReady(true);
  }, []);

  const update = (patch: Partial<JoinPrefs>) =>
    setPrefs((p) => {
      const next = { ...p, ...patch };
      savePrefs(next);
      return next;
    });

  // Cámara de la vista previa.
  React.useEffect(() => {
    if (!ready || !prefs.videoEnabled) {
      setVideoTrack(undefined);
      return;
    }
    let alive = true;
    let created: LocalVideoTrack | undefined;
    setVideoError(undefined);
    createLocalVideoTrack({
      deviceId: prefs.videoDeviceId,
      resolution: VideoPresets.h720.resolution,
      facingMode: 'user',
    })
      .then(async (t) => {
        if (!alive) return t.stop();
        created = t;
        setVideoTrack(t);
        const id = await t.getDeviceId(false);
        if (id && id !== prefs.videoDeviceId) update({ videoDeviceId: id });
      })
      .catch((e) => alive && setVideoError(mediaErrorText(e, 'cámara')));
    return () => {
      alive = false;
      if (!handedOff.current) created?.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, prefs.videoEnabled, prefs.videoDeviceId]);

  // Micrófono de la vista previa (para el medidor de nivel).
  React.useEffect(() => {
    if (!ready || !prefs.audioEnabled) {
      setAudioTrack(undefined);
      return;
    }
    let alive = true;
    let created: LocalAudioTrack | undefined;
    setAudioError(undefined);
    createLocalAudioTrack({ deviceId: prefs.audioDeviceId })
      .then(async (t) => {
        if (!alive) return t.stop();
        created = t;
        setAudioTrack(t);
        const id = await t.getDeviceId(false);
        if (id && id !== prefs.audioDeviceId) update({ audioDeviceId: id });
      })
      .catch((e) => alive && setAudioError(mediaErrorText(e, 'micrófono')));
    return () => {
      alive = false;
      if (!handedOff.current) created?.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, prefs.audioEnabled, prefs.audioDeviceId]);

  React.useEffect(() => {
    const el = videoEl.current;
    if (!videoTrack || !el) return;
    videoTrack.attach(el);
    return () => {
      videoTrack.detach(el);
    };
  }, [videoTrack]);

  React.useEffect(() => {
    if (videoTrack) applyBackground(videoTrack, background);
  }, [videoTrack, background]);

  const cams = useDevices('videoinput', videoTrack);
  const mics = useDevices('audioinput', audioTrack);

  const changeBackground = (choice: BackgroundChoice) => {
    setBackground(choice);
    saveBackground(choice);
  };

  const name = prefs.username.trim();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name) {
      nameRef.current?.focus();
      return;
    }
    setJoining(true);
    const audioEnabled = prefs.audioEnabled && !audioError;
    const videoEnabled = prefs.videoEnabled && !videoError;
    handedOff.current = true;
    try {
      await props.onSubmit(
        {
          username: name,
          audioEnabled,
          videoEnabled,
          audioDeviceId: prefs.audioDeviceId ?? '',
          videoDeviceId: prefs.videoDeviceId ?? '',
        },
        {
          video: videoEnabled ? videoTrack : undefined,
          audio: audioEnabled ? audioTrack : undefined,
        },
      );
    } catch {
      handedOff.current = false;
    } finally {
      setJoining(false);
    }
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {}
  };

  const camOn = prefs.videoEnabled && !videoError;
  const micOn = prefs.audioEnabled && !audioError;

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <Brand />
        <span className={`${styles.room} mono`}>{props.roomName}</span>
      </header>

      <main className={styles.main}>
        <section className={styles.stage} aria-label="Vista previa">
          <div className={styles.preview}>
            {camOn && videoTrack ? (
              <video ref={videoEl} className={styles.video} muted playsInline autoPlay />
            ) : (
              <div className={styles.off}>
                <span className={styles.avatar}>{initials(prefs.username)}</span>
                <p className={styles.offText}>
                  {videoError ?? (prefs.videoEnabled ? 'Abriendo la cámara…' : 'Cámara apagada')}
                </p>
              </div>
            )}

            <div className={styles.overlay}>
              <span className={styles.level}>
                {micOn && audioTrack ? (
                  <MicLevel track={audioTrack} />
                ) : (
                  <MicOff aria-hidden="true" />
                )}
              </span>
              <div className={styles.toggles}>
                <button
                  type="button"
                  className="ctl ctl--glass"
                  data-state={micOn ? 'on' : 'off'}
                  aria-pressed={micOn}
                  aria-label={micOn ? 'Apagar micrófono' : 'Encender micrófono'}
                  title={audioError ?? (micOn ? 'Apagar micrófono' : 'Encender micrófono')}
                  onClick={() => update({ audioEnabled: !prefs.audioEnabled })}
                >
                  {micOn ? <Mic /> : <MicOff />}
                </button>
                <button
                  type="button"
                  className="ctl ctl--glass"
                  data-state={camOn ? 'on' : 'off'}
                  aria-pressed={camOn}
                  aria-label={camOn ? 'Apagar cámara' : 'Encender cámara'}
                  title={videoError ?? (camOn ? 'Apagar cámara' : 'Encender cámara')}
                  onClick={() => update({ videoEnabled: !prefs.videoEnabled })}
                >
                  {camOn ? <Video /> : <VideoOff />}
                </button>
              </div>
            </div>
          </div>

          <div className={styles.devices}>
            <div className="field">
              <label className="label" htmlFor="mic-select">
                Micrófono
              </label>
              <select
                id="mic-select"
                className="select"
                value={prefs.audioDeviceId ?? ''}
                onChange={(e) => update({ audioDeviceId: e.target.value, audioEnabled: true })}
                disabled={mics.length === 0}
              >
                {mics.length === 0 && <option value="">Sin micrófonos</option>}
                {mics.map((d, i) => (
                  <option key={d.deviceId} value={d.deviceId}>
                    {deviceLabel(d, i, 'Micrófono')}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label className="label" htmlFor="cam-select">
                Cámara
              </label>
              <select
                id="cam-select"
                className="select"
                value={prefs.videoDeviceId ?? ''}
                onChange={(e) => update({ videoDeviceId: e.target.value, videoEnabled: true })}
                disabled={cams.length === 0}
              >
                {cams.length === 0 && <option value="">Sin cámaras</option>}
                {cams.map((d, i) => (
                  <option key={d.deviceId} value={d.deviceId}>
                    {deviceLabel(d, i, 'Cámara')}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {effects && (
            <div className={styles.backgrounds}>
              <span className="label">Fondo</span>
              <BackgroundPicker value={background} onChange={changeBackground} />
            </div>
          )}
        </section>

        <section className={styles.side} aria-labelledby="join-title">
          <h1 id="join-title" className={styles.title}>
            ¿Todo listo para entrar?
          </h1>
          <p className={styles.lead}>
            Revisa la cámara y el micrófono. Puedes cambiarlos también durante la reunión.
          </p>

          <form className={styles.form} onSubmit={submit} noValidate>
            <div className="field">
              <label className="label" htmlFor="username">
                Tu nombre
              </label>
              <input
                ref={nameRef}
                id="username"
                className="input"
                type="text"
                autoComplete="name"
                enterKeyHint="go"
                placeholder="Cómo te verán los demás"
                maxLength={40}
                value={prefs.username}
                onChange={(e) => update({ username: e.target.value })}
              />
            </div>
            <button
              type="submit"
              className="btn btn--primary btn--block"
              disabled={!name || joining}
            >
              {joining ? 'Entrando…' : 'Entrar en la reunión'}
            </button>
            <button type="button" className="btn btn--secondary btn--block" onClick={copyLink}>
              {copied ? <Check aria-hidden="true" /> : <Link2 aria-hidden="true" />}
              {copied ? 'Enlace copiado' : 'Copiar enlace de invitación'}
            </button>
          </form>
        </section>
      </main>
    </div>
  );
}
