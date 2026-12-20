import type { Metadata } from 'next';
import localFont from 'next/font/local';
import './globals.css';

// adjustFontFallback is off so glyphs outside the Latin subset keep the plain system fallback.
const inter = localFont({
  src: '../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2',
  weight: '100 900',
  variable: '--font-inter',
  adjustFontFallback: false,
});

const jetbrainsMono = localFont({
  src: '../node_modules/@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2',
  weight: '100 800',
  variable: '--font-jetbrains-mono',
  adjustFontFallback: false,
});

export const metadata: Metadata = {
  title: 'OpenNames — Domain intelligence for every agent.',
  applicationName: 'OpenNames',
  description: 'Give your AI agents access to real domain, npm and PyPI data with a single open-source toolkit.',
  icons: { icon: '/mark.svg' },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrainsMono.variable}`}>
      <body id="top" className="mx-auto max-w-300.5 border-x border-line">{children}</body>
    </html>
  );
}
