'use client';

import React from 'react';
import { decodePassphrase } from '@/lib/client-utils';
import { DebugMode } from '@/lib/Debug';
import { KeyboardShortcuts } from '@/lib/KeyboardShortcuts';
import { RecordingIndicator } from '@/lib/RecordingIndicator';
import { ConnectionDetails } from '@/lib/types';
import { LocalUserChoices, RoomContext } from '@livekit/components-react';
import toast from 'react-hot-toast';
import { JoinTracks, PreJoinScreen } from '@/lib/PreJoinScreen';
import { Conference, LeftScreen } from '@/lib/Conference';
import {
  ExternalE2EEKeyProvider,
  RoomOptions,
  VideoCodec,
  VideoPresets,
  Room,
  DeviceUnsupportedError,
  RoomConnectOptions,
  RoomEvent,
  Track,
  TrackPublishDefaults,
  VideoCaptureOptions,
} from 'livekit-client';
import { useSetupE2EE } from '@/lib/useSetupE2EE';
import { useLowCPUOptimizer } from '@/lib/usePerfomanceOptimiser';
import { createBackgroundProcessor, loadBackground } from '@/lib/background';
import { useScreenShareQuality } from '@/lib/useScreenShareQuality';

const CONN_DETAILS_ENDPOINT =
  process.env.NEXT_PUBLIC_CONN_DETAILS_ENDPOINT ?? '/api/connection-details';

export function PageClientImpl(props: {
  roomName: string;
  serverUrl?: string;
  region?: string;
  hq: boolean;
  codec: VideoCodec;
  singlePeerConnection: boolean;
}) {
  const [preJoinChoices, setPreJoinChoices] = React.useState<LocalUserChoices | undefined>(
    undefined,
  );
  const [connectionDetails, setConnectionDetails] = React.useState<ConnectionDetails | undefined>(
    undefined,
  );
  const [left, setLeft] = React.useState(false);
  const joinTracks = React.useRef<JoinTracks>({});

  // DNS and TLS state is cached by the browser, not the Room, so warming up on a separate Room
  // speeds up the conference Room's connect.
  React.useEffect(() => {
    if (props.serverUrl) {
      new Room().prepareConnection(props.serverUrl);
    }
  }, [props.serverUrl]);

  const handlePreJoinSubmit = React.useCallback(
    async (values: LocalUserChoices, tracks: JoinTracks) => {
      joinTracks.current = tracks;
      setPreJoinChoices(values);
      const url = new URL(CONN_DETAILS_ENDPOINT, window.location.origin);
      url.searchParams.append('roomName', props.roomName);
      url.searchParams.append('participantName', values.username);
      if (props.region) {
        url.searchParams.append('region', props.region);
      }
      // El enlace de la reunión lleva una firma (?k=...) que el servidor valida.
      const k = new URLSearchParams(window.location.search).get('k');
      if (k) {
        url.searchParams.append('k', k);
      }
      const connectionDetailsResp = await fetch(url.toString());
      if (!connectionDetailsResp.ok) {
        window.location.href = '/?acceso=denegado';
        return;
      }
      const connectionDetailsData = await connectionDetailsResp.json();
      setConnectionDetails(connectionDetailsData);
    },
    [],
  );

  if (left) {
    return (
      <main style={{ height: '100%' }}>
        <LeftScreen onRejoin={() => window.location.reload()} />
      </main>
    );
  }

  return (
    <main style={{ height: '100%' }}>
      {connectionDetails === undefined || preJoinChoices === undefined ? (
        <PreJoinScreen roomName={props.roomName} onSubmit={handlePreJoinSubmit} />
      ) : (
        <VideoConferenceComponent
          connectionDetails={connectionDetails}
          userChoices={preJoinChoices}
          initialTracks={joinTracks.current}
          onLeave={() => setLeft(true)}
          options={{
            codec: props.codec,
            hq: props.hq,
            singlePeerConnection: props.singlePeerConnection,
          }}
        />
      )}
    </main>
  );
}

function VideoConferenceComponent(props: {
  onLeave: () => void;
  userChoices: LocalUserChoices;
  /** Cámara y micro de la vista previa, ya abiertos y con el fondo aplicado. */
  initialTracks: JoinTracks;
  connectionDetails: ConnectionDetails;
  options: {
    hq: boolean;
    codec: VideoCodec;
    singlePeerConnection: boolean;
  };
}) {
  const keyProvider = new ExternalE2EEKeyProvider();
  const { worker, e2eePassphrase } = useSetupE2EE();
  const e2eeEnabled = !!(e2eePassphrase && worker);

  const [e2eeSetupComplete, setE2eeSetupComplete] = React.useState(false);

  const roomOptions = React.useMemo((): RoomOptions => {
    let videoCodec: VideoCodec | undefined = props.options.codec ? props.options.codec : 'vp8';
    if (e2eeEnabled && (videoCodec === 'av1' || videoCodec === 'vp9')) {
      videoCodec = undefined;
    }
    const videoCaptureDefaults: VideoCaptureOptions = {
      deviceId: props.userChoices.videoDeviceId ?? undefined,
      resolution: props.options.hq ? VideoPresets.h2160 : VideoPresets.h720,
      // Fondo para cuando la sala tenga que abrir la cámara ella misma. Si llega la cámara de la
      // vista previa, ya trae su procesador y no hace falta crear otro.
      processor: props.initialTracks.video
        ? undefined
        : createBackgroundProcessor(loadBackground()),
    };
    const publishDefaults: TrackPublishDefaults = {
      dtx: false,
      videoSimulcastLayers: props.options.hq
        ? [VideoPresets.h1080, VideoPresets.h720]
        : [VideoPresets.h540, VideoPresets.h216],
      red: !e2eeEnabled,
      videoCodec,
    };
    return {
      videoCaptureDefaults: videoCaptureDefaults,
      publishDefaults: publishDefaults,
      audioCaptureDefaults: {
        deviceId: props.userChoices.audioDeviceId ?? undefined,
      },
      adaptiveStream: true,
      dynacast: true,
      e2ee: keyProvider && worker && e2eeEnabled ? { keyProvider, worker } : undefined,
      singlePeerConnection: props.options.singlePeerConnection,
    };
  }, [props.userChoices, props.options.hq, props.options.codec]);

  const room = React.useMemo(() => new Room(roomOptions), []);

  React.useEffect(() => {
    if (e2eeEnabled) {
      keyProvider
        .setKey(decodePassphrase(e2eePassphrase))
        .then(() => {
          room.setE2EEEnabled(true).catch((e) => {
            if (e instanceof DeviceUnsupportedError) {
              toast.error(
                'Este navegador no permite reuniones cifradas. Actualízalo y vuelve a entrar.',
              );
              console.error(e);
            } else {
              throw e;
            }
          });
        })
        .then(() => setE2eeSetupComplete(true));
    } else {
      setE2eeSetupComplete(true);
    }
  }, [e2eeEnabled, room, e2eePassphrase]);

  const connectOptions = React.useMemo((): RoomConnectOptions => {
    return {
      autoSubscribe: true,
    };
  }, []);

  React.useEffect(() => {
    room.on(RoomEvent.Disconnected, handleOnLeave);
    room.on(RoomEvent.EncryptionError, handleEncryptionError);
    room.on(RoomEvent.MediaDevicesError, handleError);

    if (e2eeSetupComplete) {
      room
        .connect(
          props.connectionDetails.serverUrl,
          props.connectionDetails.participantToken,
          connectOptions,
        )
        .catch((error) => {
          handleError(error);
        });
      // Se publican las pistas de la vista previa (LiveKit espera a la conexión): ni la cámara
      // se apaga y vuelve a abrir, ni el fondo se reinicia. Si no hay, se abren de nuevo.
      const { video, audio } = props.initialTracks;
      if (props.userChoices.videoEnabled) {
        const publish =
          video && !video.isStopped
            ? room.localParticipant.publishTrack(video, { source: Track.Source.Camera })
            : room.localParticipant.setCameraEnabled(true);
        publish.catch((error) => handleError(error));
      }
      if (props.userChoices.audioEnabled) {
        const publish =
          audio && !audio.isStopped
            ? room.localParticipant.publishTrack(audio, { source: Track.Source.Microphone })
            : room.localParticipant.setMicrophoneEnabled(true);
        publish.catch((error) => handleError(error));
      }
    }
    return () => {
      room.off(RoomEvent.Disconnected, handleOnLeave);
      room.off(RoomEvent.EncryptionError, handleEncryptionError);
      room.off(RoomEvent.MediaDevicesError, handleError);
    };
  }, [e2eeSetupComplete, room, props.connectionDetails, props.userChoices]);

  const lowPowerMode = useLowCPUOptimizer(room);
  useScreenShareQuality(room);

  const handleOnLeave = React.useCallback(() => props.onLeave(), [props.onLeave]);
  const handleError = React.useCallback((error: Error) => {
    console.error(error);
    const name = (error as { name?: string }).name;
    toast.error(
      name === 'NotAllowedError'
        ? 'El navegador no ha dado permiso para usar la cámara o el micrófono.'
        : 'Algo ha fallado con la conexión. Si no se arregla solo, vuelve a entrar.',
    );
  }, []);
  const handleEncryptionError = React.useCallback((error: Error) => {
    console.error(error);
    toast.error('Error de cifrado. Vuelve a entrar en la reunión.');
  }, []);

  React.useEffect(() => {
    if (lowPowerMode) {
      console.warn('Low power mode enabled');
    }
  }, [lowPowerMode]);

  return (
    <div style={{ height: '100%' }}>
      <RoomContext.Provider value={room}>
        <KeyboardShortcuts />
        <Conference />
        <DebugMode />
        <RecordingIndicator />
      </RoomContext.Provider>
    </div>
  );
}
