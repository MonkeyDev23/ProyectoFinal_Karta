'use client';

import type { ReactNode } from 'react';
import { KartaAppShell } from '@/components/layout/KartaAppShell';
import { RoleSwitcherBar } from '@/components/layout/RoleSwitcherBar';
import { useCurrentUserQuery } from '@/hooks/use-karta-queries';

export interface KartaClientFrameProps {
  children: ReactNode;
}

export function KartaClientFrame({ children }: KartaClientFrameProps) {
  const { data: session } = useCurrentUserQuery();

  return (
    <KartaAppShell
      topBar={<RoleSwitcherBar />}
      userRole={session?.user.role ?? null}
    >
      {children}
    </KartaAppShell>
  );
}
