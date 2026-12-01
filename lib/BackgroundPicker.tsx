'use client';
import React from 'react';
import { Ban, ImagePlus, Sparkles } from 'lucide-react';
import styles from '../styles/BackgroundPicker.module.css';
import {
  BACKGROUND_IMAGES,
  BackgroundChoice,
  BLUR_MAX,
  BLUR_MIN,
  blurRadius,
  loadBlurRadius,
  backgroundEffectsSupported,
  loadCustomImage,
  prepareCustomImage,
  sameBackground,
} from './background';

export function BackgroundPicker(props: {
  value: BackgroundChoice;
  onChange: (choice: BackgroundChoice) => void;
}) {
  const [supported, setSupported] = React.useState(true);
  const [custom, setCustom] = React.useState<string | null>(null);
  const [radius, setRadius] = React.useState<number>(() =>
    props.value.type === 'blur' ? blurRadius(props.value) : loadBlurRadius(),
  );
  React.useEffect(() => {
    if (props.value.type === 'blur') setRadius(blurRadius(props.value));
  }, [props.value]);
  const fileRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    setSupported(backgroundEffectsSupported());
    setCustom(loadCustomImage());
  }, []);

  if (!supported) {
    return <p className={styles.note}>Este navegador no permite efectos de fondo.</p>;
  }

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await prepareCustomImage(file);
      setCustom(dataUrl);
      props.onChange({ type: 'image', src: dataUrl, custom: true });
    } catch (err) {
      console.warn(err);
    }
  };

  const options: Array<{ key: string; label: string; choice: BackgroundChoice; thumb?: string }> = [
    { key: 'none', label: 'Sin efecto', choice: { type: 'none' } },
    { key: 'blur', label: 'Desenfocar fondo', choice: { type: 'blur', radius } },
    ...BACKGROUND_IMAGES.map((img) => ({
      key: img.src,
      label: img.name,
      choice: { type: 'image', src: img.src } as BackgroundChoice,
      thumb: img.src,
    })),
  ];
  if (custom) {
    options.push({
      key: 'custom',
      label: 'Mi imagen',
      choice: { type: 'image', src: custom, custom: true },
      thumb: custom,
    });
  }

  return (
    <div className={styles.wrap}>
      <div className={styles.picker} role="radiogroup" aria-label="Fondo de la cámara">
        {options.map((o) => (
          <button
            key={o.key}
            type="button"
            role="radio"
            aria-checked={sameBackground(props.value, o.choice)}
            aria-label={o.label}
            title={o.label}
            className={`${styles.option} ${o.key === 'blur' ? styles.blur : ''}`}
            style={o.thumb ? { backgroundImage: `url(${o.thumb})` } : undefined}
            onClick={() => props.onChange(o.choice)}
          >
            {o.key === 'none' && <Ban aria-hidden="true" />}
            {o.key === 'blur' && <Sparkles aria-hidden="true" />}
          </button>
        ))}
        <button
          type="button"
          className={`${styles.option} ${styles.upload}`}
          aria-label={custom ? 'Cambiar mi imagen de fondo' : 'Subir una imagen de fondo'}
          title={custom ? 'Cambiar mi imagen' : 'Subir imagen'}
          onClick={() => fileRef.current?.click()}
        >
          <ImagePlus aria-hidden="true" />
        </button>
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={onFile} />
      </div>
      {props.value.type === 'blur' && (
        <div className={styles.slider}>
          <label htmlFor="blur-radius" className="label">
            Intensidad del desenfoque
          </label>
          <input
            id="blur-radius"
            type="range"
            min={BLUR_MIN}
            max={BLUR_MAX}
            step={2}
            value={radius}
            aria-valuetext={`${Math.round(((radius - BLUR_MIN) / (BLUR_MAX - BLUR_MIN)) * 100)} %`}
            style={
              {
                '--fill': `${((radius - BLUR_MIN) / (BLUR_MAX - BLUR_MIN)) * 100}%`,
              } as React.CSSProperties
            }
            onChange={(e) => {
              const r = Number(e.target.value);
              setRadius(r);
              props.onChange({ type: 'blur', radius: r });
            }}
          />
        </div>
      )}
    </div>
  );
}
