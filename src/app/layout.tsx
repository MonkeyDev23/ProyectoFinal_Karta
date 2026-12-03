import '@radix-ui/themes/styles.css';
import './globals.css';

import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Plus_Jakarta_Sans } from 'next/font/google';
import { Theme } from '@radix-ui/themes';
import { QueryProvider } from '@/providers/QueryProvider';
import { KartaClientFrame } from '@/components/layout/KartaClientFrame';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-plus-jakarta',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Karta — Menús reales en Baja California',
  description:
    'Explora restaurantes, platillos y menús actualizados en Tijuana y Rosarito sobre arquitectura distribuida MySQL SPIDER.',
};

export interface RootLayoutProps {
  children: ReactNode;
}

export default function RootLayout({ children }: RootLayoutProps) {
  return (
    <html lang="es" className={plusJakarta.variable}>
      <body>
        <Theme
          accentColor="tomato"
          grayColor="slate"
          appearance="dark"
          radius="large"
          scaling="100%"
        >
          <QueryProvider>
            <KartaClientFrame>{children}</KartaClientFrame>
          </QueryProvider>
        </Theme>
      </body>
    </html>
  );
}
