import React from 'react';
import {
  MediaDeviceMenu,
  TrackReference,
  TrackToggle,
  useLocalParticipant,
  VideoTrack,
} from '@livekit/components-react';
import { isLocalTrack, LocalVideoTrack, Track } from 'livekit-client';
import { BackgroundPicker } from './BackgroundPicker';
import { applyBackground, BackgroundChoice, loadBackground, saveBackground } from './background';

export function CameraSettings() {
  const { cameraTrack, localParticipant } = useLocalParticipant();
  const [background, setBackground] = React.useState<BackgroundChoice>(() => loadBackground());

  const camTrackRef: TrackReference | undefined = React.useMemo(() => {
    return cameraTrack
      ? { participant: localParticipant, publication: cameraTrack, source: Track.Source.Camera }
      : undefined;
  }, [localParticipant, cameraTrack]);

  const selectBackground = (choice: BackgroundChoice) => {
    setBackground(choice);
    saveBackground(choice);
    const track = cameraTrack?.track;
    if (track && isLocalTrack(track)) {
      applyBackground(track as LocalVideoTrack, choice);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
      {camTrackRef && (
        <VideoTrack
          style={{
            maxHeight: '280px',
            objectFit: 'contain',
            objectPosition: 'center',
            transform: 'scaleX(-1)',
          }}
          trackRef={camTrackRef}
        />
      )}

      <section className="lk-button-group">
        <TrackToggle source={Track.Source.Camera}>Cámara</TrackToggle>
        <div className="lk-button-group-menu">
          <MediaDeviceMenu kind="videoinput" />
        </div>
      </section>

      <div style={{ marginTop: '10px' }}>
        <div style={{ marginBottom: '8px' }}>Fondo</div>
        <BackgroundPicker value={background} onChange={selectBackground} />
      </div>
    </div>
  );
}
