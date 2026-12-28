import { Analytics } from '@vercel/analytics/next';
import type { Metadata } from 'next';
import localFont from 'next/font/local';
import { websiteUrl } from '@/lib/site';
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

const title = 'OpenNames — Domain intelligence for every agent.';
const description = 'Give your AI agents access to real domain, npm and PyPI data with a single open-source toolkit.';

export const metadata: Metadata = {
  metadataBase: new URL(websiteUrl),
  title,
  applicationName: 'OpenNames',
  description,
  icons: { icon: '/mark.svg' },
  // The share preview is public/og.png (1200 x 630).
  openGraph: {
    type: 'website',
    siteName: 'OpenNames',
    title,
    description,
    url: '/',
    images: [{
      url: '/og.png',
      width: 1200,
      height: 630,
      alt: 'OpenNames: domain intelligence for every agent. A Claude chat shows that npm has no prunely package and prunely.dev is not registered.',
    }],
  },
  twitter: { card: 'summary_large_image', title, description, images: ['/og.png'] },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrainsMono.variable}`}>
      <body id="top" className="mx-auto max-w-300.5 border-x border-line">
        {children}
        {/* Vercel Web Analytics (anonymous page views). Turn it on for the project in the Vercel dashboard. */}
        <Analytics />
      </body>
    </html>
  );
}
