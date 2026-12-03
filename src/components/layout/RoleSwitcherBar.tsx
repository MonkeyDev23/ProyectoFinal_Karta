'use client';

import Link from 'next/link';
import { AlertTriangle, Database } from 'lucide-react';
import { KartaLogoHorizontal } from '@/components/ui';
import { useDbStatusQuery } from '@/hooks/use-karta-queries';

export function RoleSwitcherBar() {
  const { data: dbStatus, isLoading, isError } = useDbStatusQuery();

  const isSpiderConnected = !isError && dbStatus?.connected === true;
  const hasConnectionIssue = !isLoading && (isError || dbStatus?.connected === false);

  return (
    <header className="flex h-16 items-center justify-between gap-3 border-b border-white/[0.08] bg-[#1E2023] px-4">
      <Link
        href="/"
        aria-label="Ir al inicio de Karta"
        className="inline-flex shrink-0 items-center transition-opacity hover:opacity-90"
      >
        <KartaLogoHorizontal width={90} height={35} />
      </Link>

      <span
        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold tracking-wide ${isLoading
            ? 'border-white/[0.08] bg-[#24262A] text-[#9499A1]'
            : isSpiderConnected
              ? 'border-[#2ECC71]/35 bg-[#2ECC71]/12 text-[#2ECC71]'
              : 'border-[#F96F62]/45 bg-[#F96F62]/15 text-[#F96F62]'
          }`}
        title={
          isLoading
            ? 'Verificando conexión con MariaDB SPIDER...'
            : isSpiderConnected
              ? 'Conectado a MariaDB 11 SPIDER (karta_coord)'
              : 'Problema al conectar con MariaDB SPIDER — usando respaldo local'
        }
      >
        {hasConnectionIssue ? (
          <AlertTriangle size={13} />
        ) : (
          <Database size={13} />
        )}
        <span>
          {isLoading
            ? 'SPIDER...'
            : isSpiderConnected
              ? 'SPIDER conectado'
              : 'Error DB SPIDER'}
        </span>
      </span>
    </header>
  );
}
