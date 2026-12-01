'use client';
import * as React from 'react';
import type { LocalAudioTrack, RemoteAudioTrack } from 'livekit-client';
import { useTrackVolume } from '@livekit/components-react';

/** Tres barras que siguen el volumen del micrófono. */
export function MicLevel({
  track,
  className,
}: {
  track?: LocalAudioTrack | RemoteAudioTrack;
  className?: string;
}) {
  const volume = useTrackVolume(track);
  const v = Math.min(1, volume * 4);
  const bars = [0.55, 1, 0.75];
  return (
    <span
      className={className}
      aria-hidden="true"
      style={{ display: 'inline-flex', alignItems: 'center', gap: 3, height: 16 }}
    >
      {bars.map((w, i) => (
        <span
          key={i}
          style={{
            width: 3,
            height: 16,
            borderRadius: 2,
            background: v > 0.08 ? 'var(--ok)' : 'var(--ink-2)',
            transform: `scaleY(${Math.max(0.4, Math.min(1, 0.4 + v * w * 1.2))})`,
            transition: 'transform 90ms linear, background-color 150ms',
          }}
        />
      ))}
    </span>
  );
}
