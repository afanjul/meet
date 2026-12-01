// Las hojas de LiveKit van primero: globals.css las ajusta y tiene que cargar después.
import '@livekit/components-styles';
import '@livekit/components-styles/prefabs';
import '../styles/globals.css';
import type { Metadata, Viewport } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import { Toaster } from 'react-hot-toast';

const sans = Geist({ subsets: ['latin'], variable: '--font-sans', display: 'swap' });
const mono = Geist_Mono({ subsets: ['latin'], variable: '--font-mono', display: 'swap' });

export const metadata: Metadata = {
  title: {
    default: 'Meet',
    template: '%s · Meet',
  },
  description: 'Videollamadas del equipo en el navegador, con pantalla compartida en alta resolución.',
  icons: {
    icon: { rel: 'icon', url: '/favicon.ico' },
    apple: [{ rel: 'apple-touch-icon', url: '/images/livekit-apple-touch.png', sizes: '180x180' }],
  },
};

export const viewport: Viewport = {
  themeColor: '#0d0e10',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={`${sans.variable} ${mono.variable}`}>
      <body data-lk-theme="default">
        <Toaster
          position="top-center"
          toastOptions={{
            style: {
              background: 'var(--surface-2)',
              color: 'var(--ink)',
              border: '1px solid var(--line-strong)',
              borderRadius: '12px',
              fontSize: '15px',
            },
          }}
        />
        {children}
      </body>
    </html>
  );
}
