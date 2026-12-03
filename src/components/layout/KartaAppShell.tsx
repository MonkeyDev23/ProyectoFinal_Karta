'use client';

import type { ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import type { UserRole } from '@/types/karta';
import { KartaBootSplash } from '@/components/ui/KartaBootSplash';
import { KartaBottomTabs } from '@/components/ui/KartaBottomTabs';

const PRIMARY_TAB_ROUTES = new Set<string>(['/', '/favorites', '/account', '/owner']);

export interface KartaAppShellProps {
  topBar?: ReactNode;
  children: ReactNode;
  showBottomTabs?: boolean;
  userRole?: UserRole | null;
  disableBootSplash?: boolean;
}

export function KartaAppShell({
  topBar,
  children,
  showBottomTabs,
  userRole = null,
  disableBootSplash = false,
}: KartaAppShellProps) {
  const pathname = usePathname() ?? '/';

  const shouldRenderBottomTabs =
    showBottomTabs !== undefined ? showBottomTabs : PRIMARY_TAB_ROUTES.has(pathname);

  return (
    <div className="karta-viewport">
      <div className="karta-shell">
        {!disableBootSplash ? <KartaBootSplash /> : null}

        {topBar ? (
          <div className="shrink-0 border-b border-white/[0.08] bg-[#141517]">
            {topBar}
          </div>
        ) : null}

        <main className="karta-scroll-area flex min-h-0 flex-1 flex-col overflow-y-auto">
          {children}
        </main>

        {shouldRenderBottomTabs ? <KartaBottomTabs userRole={userRole} /> : null}
      </div>
    </div>
  );
}
