import Link from 'next/link';
import React from 'react';

/** Marca de Meet: un cuadrado claro con el objetivo de una cámara recortado. */
export function BrandMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden="true">
      <rect width="28" height="28" rx="8" fill="var(--ink)" />
      <rect x="6" y="9" width="11" height="10" rx="3" fill="var(--bg)" />
      <path d="M18.5 12.2 22 10v8l-3.5-2.2z" fill="var(--bg)" />
    </svg>
  );
}

export function Brand({ href = '/' }: { href?: string }) {
  return (
    <Link
      href={href}
      aria-label="Meet, inicio"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 10,
        color: 'var(--ink)',
        textDecoration: 'none',
        fontWeight: 600,
        fontSize: 17,
        letterSpacing: '-0.01em',
        minHeight: 44,
      }}
    >
      <BrandMark />
      Meet
    </Link>
  );
}
