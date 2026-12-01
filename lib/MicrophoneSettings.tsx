import React from 'react';
import { TrackToggle } from '@livekit/components-react';
import { MediaDeviceMenu } from '@livekit/components-react';
import { Track } from 'livekit-client';

// Krisp (cancelación de ruido mejorada) solo funciona con LiveKit Cloud; en este servidor propio
// devuelve 404 al autenticar. Se queda la supresión de ruido del navegador, que va activada por defecto.
export function MicrophoneSettings() {
  return (
    <section className="lk-button-group">
      <TrackToggle source={Track.Source.Microphone}>Micrófono</TrackToggle>
      <div className="lk-button-group-menu">
        <MediaDeviceMenu kind="audioinput" />
      </div>
    </section>
  );
}
