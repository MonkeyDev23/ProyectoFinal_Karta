'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Button, Flex, Text } from '@radix-ui/themes';
import {
  AlertTriangle,
  BarChart3,
  Clock,
  Edit3,
  Eye,
  Heart,
  MapPin,
  Navigation,
  Plus,
  Send,
  Server,
  Store,
  Trash2,
  UtensilsCrossed,
} from 'lucide-react';
import type { AnalyticsEventType, Restaurant } from '@/types/karta';
import {
  KartaBadge,
  KartaCard,
  KartaEmptyState,
  KartaModal,
  KartaStackHeader,
} from '@/components/ui';
import {
  useCurrentUserQuery,
  useDeleteRestaurantMutation,
  useMyAuditNoticesQuery,
  useMyRestaurantsQuery,
  useRestaurantAnalyticsQuery,
  useSubmitRestaurantMutation,
  useSwitchDemoRoleMutation,
} from '@/hooks/use-karta-queries';
import {
  AUDIT_MISSING_ITEM_LABELS,
  canManageRestaurants,
  getAuditDecisionLabel,
  getStatusLabel,
  getStatusTone,
} from '@/lib/ui-helpers';
import { OwnerRestaurantWizard } from '@/features/owner/OwnerRestaurantWizard';
import { OwnerHoursModal } from '@/features/owner/OwnerHoursModal';

interface AnalyticsMetricCardConfig {
  type: AnalyticsEventType;
  label: string;
  accentClass: string;
}

const METRIC_CARDS: readonly AnalyticsMetricCardConfig[] = [
  { type: 'view_menu', label: 'Menú', accentClass: 'text-[#F96F62]' },
  { type: 'view_pin', label: 'Pines', accentClass: 'text-[#4DA3FF]' },
  { type: 'click_navigation', label: 'Rutas', accentClass: 'text-[#2ECC71]' },
  { type: 'save', label: 'Guardados', accentClass: 'text-[#F5A623]' },
] as const;

function MetricIcon({ type }: { type: AnalyticsEventType }) {
  switch (type) {
    case 'view_menu':
      return <Eye size={13} />;
    case 'view_pin':
      return <MapPin size={13} />;
    case 'click_navigation':
      return <Navigation size={13} />;
    case 'save':
      return <Heart size={13} />;
  }
}

function RestaurantAnalyticsPanel({ restaurantId }: { restaurantId: string }) {
  const { data: analytics, isLoading } = useRestaurantAnalyticsQuery(
    restaurantId,
    true,
  );

  const countByType = (type: AnalyticsEventType): number => {
    const match = analytics?.byType.find((item) => item.eventType === type);
    return match?.count ?? 0;
  };

  if (isLoading) {
    return (
      <div className="karta-grid-2 pt-2">
        <div className="h-14 animate-pulse rounded-xl bg-[#141517]" />
        <div className="h-14 animate-pulse rounded-xl bg-[#141517]" />
        <div className="h-14 animate-pulse rounded-xl bg-[#141517]" />
        <div className="h-14 animate-pulse rounded-xl bg-[#141517]" />
      </div>
    );
  }

  return (
    <div className="karta-grid-2 pt-2">
      {METRIC_CARDS.map((card) => (
        <div
          key={card.type}
          className="rounded-xl border border-white/[0.08] bg-[#141517] px-3 py-2"
        >
          <Flex align="center" justify="between" gap="1">
            <span className="text-[11px] font-medium text-[#9499A1]">
              {card.label}
            </span>
            <span className={card.accentClass}>
              <MetricIcon type={card.type} />
            </span>
          </Flex>
          <Text
            as="p"
            size="4"
            weight="bold"
            className="mt-0.5 text-[#F1F2F4]"
          >
            {countByType(card.type)}
          </Text>
        </div>
      ))}
    </div>
  );
}

export function OwnerDashboardView() {
  const { data: session, isLoading: loadingUser } = useCurrentUserQuery();
  const isOwner = canManageRestaurants(session?.user.role);

  const { data: restaurants = [], isLoading: loadingRestaurants } =
    useMyRestaurantsQuery(isOwner);
  const { data: auditNotices = [] } = useMyAuditNoticesQuery(isOwner);

  const switchRoleMutation = useSwitchDemoRoleMutation();
  const submitRestaurantMutation = useSubmitRestaurantMutation();
  const deleteRestaurantMutation = useDeleteRestaurantMutation();

  const [wizardOpen, setWizardOpen] = useState<boolean>(false);
  const [editingRestaurant, setEditingRestaurant] =
    useState<Restaurant | null>(null);
  const [hoursRestaurant, setHoursRestaurant] = useState<Restaurant | null>(
    null,
  );
  const [deletingRestaurant, setDeletingRestaurant] =
    useState<Restaurant | null>(null);
  const [expandedAnalyticsIds, setExpandedAnalyticsIds] = useState<
    Record<string, boolean>
  >({});
  const [feedbackError, setFeedbackError] = useState<string | null>(null);

  const openCreateWizard = () => {
    setEditingRestaurant(null);
    setWizardOpen(true);
  };

  const openEditWizard = (restaurant: Restaurant) => {
    setEditingRestaurant(restaurant);
    setWizardOpen(true);
  };

  const toggleAnalytics = (restaurantId: string) => {
    setExpandedAnalyticsIds((prev) => ({
      ...prev,
      [restaurantId]: !(prev[restaurantId] ?? true),
    }));
  };

  const handleSubmitForReview = (restaurantId: string) => {
    setFeedbackError(null);
    submitRestaurantMutation.mutate(restaurantId, {
      onError: (err) => setFeedbackError(err.message),
    });
  };

  const handleConfirmDelete = () => {
    if (!deletingRestaurant) return;
    setFeedbackError(null);
    deleteRestaurantMutation.mutate(deletingRestaurant.id, {
      onSuccess: () => setDeletingRestaurant(null),
      onError: (err) => setFeedbackError(err.message),
    });
  };

  return (
    <div className="flex min-h-full flex-col">
      <KartaStackHeader
        title="Mis locales"
        subtitle="Panel de propietario y métricas"
        backHref="/account"
        right={
          isOwner ? (
            <Button
              type="button"
              variant="solid"
              color="tomato"
              size="1"
              radius="full"
              onClick={openCreateWizard}
              style={{
                backgroundColor: '#F96F62',
                color: '#FFFFFF',
                cursor: 'pointer',
              }}
            >
              <Plus size={13} />
              <span>Agregar</span>
            </Button>
          ) : undefined
        }
      />

      <div className="flex-1 space-y-4 p-4 pb-6">
        {loadingUser ? (
          <div className="space-y-3">
            <div className="h-32 animate-pulse rounded-2xl bg-[#1E2023]" />
            <div className="h-32 animate-pulse rounded-2xl bg-[#1E2023]" />
          </div>
        ) : !isOwner ? (
          <KartaEmptyState
            icon={<Store size={22} />}
            title="Acceso reservado para dueños"
            description="Cambia instantáneamente a la cuenta demo de Dueño para administrar locales, horarios, menús y analíticas."
            action={
              <Button
                type="button"
                variant="solid"
                color="tomato"
                size="2"
                radius="large"
                loading={switchRoleMutation.isPending}
                onClick={() => switchRoleMutation.mutate('owner')}
                style={{
                  backgroundColor: '#F96F62',
                  color: '#FFFFFF',
                  cursor: 'pointer',
                }}
              >
                Cambiar a modo Dueño
              </Button>
            }
          />
        ) : (
          <>
            {feedbackError ? (
              <div
                role="alert"
                className="rounded-xl border border-[#F96F62]/40 bg-[#F96F62]/12 px-3 py-2.5 text-[12px] text-[#FFA399]"
              >
                {feedbackError}
              </div>
            ) : null}

            {/* Audit Notices */}
            {auditNotices.length > 0 ? (
              <section className="space-y-2">
                <Text
                  as="p"
                  size="1"
                  weight="bold"
                  className="px-0.5 uppercase tracking-wider text-[#F5A623]"
                >
                  Avisos de auditoría
                </Text>
                {auditNotices.map((notice) => (
                  <KartaCard
                    key={notice.id}
                    padding="sm"
                    className="border-[#F5A623]/35 bg-[#F5A623]/8"
                  >
                    <Flex align="start" gap="2.5">
                      <AlertTriangle
                        size={16}
                        className="mt-0.5 shrink-0 text-[#F5A623]"
                      />
                      <div className="min-w-0 flex-1 space-y-1">
                        <Flex align="center" justify="between" gap="2">
                          <Text
                            size="2"
                            weight="bold"
                            className="truncate text-[#F1F2F4]"
                          >
                            {notice.restaurantName}
                          </Text>
                          <KartaBadge
                            tone={
                              notice.decision === 'approved'
                                ? 'success'
                                : notice.decision === 'changes_requested'
                                  ? 'warning'
                                  : 'coral'
                            }
                            size="sm"
                          >
                            {getAuditDecisionLabel(notice.decision)}
                          </KartaBadge>
                        </Flex>
                        <Text
                          as="p"
                          size="1"
                          className="leading-snug text-[#F1F2F4]/90"
                        >
                          {notice.reason}
                        </Text>
                        {notice.missingItems.length > 0 ? (
                          <div className="flex flex-wrap gap-1 pt-1">
                            {notice.missingItems.map((item) => (
                              <KartaBadge key={item} tone="neutral" size="sm">
                                {AUDIT_MISSING_ITEM_LABELS[item]}
                              </KartaBadge>
                            ))}
                          </div>
                        ) : null}
                      </div>
                    </Flex>
                  </KartaCard>
                ))}
              </section>
            ) : null}

            {/* Owned Restaurants */}
            {loadingRestaurants ? (
              <div className="space-y-3">
                <div className="h-44 animate-pulse rounded-2xl bg-[#1E2023]" />
                <div className="h-44 animate-pulse rounded-2xl bg-[#1E2023]" />
              </div>
            ) : restaurants.length === 0 ? (
              <KartaEmptyState
                icon={<Store size={22} />}
                title="Aún no tienes locales registrados"
                description="Crea tu primer restaurante en el asistente y asigna su nodo en Tijuana o Rosarito."
                action={
                  <Button
                    type="button"
                    variant="solid"
                    color="tomato"
                    size="2"
                    radius="large"
                    onClick={openCreateWizard}
                    style={{
                      backgroundColor: '#F96F62',
                      color: '#FFFFFF',
                      cursor: 'pointer',
                    }}
                  >
                    <Plus size={14} />
                    <span>Agregar mi primer local</span>
                  </Button>
                }
              />
            ) : (
              <div className="space-y-3.5">
                {restaurants.map((restaurant) => {
                  const openDaysCount = restaurant.businessHours.filter(
                    (item) => !item.isClosed,
                  ).length;
                  const showAnalytics =
                    expandedAnalyticsIds[restaurant.id] ?? true;

                  return (
                    <KartaCard
                      key={restaurant.id}
                      padding="md"
                      className="space-y-3"
                    >
                      {/* Top Header */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <Text
                            as="p"
                            size="4"
                            weight="bold"
                            className="truncate text-[#F1F2F4]"
                          >
                            {restaurant.name}
                          </Text>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-[#9499A1]">
                            <span className="inline-flex items-center gap-1 truncate">
                              <MapPin size={11} className="text-[#F96F62]" />
                              {restaurant.location
                                ? `${restaurant.location.addressLine}${restaurant.location.city ? `, ${restaurant.location.city}` : ''}`
                                : 'Sin ubicación'}
                            </span>
                          </div>
                        </div>

                        <KartaBadge
                          tone={getStatusTone(restaurant.status)}
                          size="sm"
                        >
                          {getStatusLabel(restaurant.status)}
                        </KartaBadge>
                      </div>

                      {/* Meta Badges */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        {restaurant.location ? (
                          <KartaBadge
                            tone="blue"
                            size="sm"
                            icon={<Server size={10} />}
                          >
                            {restaurant.location.regionKey}
                          </KartaBadge>
                        ) : null}
                        <KartaBadge
                          tone="neutral"
                          size="sm"
                          icon={<Clock size={10} />}
                        >
                          {openDaysCount} días abiertos
                        </KartaBadge>
                        <button
                          type="button"
                          onClick={() => toggleAnalytics(restaurant.id)}
                          className="ml-auto inline-flex items-center gap-1 rounded-full bg-[#2B2E33] px-2.5 py-1 text-[11px] font-semibold text-[#F1F2F4] hover:bg-[#353940] cursor-pointer"
                        >
                          <BarChart3 size={11} className="text-[#F96F62]" />
                          <span>
                            {showAnalytics ? 'Ocultar métricas' : 'Ver métricas'}
                          </span>
                        </button>
                      </div>

                      {/* Live Analytics */}
                      {showAnalytics ? (
                        <RestaurantAnalyticsPanel restaurantId={restaurant.id} />
                      ) : null}

                      {/* Actions */}
                      <div className="flex flex-wrap items-center gap-2 border-t border-white/[0.08] pt-3">
                        <button
                          type="button"
                          onClick={() => openEditWizard(restaurant)}
                          className="inline-flex items-center gap-1.5 rounded-[10px] border border-white/[0.08] bg-[#141517] px-2.5 py-1.5 text-[12px] font-semibold text-[#F1F2F4] transition-colors hover:border-white/[0.16] cursor-pointer"
                        >
                          <Edit3 size={13} />
                          <span>Editar</span>
                        </button>

                        <Link
                          href={`/owner/${restaurant.id}/menu`}
                          className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#F96F62]/40 bg-[#F96F62]/15 px-2.5 py-1.5 text-[12px] font-semibold text-[#F96F62] transition-colors hover:bg-[#F96F62]/25"
                        >
                          <UtensilsCrossed size={13} />
                          <span>Menú</span>
                        </Link>

                        <button
                          type="button"
                          onClick={() => setHoursRestaurant(restaurant)}
                          className="inline-flex items-center gap-1.5 rounded-[10px] border border-white/[0.08] bg-[#141517] px-2.5 py-1.5 text-[12px] font-semibold text-[#F1F2F4] transition-colors hover:border-white/[0.16] cursor-pointer"
                        >
                          <Clock size={13} />
                          <span>Horarios</span>
                        </button>

                        {restaurant.status === 'draft' ? (
                          <button
                            type="button"
                            disabled={submitRestaurantMutation.isPending}
                            onClick={() =>
                              handleSubmitForReview(restaurant.id)
                            }
                            className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#2ECC71]/18 px-2.5 py-1.5 text-[12px] font-semibold text-[#2ECC71] transition-colors hover:bg-[#2ECC71]/28 disabled:opacity-50 cursor-pointer"
                          >
                            <Send size={13} />
                            <span>Enviar a revisión</span>
                          </button>
                        ) : null}

                        <button
                          type="button"
                          onClick={() => setDeletingRestaurant(restaurant)}
                          className="ml-auto inline-flex items-center gap-1 rounded-[10px] border border-white/[0.08] bg-[#141517] px-2.5 py-1.5 text-[12px] font-semibold text-[#9499A1] transition-colors hover:border-[#F96F62]/50 hover:text-[#F96F62] cursor-pointer"
                        >
                          <Trash2 size={13} />
                          <span>Eliminar</span>
                        </button>
                      </div>
                    </KartaCard>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>

      <OwnerRestaurantWizard
        open={wizardOpen}
        onOpenChange={setWizardOpen}
        restaurant={editingRestaurant}
      />

      <OwnerHoursModal
        open={hoursRestaurant !== null}
        onOpenChange={(open) => {
          if (!open) setHoursRestaurant(null);
        }}
        restaurant={hoursRestaurant}
      />

      <KartaModal
        open={deletingRestaurant !== null}
        onOpenChange={(open) => {
          if (!open) setDeletingRestaurant(null);
        }}
        title="Eliminar restaurante"
        description="Esta acción eliminará el restaurante, su ubicación, horarios y menú de forma permanente."
        maxWidth="sm"
        footer={
          <>
            <Button
              type="button"
              variant="soft"
              color="gray"
              size="2"
              radius="large"
              onClick={() => setDeletingRestaurant(null)}
              disabled={deleteRestaurantMutation.isPending}
              style={{
                backgroundColor: '#1E2023',
                color: '#F1F2F4',
                cursor: 'pointer',
              }}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant="solid"
              color="tomato"
              size="2"
              radius="large"
              loading={deleteRestaurantMutation.isPending}
              onClick={handleConfirmDelete}
              style={{
                backgroundColor: '#F96F62',
                color: '#FFFFFF',
                cursor: 'pointer',
              }}
            >
              Sí, eliminar
            </Button>
          </>
        }
      >
        <Text as="p" size="2" className="text-[#F1F2F4]">
          ¿Seguro que deseas eliminar{' '}
          <strong className="text-[#F96F62]">
            {deletingRestaurant?.name}
          </strong>
          ?
        </Text>
      </KartaModal>
    </div>
  );
}
