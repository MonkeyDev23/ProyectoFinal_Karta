'use client';

import { useState } from 'react';
import { Button, Flex, Text } from '@radix-ui/themes';
import {
  AlertCircle,
  CheckCircle2,
  MapPin,
  Server,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import {
  RESTAURANT_AUDIT_MISSING_ITEMS,
  type RestaurantAuditDecision,
  type RestaurantAuditMissingItem,
  type ReviewRestaurant,
} from '@/types/karta';
import {
  KartaBadge,
  KartaCard,
  KartaEmptyState,
  KartaModal,
  KartaStackHeader,
} from '@/components/ui';
import {
  useAdminPendingReviewQuery,
  useCurrentUserQuery,
  useSubmitAuditDecisionMutation,
  useSwitchDemoRoleMutation,
} from '@/hooks/use-karta-queries';
import {
  AUDIT_MISSING_ITEM_LABELS,
  getAuditDecisionLabel,
} from '@/lib/ui-helpers';

interface DecisionDraft {
  restaurant: ReviewRestaurant;
  decision: RestaurantAuditDecision;
}

interface CompletenessItem {
  label: string;
  complete: boolean;
}

function getCompletenessChecklist(
  restaurant: ReviewRestaurant,
): CompletenessItem[] {
  return [
    {
      label: 'Descripción',
      complete: Boolean(
        restaurant.description && restaurant.description.trim().length >= 10,
      ),
    },
    {
      label: 'Contacto',
      complete: Boolean(restaurant.phone || restaurant.email),
    },
    {
      label: 'Ubicación',
      complete: Boolean(restaurant.location),
    },
    {
      label: 'Horarios',
      complete: restaurant.businessHours.length > 0,
    },
    {
      label: 'Cocinas',
      complete: restaurant.cuisines.length > 0,
    },
  ];
}

function getDefaultReason(decision: RestaurantAuditDecision): string {
  switch (decision) {
    case 'approved':
      return 'Perfil completo y verificado para publicación en el mapa de Karta.';
    case 'changes_requested':
      return 'Falta completar algunos datos antes de publicar tu local en Karta.';
    case 'rejected':
      return 'El registro no cumple con los requisitos mínimos de verificación.';
  }
}

export function AdminReviewView() {
  const { data: session, isLoading: loadingUser } = useCurrentUserQuery();
  const isAdmin = session?.user.role === 'admin';

  const { data: pendingRestaurants = [], isLoading: loadingQueue } =
    useAdminPendingReviewQuery(isAdmin);

  const switchRoleMutation = useSwitchDemoRoleMutation();
  const auditDecisionMutation = useSubmitAuditDecisionMutation();

  const [draft, setDraft] = useState<DecisionDraft | null>(null);
  const [reason, setReason] = useState<string>('');
  const [missingItems, setMissingItems] = useState<
    RestaurantAuditMissingItem[]
  >([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const openDecisionModal = (
    restaurant: ReviewRestaurant,
    decision: RestaurantAuditDecision,
  ) => {
    setDraft({ restaurant, decision });
    setReason(getDefaultReason(decision));
    setMissingItems([]);
    setErrorMessage(null);
  };

  const toggleMissingItem = (item: RestaurantAuditMissingItem) => {
    setMissingItems((prev) =>
      prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item],
    );
  };

  const handleConfirmDecision = () => {
    if (!draft) return;
    if (reason.trim().length < 3) {
      setErrorMessage('Escribe un motivo de al menos 3 caracteres.');
      return;
    }
    setErrorMessage(null);
    auditDecisionMutation.mutate(
      {
        restaurantId: draft.restaurant.id,
        decision: draft.decision,
        reason: reason.trim(),
        missingItems:
          draft.decision === 'approved' ? [] : missingItems,
      },
      {
        onSuccess: () => setDraft(null),
        onError: (err) => setErrorMessage(err.message),
      },
    );
  };

  return (
    <div className="flex min-h-full flex-col">
      <KartaStackHeader
        title="Revisión de restaurantes"
        subtitle="Auditoría y aprobación de locales"
        backHref="/account"
      />

      <div className="flex-1 space-y-4 p-4 pb-6">
        {loadingUser ? (
          <div className="space-y-3">
            <div className="h-36 animate-pulse rounded-2xl bg-[#1E2023]" />
            <div className="h-36 animate-pulse rounded-2xl bg-[#1E2023]" />
          </div>
        ) : !isAdmin ? (
          <KartaEmptyState
            icon={<ShieldCheck size={22} />}
            title="Panel exclusivo de Administrador"
            description="Cambia a la cuenta demo de Admin para revisar la cola de locales pendientes y emitir dictámenes."
            action={
              <Button
                type="button"
                variant="solid"
                color="tomato"
                size="2"
                radius="large"
                loading={switchRoleMutation.isPending}
                onClick={() => switchRoleMutation.mutate('admin')}
                style={{
                  backgroundColor: '#F96F62',
                  color: '#FFFFFF',
                  cursor: 'pointer',
                }}
              >
                Cambiar a modo Admin
              </Button>
            }
          />
        ) : loadingQueue ? (
          <div className="space-y-3">
            <div className="h-44 animate-pulse rounded-2xl bg-[#1E2023]" />
            <div className="h-44 animate-pulse rounded-2xl bg-[#1E2023]" />
          </div>
        ) : pendingRestaurants.length === 0 ? (
          <KartaEmptyState
            icon={<CheckCircle2 size={22} />}
            title="Cola de revisión al día"
            description="No hay restaurantes pendientes de auditoría en este momento."
          />
        ) : (
          <div className="space-y-3.5">
            {pendingRestaurants.map((restaurant) => {
              const checklist = getCompletenessChecklist(restaurant);
              const passedCount = checklist.filter((item) => item.complete).length;

              return (
                <KartaCard
                  key={restaurant.id}
                  padding="md"
                  className="space-y-3"
                >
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
                      {restaurant.owner ? (
                        <Text as="p" size="1" className="text-[#9499A1]">
                          Dueño: {restaurant.owner.fullName} (
                          {restaurant.owner.email})
                        </Text>
                      ) : null}
                    </div>
                    <KartaBadge tone="warning" size="sm">
                      En revisión
                    </KartaBadge>
                  </div>

                  {restaurant.description ? (
                    <Text
                      as="p"
                      size="2"
                      className="leading-snug text-[#F1F2F4]/85"
                    >
                      {restaurant.description}
                    </Text>
                  ) : null}

                  {restaurant.location ? (
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#9499A1]">
                      <span className="inline-flex items-center gap-1">
                        <MapPin size={11} className="text-[#F96F62]" />
                        {restaurant.location.addressLine}
                      </span>
                      <KartaBadge
                        tone="blue"
                        size="sm"
                        icon={<Server size={10} />}
                      >
                        {restaurant.location.regionKey}
                      </KartaBadge>
                    </div>
                  ) : null}

                  {/* Automated Completeness Checklist */}
                  <div className="rounded-xl border border-white/[0.08] bg-[#141517] p-3">
                    <Flex align="center" justify="between" className="mb-2">
                      <Text
                        size="1"
                        weight="bold"
                        className="uppercase tracking-wider text-[#9499A1]"
                      >
                        Checklist de completitud
                      </Text>
                      <span className="text-[11px] font-bold text-[#F1F2F4]">
                        {passedCount}/{checklist.length}
                      </span>
                    </Flex>
                    <div className="flex flex-wrap gap-1.5">
                      {checklist.map((item) => (
                        <KartaBadge
                          key={item.label}
                          tone={item.complete ? 'success' : 'warning'}
                          size="sm"
                          icon={
                            item.complete ? (
                              <CheckCircle2 size={10} />
                            ) : (
                              <AlertCircle size={10} />
                            )
                          }
                        >
                          {item.label}
                        </KartaBadge>
                      ))}
                    </div>
                  </div>

                  {/* Audit Actions */}
                  <div className="grid grid-cols-3 gap-2 border-t border-white/[0.08] pt-3">
                    <button
                      type="button"
                      onClick={() => openDecisionModal(restaurant, 'approved')}
                      className="inline-flex items-center justify-center gap-1 rounded-[10px] bg-[#2ECC71]/18 px-2 py-2 text-[11px] font-bold text-[#2ECC71] transition-colors hover:bg-[#2ECC71]/28 cursor-pointer"
                    >
                      <CheckCircle2 size={13} />
                      <span>Aprobar</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        openDecisionModal(restaurant, 'changes_requested')
                      }
                      className="inline-flex items-center justify-center gap-1 rounded-[10px] bg-[#F5A623]/18 px-2 py-2 text-[11px] font-bold text-[#F5A623] transition-colors hover:bg-[#F5A623]/28 cursor-pointer"
                    >
                      <AlertCircle size={13} />
                      <span>Pedir cambios</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => openDecisionModal(restaurant, 'rejected')}
                      className="inline-flex items-center justify-center gap-1 rounded-[10px] bg-[#F96F62]/18 px-2 py-2 text-[11px] font-bold text-[#F96F62] transition-colors hover:bg-[#F96F62]/28 cursor-pointer"
                    >
                      <XCircle size={13} />
                      <span>Rechazar</span>
                    </button>
                  </div>
                </KartaCard>
              );
            })}
          </div>
        )}
      </div>

      {/* Audit Decision Modal */}
      <KartaModal
        open={draft !== null}
        onOpenChange={(open) => {
          if (!open) setDraft(null);
        }}
        title={
          draft
            ? `${getAuditDecisionLabel(draft.decision)} · ${draft.restaurant.name}`
            : 'Dictamen de auditoría'
        }
        description="El dueño recibirá este dictamen en su panel de Mis locales."
        maxWidth="md"
        footer={
          <>
            <Button
              type="button"
              variant="soft"
              color="gray"
              size="2"
              radius="large"
              onClick={() => setDraft(null)}
              disabled={auditDecisionMutation.isPending}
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
              loading={auditDecisionMutation.isPending}
              onClick={handleConfirmDecision}
              style={{
                backgroundColor: '#F96F62',
                color: '#FFFFFF',
                cursor: 'pointer',
              }}
            >
              Confirmar dictamen
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {errorMessage ? (
            <div
              role="alert"
              className="rounded-xl border border-[#F96F62]/40 bg-[#F96F62]/12 px-3 py-2.5 text-[12px] text-[#FFA399]"
            >
              {errorMessage}
            </div>
          ) : null}

          <div className="space-y-1.5">
            <label
              htmlFor="audit-reason-textarea"
              className="block text-[12px] font-medium text-[#F1F2F4]"
            >
              Motivo / Observaciones *
            </label>
            <textarea
              id="audit-reason-textarea"
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Explica claramente el dictamen para el propietario..."
              className="w-full rounded-xl border border-white/[0.08] bg-[#141517] p-3 text-[13px] text-[#F1F2F4] placeholder:text-[#9499A1] outline-none focus:border-[#F96F62]"
            />
          </div>

          {draft && draft.decision !== 'approved' ? (
            <div className="space-y-2">
              <Text as="p" size="2" weight="medium" className="text-[#F1F2F4]">
                Elementos faltantes o por corregir
              </Text>
              <div className="grid grid-cols-1 gap-1.5">
                {RESTAURANT_AUDIT_MISSING_ITEMS.map((item) => {
                  const isChecked = missingItems.includes(item);
                  return (
                    <label
                      key={item}
                      className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 text-[12px] transition-colors ${
                        isChecked
                          ? 'border-[#F96F62] bg-[#F96F62]/12 text-[#F1F2F4]'
                          : 'border-white/[0.08] bg-[#1E2023] text-[#F1F2F4]/85 hover:border-white/[0.16]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => toggleMissingItem(item)}
                        className="h-4 w-4 accent-[#F96F62]"
                      />
                      <span>{AUDIT_MISSING_ITEM_LABELS[item]}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          ) : null}
        </div>
      </KartaModal>
    </div>
  );
}
