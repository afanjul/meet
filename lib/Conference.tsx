'use client';
import * as React from 'react';
import Link from 'next/link';
import {
  CarouselLayout,
  ConnectionQualityIndicator,
  ConnectionStateToast,
  FocusLayoutContainer,
  FocusToggle,
  formatChatMessageLinks,
  GridLayout,
  isTrackReference,
  LayoutContextProvider,
  ParticipantTile,
  RoomAudioRenderer,
  StartAudio,
  TrackReferenceOrPlaceholder,
  useChat,
  useCreateLayoutContext,
  useEnsureTrackRef,
  useIsMuted,
  useIsSpeaking,
  useLocalParticipant,
  useMediaDeviceSelect,
  usePinnedTracks,
  useRoomContext,
  useTracks,
  useTrackToggle,
  VideoTrack,
} from '@livekit/components-react';
import { isLocalTrack, LocalVideoTrack, RoomEvent, Track } from 'livekit-client';
import {
  Check,
  ChevronUp,
  Link2,
  MessageSquare,
  Mic,
  MicOff,
  MonitorUp,
  MonitorX,
  PhoneOff,
  SendHorizontal,
  Settings2,
  Video,
  VideoOff,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import styles from '../styles/Conference.module.css';
import { BackgroundPicker } from './BackgroundPicker';
import {
  applyBackground,
  BackgroundChoice,
  backgroundEffectsSupported,
  createBackgroundProcessor,
  loadBackground,
  saveBackground,
} from './background';
import { deviceLabel, initials } from './devices';

/* ------------------------------------------------------------------ */
/* Mosaico de un participante                                          */
/* ------------------------------------------------------------------ */

function Tile() {
  const trackRef = useEnsureTrackRef();
  const participant = trackRef.participant;
  const isScreen = trackRef.source === Track.Source.ScreenShare;
  const videoMuted = useIsMuted(trackRef);
  const micMuted = useIsMuted({ participant, source: Track.Source.Microphone });
  const speaking = useIsSpeaking(participant);
  const name = participant.name || participant.identity;
  const hasVideo = isTrackReference(trackRef) && !videoMuted;
  const mirror = participant.isLocal && !isScreen;

  return (
    <div className={styles.tile} data-speaking={speaking && !isScreen}>
      {hasVideo ? (
        <VideoTrack
          trackRef={trackRef}
          className={styles.tileVideo}
          data-fit={isScreen ? 'contain' : 'cover'}
          style={mirror ? { transform: 'scaleX(-1)' } : undefined}
        />
      ) : (
        <div className={styles.tileOff}>
          <span className={styles.tileAvatar}>{initials(name)}</span>
        </div>
      )}
      <div className={styles.tileMeta}>
        <span className={styles.tileName}>
          {!isScreen && micMuted && <MicOff aria-label="Micrófono apagado" />}
          <span className={styles.tileNameText}>
            {isScreen ? `Pantalla de ${name}` : name}
            {participant.isLocal && !isScreen ? ' (tú)' : ''}
          </span>
        </span>
        <ConnectionQualityIndicator className={styles.tileQuality} />
      </div>
      <FocusToggle className={styles.tileFocus} aria-label="Fijar en grande" />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Menú de dispositivo (flecha junto a micro y cámara)                 */
/* ------------------------------------------------------------------ */

/**
 * Lista de dispositivos, leída al montarse. Se monta solo con el menú o los ajustes abiertos:
 * así se vuelve a leer cada vez (si se leyó antes del permiso del navegador, salía vacía).
 */
function useDeviceList(kind: MediaDeviceKind) {
  const room = useRoomContext();
  const [denied, setDenied] = React.useState(false);
  const onError = React.useCallback((e: Error) => {
    if (e?.name === 'NotAllowedError' || e?.name === 'SecurityError') setDenied(true);
  }, []);
  const select = useMediaDeviceSelect({ kind, room, onError });
  const devices = select.devices.filter((d) => d.deviceId !== '');
  const empty = denied ? 'Sin permiso del navegador' : 'Sin dispositivos';
  return { ...select, devices, empty };
}

function DeviceMenu({ kind, label }: { kind: MediaDeviceKind; label: string }) {
  const [open, setOpen] = React.useState(false);
  const ref = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className={styles.menuWrap} ref={ref}>
      <button
        type="button"
        className="ctl-more"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Elegir ${label}`}
        onClick={() => setOpen((o) => !o)}
      >
        <ChevronUp />
      </button>
      {open && <DeviceMenuList kind={kind} label={label} onDone={() => setOpen(false)} />}
    </div>
  );
}

function DeviceMenuList(props: { kind: MediaDeviceKind; label: string; onDone: () => void }) {
  const { kind, label } = props;
  const { devices, activeDeviceId, setActiveMediaDevice, empty } = useDeviceList(kind);
  return (
    <div className={styles.menu} role="menu">
      <p className={styles.menuTitle}>{label[0].toUpperCase() + label.slice(1)}</p>
      {devices.length === 0 && <p className={styles.menuEmpty}>{empty}</p>}
      {devices.map((d, i) => {
        const active =
          d.deviceId === activeDeviceId ||
          (activeDeviceId === 'default' &&
            i === 0 &&
            !devices.some((x) => x.deviceId === 'default'));
        return (
          <button
            key={d.deviceId}
            type="button"
            role="menuitemradio"
            aria-checked={active}
            className={styles.menuItem}
            onClick={() => {
              setActiveMediaDevice(d.deviceId).catch(() =>
                toast.error('No se pudo cambiar el dispositivo.'),
              );
              props.onDone();
            }}
          >
            <span>{deviceLabel(d, i, label)}</span>
            {active && <Check aria-hidden="true" />}
          </button>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Barra de control                                                    */
/* ------------------------------------------------------------------ */

function useElapsed() {
  const [start] = React.useState(() => Date.now());
  const [now, setNow] = React.useState(start);
  React.useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const s = Math.floor((now - start) / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${pad(m)}:${pad(sec)}`;
}

function onDeviceError(e: Error) {
  const name = (e as { name?: string }).name;
  if (name === 'NotAllowedError') {
    toast.error('El navegador no ha dado permiso. Revísalo junto a la barra de direcciones.');
  } else {
    toast.error('No se pudo activar el dispositivo.');
  }
}

function ControlBar(props: {
  chatOpen: boolean;
  unread: number;
  onToggleChat: () => void;
  onOpenSettings: () => void;
  onCopyLink: () => void;
}) {
  const room = useRoomContext();
  const elapsed = useElapsed();
  const mic = useTrackToggle({ source: Track.Source.Microphone, onDeviceError });
  const cam = useTrackToggle({ source: Track.Source.Camera, onDeviceError });
  const screen = useTrackToggle({
    source: Track.Source.ScreenShare,
    captureOptions: { audio: true, selfBrowserSurface: 'include' },
    onDeviceError: (e) => {
      if ((e as { name?: string }).name !== 'NotAllowedError') onDeviceError(e);
    },
  });
  const [canShare, setCanShare] = React.useState(false);
  React.useEffect(
    () =>
      setCanShare(typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getDisplayMedia),
    [],
  );

  return (
    <div className={styles.bar} role="toolbar" aria-label="Controles de la llamada">
      <div className={styles.barInfo}>
        <span className={`${styles.barTime} mono`}>{elapsed}</span>
        <span className={styles.barSep} aria-hidden="true" />
        <span className={`${styles.barRoom} mono`}>{room.name}</span>
        <button
          type="button"
          className={styles.barLink}
          onClick={props.onCopyLink}
          aria-label="Copiar enlace de invitación"
          title="Copiar enlace de invitación"
        >
          <Link2 />
        </button>
      </div>

      <div className={styles.barMain}>
        <div className="ctl-split">
          <button
            type="button"
            className="ctl"
            data-state={mic.enabled ? 'on' : 'off'}
            aria-pressed={mic.enabled}
            aria-label={mic.enabled ? 'Apagar micrófono' : 'Encender micrófono'}
            title={mic.enabled ? 'Apagar micrófono' : 'Encender micrófono'}
            disabled={mic.pending}
            onClick={() => mic.toggle()}
          >
            {mic.enabled ? <Mic /> : <MicOff />}
          </button>
          <DeviceMenu kind="audioinput" label="micrófono" />
        </div>

        <div className="ctl-split">
          <button
            type="button"
            className="ctl"
            data-state={cam.enabled ? 'on' : 'off'}
            aria-pressed={cam.enabled}
            aria-label={cam.enabled ? 'Apagar cámara' : 'Encender cámara'}
            title={cam.enabled ? 'Apagar cámara' : 'Encender cámara'}
            disabled={cam.pending}
            onClick={() => cam.toggle()}
          >
            {cam.enabled ? <Video /> : <VideoOff />}
          </button>
          <DeviceMenu kind="videoinput" label="cámara" />
        </div>

        {canShare && (
          <button
            type="button"
            className="ctl"
            data-state={screen.enabled ? 'on-strong' : 'on'}
            aria-pressed={screen.enabled}
            aria-label={screen.enabled ? 'Dejar de compartir pantalla' : 'Compartir pantalla'}
            title={screen.enabled ? 'Dejar de compartir' : 'Compartir pantalla'}
            disabled={screen.pending}
            onClick={() => screen.toggle()}
          >
            {screen.enabled ? <MonitorX /> : <MonitorUp />}
          </button>
        )}

        <button
          type="button"
          className={`ctl ${styles.chatMobile}`}
          data-state={props.chatOpen ? 'on-strong' : 'on'}
          aria-pressed={props.chatOpen}
          aria-label="Chat"
          title="Chat"
          onClick={props.onToggleChat}
        >
          <MessageSquare />
          {props.unread > 0 && !props.chatOpen && (
            <span className="ctl__badge">{props.unread > 9 ? '9+' : props.unread}</span>
          )}
        </button>

        <button
          type="button"
          className="ctl"
          aria-label="Ajustes: dispositivos y fondo"
          title="Ajustes"
          onClick={props.onOpenSettings}
        >
          <Settings2 />
        </button>

        <button
          type="button"
          className="ctl ctl--leave"
          aria-label="Salir de la reunión"
          title="Salir"
          onClick={() => room.disconnect()}
        >
          <PhoneOff />
        </button>
      </div>

      <div className={styles.barSide}>
        <button
          type="button"
          className="ctl"
          data-state={props.chatOpen ? 'on-strong' : 'on'}
          aria-pressed={props.chatOpen}
          aria-label="Chat"
          title="Chat"
          onClick={props.onToggleChat}
        >
          <MessageSquare />
          {props.unread > 0 && !props.chatOpen && (
            <span className="ctl__badge">{props.unread > 9 ? '9+' : props.unread}</span>
          )}
        </button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Chat                                                                */
/* ------------------------------------------------------------------ */

const timeFmt = new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit' });

function ChatPanel(props: {
  open: boolean;
  onClose: () => void;
  chat: ReturnType<typeof useChat>;
}) {
  const { chatMessages, send, isSending } = props.chat;
  const [text, setText] = React.useState('');
  const listRef = React.useRef<HTMLOListElement>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [chatMessages.length, props.open]);

  React.useEffect(() => {
    if (props.open && window.matchMedia('(pointer: fine)').matches) inputRef.current?.focus();
  }, [props.open]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const msg = text.trim();
    if (!msg) return;
    setText('');
    try {
      await send(msg);
    } catch {
      toast.error('No se pudo enviar el mensaje.');
      setText(msg);
    }
  };

  return (
    <aside className={styles.chat} data-open={props.open} aria-label="Chat" hidden={!props.open}>
      <header className={styles.chatHead}>
        <h2 className={styles.chatTitle}>Chat</h2>
        <button type="button" className="ctl" aria-label="Cerrar chat" onClick={props.onClose}>
          <X />
        </button>
      </header>
      <ol className={styles.chatList} ref={listRef}>
        {chatMessages.length === 0 && (
          <li className={styles.chatEmpty}>
            Los mensajes solo los ven quienes están en la reunión y se borran al salir.
          </li>
        )}
        {chatMessages.map((m, i) => {
          const prev = chatMessages[i - 1];
          const mine = !!m.from?.isLocal;
          const grouped =
            prev &&
            prev.from?.identity === m.from?.identity &&
            m.timestamp - prev.timestamp < 60_000;
          return (
            <li key={m.id} className={styles.msg} data-mine={mine} data-grouped={!!grouped}>
              {!grouped && (
                <div className={styles.msgMeta}>
                  <span className={styles.msgName}>
                    {mine ? 'Tú' : m.from?.name || m.from?.identity}
                  </span>
                  <span className={styles.msgTime}>{timeFmt.format(m.timestamp)}</span>
                </div>
              )}
              <div className={styles.msgBody}>{formatChatMessageLinks(m.message)}</div>
            </li>
          );
        })}
      </ol>
      <form className={styles.chatForm} onSubmit={submit}>
        <label htmlFor="chat-input" className="sr-only">
          Mensaje
        </label>
        <input
          ref={inputRef}
          id="chat-input"
          className="input"
          placeholder="Escribe un mensaje"
          autoComplete="off"
          enterKeyHint="send"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <button
          type="submit"
          className="ctl"
          data-state="on-strong"
          aria-label="Enviar"
          disabled={isSending || !text.trim()}
        >
          <SendHorizontal />
        </button>
      </form>
    </aside>
  );
}

/* ------------------------------------------------------------------ */
/* Ajustes                                                             */
/* ------------------------------------------------------------------ */

function DeviceSelect({ kind, label }: { kind: MediaDeviceKind; label: string }) {
  const { devices, activeDeviceId, setActiveMediaDevice, empty } = useDeviceList(kind);
  const id = `settings-${kind}`;
  return (
    <div className="field">
      <label className="label" htmlFor={id}>
        {label}
      </label>
      <select
        id={id}
        className="select"
        value={activeDeviceId}
        disabled={devices.length === 0}
        onChange={(e) =>
          setActiveMediaDevice(e.target.value).catch(() =>
            toast.error('No se pudo cambiar el dispositivo.'),
          )
        }
      >
        {devices.length === 0 && <option value="">{empty}</option>}
        {devices.map((d, i) => (
          <option key={d.deviceId} value={d.deviceId}>
            {deviceLabel(d, i, label)}
          </option>
        ))}
      </select>
    </div>
  );
}

function SettingsDialog(props: { open: boolean; onClose: () => void; onCopyLink: () => void }) {
  const room = useRoomContext();
  const { cameraTrack } = useLocalParticipant();
  const [background, setBackground] = React.useState<BackgroundChoice>(() => loadBackground());
  const [effects, setEffects] = React.useState(false);
  const [canPickSpeaker, setCanPickSpeaker] = React.useState(false);
  const dialogRef = React.useRef<HTMLDialogElement>(null);

  React.useEffect(() => {
    setEffects(backgroundEffectsSupported());
    setCanPickSpeaker(
      typeof HTMLMediaElement !== 'undefined' && 'setSinkId' in HTMLMediaElement.prototype,
    );
  }, []);

  React.useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (props.open && !d.open) d.showModal();
    if (!props.open && d.open) d.close();
  }, [props.open]);

  const choose = (choice: BackgroundChoice) => {
    setBackground(choice);
    saveBackground(choice);
    const track = cameraTrack?.track;
    if (track && isLocalTrack(track)) {
      applyBackground(track as LocalVideoTrack, choice);
    } else if (room.options.videoCaptureDefaults) {
      // Sin cámara activa: se aplicará al encenderla.
      room.options.videoCaptureDefaults.processor = createBackgroundProcessor(choice);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      onClose={props.onClose}
      onClick={(e) => e.target === dialogRef.current && props.onClose()}
      aria-labelledby="settings-title"
    >
      <div className={styles.dialogInner}>
        <header className={styles.dialogHead}>
          <h2 id="settings-title" className={styles.dialogTitle}>
            Ajustes
          </h2>
          <button type="button" className="ctl" aria-label="Cerrar ajustes" onClick={props.onClose}>
            <X />
          </button>
        </header>

        <section className={styles.dialogSection}>
          <h3 className={styles.sectionTitle}>Audio</h3>
          {props.open && <DeviceSelect kind="audioinput" label="Micrófono" />}
          {props.open && canPickSpeaker && <DeviceSelect kind="audiooutput" label="Altavoz" />}
        </section>

        <section className={styles.dialogSection}>
          <h3 className={styles.sectionTitle}>Vídeo</h3>
          {props.open && <DeviceSelect kind="videoinput" label="Cámara" />}
          {effects && (
            <div className="field">
              <span className="label">Fondo</span>
              <BackgroundPicker value={background} onChange={choose} />
            </div>
          )}
        </section>

        <section className={styles.dialogSection}>
          <h3 className={styles.sectionTitle}>Invitar</h3>
          <button type="button" className="btn btn--secondary" onClick={props.onCopyLink}>
            <Link2 aria-hidden="true" />
            Copiar enlace de invitación
          </button>
        </section>
      </div>
    </dialog>
  );
}

/* ------------------------------------------------------------------ */
/* Sala                                                                */
/* ------------------------------------------------------------------ */

export function Conference() {
  const room = useRoomContext();
  const [chatOpen, setChatOpen] = React.useState(false);
  const [settingsOpen, setSettingsOpen] = React.useState(false);
  const [seen, setSeen] = React.useState(0);
  const chat = useChat();
  const lastAutoFocused = React.useRef<TrackReferenceOrPlaceholder | null>(null);

  const tracks = useTracks(
    [
      { source: Track.Source.Camera, withPlaceholder: true },
      { source: Track.Source.ScreenShare, withPlaceholder: false },
    ],
    { updateOnlyOn: [RoomEvent.ActiveSpeakersChanged], onlySubscribed: false },
  );
  const layoutContext = useCreateLayoutContext();
  const screenShareTracks = tracks
    .filter(isTrackReference)
    .filter((t) => t.publication.source === Track.Source.ScreenShare);
  const focusTrack = usePinnedTracks(layoutContext)?.[0];
  const carouselTracks = tracks.filter((t) => t !== focusTrack);

  // Igual que el VideoConference de LiveKit: la pantalla compartida pasa a grande sola.
  React.useEffect(() => {
    if (
      screenShareTracks.some((t) => t.publication.isSubscribed || t.participant.isLocal) &&
      lastAutoFocused.current === null
    ) {
      layoutContext.pin.dispatch?.({ msg: 'set_pin', trackReference: screenShareTracks[0] });
      lastAutoFocused.current = screenShareTracks[0];
    } else if (
      lastAutoFocused.current &&
      !screenShareTracks.some(
        (t) => t.publication.trackSid === lastAutoFocused.current?.publication?.trackSid,
      )
    ) {
      layoutContext.pin.dispatch?.({ msg: 'clear_pin' });
      lastAutoFocused.current = null;
    }
    if (focusTrack && !isTrackReference(focusTrack)) {
      const updated = tracks.find(
        (t) =>
          t.participant.identity === focusTrack.participant.identity &&
          t.source === focusTrack.source,
      );
      if (updated !== focusTrack && updated && isTrackReference(updated)) {
        layoutContext.pin.dispatch?.({ msg: 'set_pin', trackReference: updated });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    screenShareTracks.map((r) => `${r.publication.trackSid}_${r.publication.isSubscribed}`).join(),
    focusTrack?.publication?.trackSid,
    tracks,
  ]);

  const others = chat.chatMessages.filter((m) => !m.from?.isLocal).length;
  React.useEffect(() => {
    if (chatOpen) setSeen(others);
  }, [chatOpen, others]);
  const unread = Math.max(0, others - seen);

  const copyLink = React.useCallback(async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast.success('Enlace copiado');
    } catch {
      toast.error('No se pudo copiar el enlace.');
    }
  }, []);

  return (
    <LayoutContextProvider value={layoutContext}>
      <div className={styles.room} data-lk-theme="default">
        <div className={styles.body}>
          <div className={styles.stage}>
            {!focusTrack ? (
              <div className="lk-grid-layout-wrapper" style={{ height: '100%' }}>
                <GridLayout tracks={tracks}>
                  <ParticipantTile>
                    <Tile />
                  </ParticipantTile>
                </GridLayout>
              </div>
            ) : (
              <div className="lk-focus-layout-wrapper" style={{ height: '100%' }}>
                <FocusLayoutContainer>
                  <CarouselLayout tracks={carouselTracks}>
                    <ParticipantTile>
                      <Tile />
                    </ParticipantTile>
                  </CarouselLayout>
                  <ParticipantTile trackRef={focusTrack}>
                    <Tile />
                  </ParticipantTile>
                </FocusLayoutContainer>
              </div>
            )}
          </div>
          <ChatPanel open={chatOpen} onClose={() => setChatOpen(false)} chat={chat} />
        </div>

        <ControlBar
          chatOpen={chatOpen}
          unread={unread}
          onToggleChat={() => setChatOpen((o) => !o)}
          onOpenSettings={() => setSettingsOpen(true)}
          onCopyLink={copyLink}
        />

        <SettingsDialog
          open={settingsOpen}
          onClose={() => setSettingsOpen(false)}
          onCopyLink={copyLink}
        />
        <StartAudio
          label="Activar el sonido de la reunión"
          className={`btn btn--primary ${styles.startAudio}`}
        />
        <RoomAudioRenderer />
        <ConnectionStateToast />
      </div>
    </LayoutContextProvider>
  );
}

/* ------------------------------------------------------------------ */
/* Pantalla tras salir                                                 */
/* ------------------------------------------------------------------ */

export function LeftScreen(props: { onRejoin: () => void }) {
  return (
    <div className={styles.left}>
      <div className={styles.leftInner}>
        <h1 className={styles.leftTitle}>Has salido de la reunión</h1>
        <p className={styles.leftLead}>El enlace sigue valiendo si quieres volver a entrar.</p>
        <div className={styles.leftActions}>
          <button type="button" className="btn btn--primary" onClick={props.onRejoin}>
            Volver a entrar
          </button>
          <Link className="btn btn--secondary" href="/">
            Ir al inicio
          </Link>
        </div>
      </div>
    </div>
  );
}
