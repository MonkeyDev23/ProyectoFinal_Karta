'use client';

import { useEffect, useState } from 'react';
import { Flex, Text } from '@radix-ui/themes';
import { KartaLogoHorizontal } from './KartaLogoHorizontal';

const SPLASH_SESSION_KEY = 'karta_boot_splash_shown';

export interface KartaBootSplashProps {
  durationMs?: number;
  subtitle?: string;
  onComplete?: () => void;
  forceVisible?: boolean;
}

export function KartaBootSplash({
  durationMs = 950,
  subtitle = 'Explora los sabores de Baja California',
  onComplete,
  forceVisible = false,
}: KartaBootSplashProps) {
  const [phase, setPhase] = useState<'visible' | 'fading' | 'hidden'>('visible');

  useEffect(() => {
    if (!forceVisible) {
      try {
        if (window.sessionStorage.getItem(SPLASH_SESSION_KEY) === '1') {
          setPhase('hidden');
          return;
        }
      } catch {
        // Ignore sessionStorage restrictions in private contexts
      }
    }

    const fadeTimer = window.setTimeout(() => {
      setPhase('fading');
    }, durationMs);

    const hideTimer = window.setTimeout(() => {
      setPhase('hidden');
      if (!forceVisible) {
        try {
          window.sessionStorage.setItem(SPLASH_SESSION_KEY, '1');
        } catch {
          // Ignore sessionStorage restrictions
        }
      }
      onComplete?.();
    }, durationMs + 260);

    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(hideTimer);
    };
  }, [durationMs, forceVisible, onComplete]);

  if (phase === 'hidden') {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Iniciando Karta"
      className={`absolute inset-0 z-50 flex flex-col items-center justify-center bg-[#141517] px-8 transition-opacity duration-300 ${phase === 'fading' ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}
    >
      <Flex direction="column" align="center" gap="4" className="w-full max-w-60">
        <div className="karta-boot-logo-pulse">
          <KartaLogoHorizontal width={186} />
        </div>

        <div className="h-0.75 w-full overflow-hidden rounded-full bg-[#1E2023]">
          <div className="karta-boot-bar-indicator h-full w-1/2 rounded-full bg-[#F96F62]" />
        </div>

        <Text size="1" className="text-center tracking-wide text-[#9499A1]">
          {subtitle}
        </Text>
      </Flex>
    </div>
  );
}
