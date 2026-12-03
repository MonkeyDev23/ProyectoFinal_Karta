'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Button, Flex, Text } from '@radix-ui/themes';
import {
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Database,
  Heart,
  LogOut,
  ShieldCheck,
  Store,
} from 'lucide-react';
import {
  KartaBadge,
  KartaCard,
  KartaLogoHorizontal,
} from '@/components/ui';
import {
  useCurrentUserQuery,
  useLogoutMutation,
  useRecentAuditLogsQuery,
} from '@/hooks/use-karta-queries';
import {
  canManageRestaurants,
  getInitials,
  getRoleLabel,
} from '@/lib/ui-helpers';
import { AuthModal } from '@/features/account/AuthModal';

export function AccountView() {
  const { data: session, isLoading } = useCurrentUserQuery();
  const logoutMutation = useLogoutMutation();
  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register'>(
    'login',
  );
  const [auditExpanded, setAuditExpanded] = useState<boolean>(false);

  const { data: auditLogs, isLoading: auditLoading } = useRecentAuditLogsQuery(
    6,
    Boolean(session) && auditExpanded,
  );

  const openAuth = (mode: 'login' | 'register') => {
    setAuthModalMode(mode);
    setAuthModalOpen(true);
  };

  if (isLoading) {
    return (
      <div className="space-y-4 p-4">
        <div className="h-28 animate-pulse rounded-[18px] bg-[#1E2023]" />
        <div className="h-20 animate-pulse rounded-2xl bg-[#1E2023]" />
        <div className="h-20 animate-pulse rounded-2xl bg-[#1E2023]" />
      </div>
    );
  }

  if (!session) {
    return (
      <div className="flex flex-1 flex-col justify-center p-4">
        <KartaCard padding="lg" className="text-center">
          <div className="flex flex-col items-center">
            <KartaLogoHorizontal width={180} height={70} className="mb-4" />

            <Text
              as="p"
              size="1"
              weight="bold"
              className="tracking-[0.18em] text-[#F96F62]"
            >
              DESCUBRE KARTA
            </Text>

            <Text
              as="p"
              size="5"
              weight="bold"
              className="mt-2 leading-snug text-[#F1F2F4]"
            >
              Encuentra el mejor lugar para comer
            </Text>

            <Text
              as="p"
              size="2"
              className="mt-2 max-w-90 leading-relaxed text-[#9499A1]"
            >
              Guarda tus lugares y platillos favoritos.
            </Text>

            <div className="mt-6 flex w-full flex-col gap-2.5">
              <Button
                type="button"
                variant="solid"
                color="tomato"
                size="3"
                radius="large"
                onClick={() => openAuth('login')}
                style={{
                  width: '100%',
                  backgroundColor: '#F96F62',
                  color: '#FFFFFF',
                  cursor: 'pointer',
                }}
              >
                Iniciar sesión
              </Button>

              <Button
                type="button"
                variant="soft"
                color="gray"
                size="3"
                radius="large"
                onClick={() => openAuth('register')}
                style={{
                  width: '100%',
                  backgroundColor: '#2B2E33',
                  color: '#F1F2F4',
                  cursor: 'pointer',
                }}
              >
                Crear cuenta
              </Button>
            </div>
          </div>
        </KartaCard>

        <AuthModal
          open={authModalOpen}
          onOpenChange={setAuthModalOpen}
          initialMode={authModalMode}
        />
      </div>
    );
  }

  const { user } = session;
  const isOwnerCapable = canManageRestaurants(user.role);
  const isAdmin = user.role === 'admin';

  return (
    <div className="space-y-4 p-4 pb-6">
      <div>
        <Text as="p" size="5" weight="bold" className="text-[#F1F2F4]">
          Mi cuenta
        </Text>
        <Text as="p" size="2" className="text-[#9499A1]">
          Perfil y accesos rápidos de Karta
        </Text>
      </div>

      {/* Profile Card */}
      <KartaCard padding="md">
        <Flex align="center" gap="3">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-[#F96F62]/40 bg-[#F96F62]/15 text-[18px] font-bold text-[#F96F62]">
            {getInitials(user.fullName)}
          </div>

          <div className="min-w-0 flex-1">
            <Text
              as="p"
              size="4"
              weight="bold"
              className="truncate text-[#F1F2F4]"
            >
              {user.fullName}
            </Text>
            <Text as="p" size="2" className="truncate text-[#9499A1]">
              {user.email}
            </Text>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <KartaBadge tone="coral" size="sm">
                {getRoleLabel(user.role)}
              </KartaBadge>
              <KartaBadge
                tone={session.dataSource === 'mysql-spider' ? 'success' : 'neutral'}
                size="sm"
              >
                {session.dataSource === 'mysql-spider'
                  ? 'MySQL SPIDER'
                  : 'Demo BC'}
              </KartaBadge>
            </div>
          </div>
        </Flex>
      </KartaCard>

      {/* Quick Access */}
      <div className="space-y-2.5">
        <Text
          as="p"
          size="1"
          weight="bold"
          className="px-1 uppercase tracking-wider text-[#9499A1]"
        >
          Accesos rápidos
        </Text>

        <Link href="/favorites" className="block">
          <KartaCard interactive padding="md">
            <Flex align="center" justify="between" gap="3">
              <Flex align="center" gap="3" className="min-w-0">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F96F62]/15 text-[#F96F62]">
                  <Heart size={18} />
                </div>
                <div className="min-w-0">
                  <Text as="p" size="3" weight="bold" className="text-[#F1F2F4]">
                    Mis favoritos
                  </Text>
                  <Text as="p" size="1" className="text-[#9499A1]">
                    Lugares y platillos guardados
                  </Text>
                </div>
              </Flex>
              <ChevronRight size={18} className="shrink-0 text-[#9499A1]" />
            </Flex>
          </KartaCard>
        </Link>

        {isOwnerCapable ? (
          <Link href="/owner" className="block">
            <KartaCard interactive padding="md">
              <Flex align="center" justify="between" gap="3">
                <Flex align="center" gap="3" className="min-w-0">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#4DA3FF]/15 text-[#4DA3FF]">
                    <Store size={18} />
                  </div>
                  <div className="min-w-0">
                    <Text
                      as="p"
                      size="3"
                      weight="bold"
                      className="text-[#F1F2F4]"
                    >
                      Mis locales
                    </Text>
                    <Text as="p" size="1" className="text-[#9499A1]">
                      Gestiona restaurantes, menús y métricas
                    </Text>
                  </div>
                </Flex>
                <ChevronRight size={18} className="shrink-0 text-[#9499A1]" />
              </Flex>
            </KartaCard>
          </Link>
        ) : null}

        {isAdmin ? (
          <Link href="/admin/review" className="block">
            <KartaCard interactive padding="md">
              <Flex align="center" justify="between" gap="3">
                <Flex align="center" gap="3" className="min-w-0">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#2ECC71]/15 text-[#2ECC71]">
                    <ShieldCheck size={18} />
                  </div>
                  <div className="min-w-0">
                    <Text
                      as="p"
                      size="3"
                      weight="bold"
                      className="text-[#F1F2F4]"
                    >
                      Revisión de restaurantes
                    </Text>
                    <Text as="p" size="1" className="text-[#9499A1]">
                      Cola de aprobación y dictámenes de auditoría
                    </Text>
                  </div>
                </Flex>
                <ChevronRight size={18} className="shrink-0 text-[#9499A1]" />
              </Flex>
            </KartaCard>
          </Link>
        ) : null}
      </div>

      {/* Expandable Audit Logs Preview */}
      <KartaCard padding="none" className="overflow-hidden">
        <button
          type="button"
          onClick={() => setAuditExpanded((prev) => !prev)}
          className="flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-[#24262A]"
        >
          <Flex align="center" gap="3" className="min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[#2B2E33] text-[#F5A623]">
              <Database size={16} />
            </div>
            <div className="min-w-0">
              <Text as="p" size="2" weight="bold" className="text-[#F1F2F4]">
                Registro de Auditoría (audit_logs)
              </Text>
              <Text as="p" size="1" className="text-[#9499A1]">
                Últimos 6 eventos de bitácora distribuida
              </Text>
            </div>
          </Flex>
          {auditExpanded ? (
            <ChevronUp size={17} className="shrink-0 text-[#9499A1]" />
          ) : (
            <ChevronDown size={17} className="shrink-0 text-[#9499A1]" />
          )}
        </button>

        {auditExpanded ? (
          <div className="border-t border-white/8 bg-[#141517] px-4 py-3">
            {auditLoading ? (
              <div className="space-y-2">
                <div className="h-10 animate-pulse rounded-[10px] bg-[#1E2023]" />
                <div className="h-10 animate-pulse rounded-[10px] bg-[#1E2023]" />
              </div>
            ) : auditLogs && auditLogs.length > 0 ? (
              <div className="space-y-2">
                {auditLogs.map((entry) => (
                  <div
                    key={entry.id}
                    className="rounded-xl border border-white/8 bg-[#1E2023] px-3 py-2"
                  >
                    <Flex align="center" justify="between" gap="2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <KartaBadge tone="coral" size="sm">
                          {entry.actionType}
                        </KartaBadge>
                        <span className="font-mono text-[10px] text-[#75BCFF]">
                          {entry.tableName}
                        </span>
                      </div>
                      <span className="text-[10px] font-semibold uppercase text-[#9499A1]">
                        {entry.actorRole}
                      </span>
                    </Flex>
                    <Text
                      as="p"
                      size="1"
                      className="mt-1 leading-snug text-[#F1F2F4]"
                    >
                      {entry.summary}
                    </Text>
                  </div>
                ))}
              </div>
            ) : (
              <Text as="p" size="1" className="text-center text-[#9499A1]">
                No hay eventos registrados aún.
              </Text>
            )}
          </div>
        ) : null}
      </KartaCard>

      {/* Logout */}
      <Button
        type="button"
        variant="soft"
        color="gray"
        size="3"
        radius="large"
        disabled={logoutMutation.isPending}
        loading={logoutMutation.isPending}
        onClick={() => logoutMutation.mutate()}
        style={{
          width: '100%',
          backgroundColor: '#1E2023',
          color: '#F96F62',
          border: '1px solid rgba(255, 255, 255, 0.08)',
          cursor: logoutMutation.isPending ? 'wait' : 'pointer',
        }}
      >
        <LogOut size={16} />
        <span>Cerrar sesión</span>
      </Button>
    </div>
  );
}
