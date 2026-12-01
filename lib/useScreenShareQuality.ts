import * as React from 'react';
import type { Room, ScreenShareCaptureOptions, TrackPublishOptions } from 'livekit-client';

// Calidad de la pantalla compartida.
//
// Por defecto la sala publica en VP9 y, con VP9, livekit-client fuerza contentHint 'motion' en la
// pantalla compartida (lo hace para esquivar un fallo de Chrome con L1T3). Con 'motion' el
// codificador sacrifica resolución cuando le falta ancho de banda o CPU, y el texto se emborrona.
// Aquí la pantalla se publica en VP8 con contentHint 'detail', más bitrate y
// 'maintain-resolution': si falta ancho de banda baja los fps, no la nitidez.
// Las cámaras siguen en VP9.
//
// El botón de compartir del ControlBar llama a localParticipant.setScreenShareEnabled, así que
// basta con envolver ese método.

const CAPTURE: ScreenShareCaptureOptions = {
  contentHint: 'detail',
  resolution: { width: 2560, height: 1440, frameRate: 15 },
};

const PUBLISH: TrackPublishOptions = {
  videoCodec: 'vp8',
  backupCodec: false,
  screenShareEncoding: { maxBitrate: 5_000_000, maxFramerate: 15, priority: 'high' },
  degradationPreference: 'maintain-resolution',
};

function isSafari(): boolean {
  return /^((?!chrome|android|crios|fxios|edg).)*safari/i.test(navigator.userAgent);
}

export function useScreenShareQuality(room: Room) {
  React.useEffect(() => {
    const participant = room.localParticipant;
    const original = participant.setScreenShareEnabled.bind(participant);
    participant.setScreenShareEnabled = (
      enabled: boolean,
      captureOptions?: ScreenShareCaptureOptions,
      publishOptions?: TrackPublishOptions,
    ) => {
      const capture: ScreenShareCaptureOptions = { ...CAPTURE, ...captureOptions };
      // Safari no admite restricciones de tamaño en getDisplayMedia; livekit-client tampoco las pone.
      if (isSafari()) delete capture.resolution;
      return original(enabled, capture, { ...PUBLISH, ...publishOptions });
    };
    return () => {
      participant.setScreenShareEnabled = original;
    };
  }, [room]);
}
