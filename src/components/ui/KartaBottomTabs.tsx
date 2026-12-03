'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Heart, Map, Store, User } from 'lucide-react';
import type { UserRole } from '@/types/karta';
import { canManageRestaurants } from '@/lib/ui-helpers';

export interface KartaBottomTabsProps {
  userRole?: UserRole | null;
}

interface TabItem {
  href: string;
  label: string;
  icon: ReactNode;
  isActive: (pathname: string) => boolean;
}

export function KartaBottomTabs({ userRole }: KartaBottomTabsProps) {
  const pathname = usePathname() ?? '/';

  const tabs: TabItem[] = [
    {
      href: '/',
      label: 'Explorar',
      icon: <Map size={20} strokeWidth={2} />,
      isActive: (current) => current === '/',
    },
    {
      href: '/favorites',
      label: 'Favoritos',
      icon: <Heart size={20} strokeWidth={2} />,
      isActive: (current) => current === '/favorites' || current.startsWith('/favorites/'),
    },
    {
      href: '/account',
      label: 'Cuenta',
      icon: <User size={20} strokeWidth={2} />,
      isActive: (current) => current === '/account' || current.startsWith('/account/'),
    },
  ];

  if (canManageRestaurants(userRole)) {
    tabs.push({
      href: '/owner',
      label: 'Mi Local',
      icon: <Store size={20} strokeWidth={2} />,
      isActive: (current) => current === '/owner' || current.startsWith('/owner/'),
    });
  }

  return (
    <nav
      aria-label="Navegación principal"
      className="flex h-16 shrink-0 items-center border-t border-white/[0.08] bg-[#1E2023]/95 px-3 backdrop-blur-xl"
    >
      <div className="flex w-full items-center justify-around gap-1">
        {tabs.map((tab) => {
          const active = tab.isActive(pathname);
          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={active ? 'page' : undefined}
              className={`group relative flex flex-1 flex-col items-center justify-center gap-1 rounded-[14px] py-1.5 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F96F62] ${
                active
                  ? 'text-[#F96F62]'
                  : 'text-[#9499A1] hover:text-[#F1F2F4]'
              }`}
            >
              <span
                className={`flex h-7 w-11 items-center justify-center rounded-full transition-colors duration-150 ${
                  active ? 'bg-[#F96F62]/14' : 'bg-transparent group-hover:bg-[#2B2E33]/75'
                }`}
              >
                {tab.icon}
              </span>
              <span className="text-[11px] font-semibold leading-none tracking-[0.01em]">
                {tab.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
