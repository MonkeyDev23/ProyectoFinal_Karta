'use client';

import { useEffect, useState } from 'react';
import { Button } from '@radix-ui/themes';
import type { BusinessHour, Restaurant } from '@/types/karta';
import { KartaBusinessHoursEditor, KartaModal } from '@/components/ui';
import { useUpsertHoursMutation } from '@/hooks/use-karta-queries';
import { createDefaultWeekHours } from '@/lib/ui-helpers';

export interface OwnerHoursModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  restaurant: Restaurant | null;
}

function hydrateHours(restaurant: Restaurant | null): BusinessHour[] {
  const defaults = createDefaultWeekHours();
  if (!restaurant || restaurant.businessHours.length === 0) {
    return defaults;
  }
  return defaults.map((fallback) => {
    const existing = restaurant.businessHours.find(
      (item) => item.dayOfWeek === fallback.dayOfWeek,
    );
    return existing ? { ...existing } : fallback;
  });
}

export function OwnerHoursModal({
  open,
  onOpenChange,
  restaurant,
}: OwnerHoursModalProps) {
  const upsertHoursMutation = useUpsertHoursMutation();
  const [hours, setHours] = useState<BusinessHour[]>(() =>
    hydrateHours(restaurant),
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setHours(hydrateHours(restaurant));
    setErrorMessage(null);
  }, [open, restaurant]);

  const handleOpenChange = (nextOpen: boolean) => {
    onOpenChange(nextOpen);
  };

  const handleChange = (dayOfWeek: number, patch: Partial<BusinessHour>) => {
    setHours((prev) =>
      prev.map((item) =>
        item.dayOfWeek === dayOfWeek ? { ...item, ...patch } : item,
      ),
    );
  };

  const handleSave = () => {
    if (!restaurant) return;
    setErrorMessage(null);
    upsertHoursMutation.mutate(
      {
        restaurantId: restaurant.id,
        hours: hours.map((item) => ({
          dayOfWeek: item.dayOfWeek,
          openTime: item.openTime,
          closeTime: item.closeTime,
          isClosed: item.isClosed,
        })),
      },
      {
        onSuccess: () => onOpenChange(false),
        onError: (err) => setErrorMessage(err.message),
      },
    );
  };

  return (
    <KartaModal
      open={open}
      onOpenChange={handleOpenChange}
      title={
        restaurant ? `Horarios · ${restaurant.name}` : 'Editar horarios'
      }
      description="Actualiza los días y horarios semanales de apertura."
      maxWidth="md"
      footer={
        <>
          <Button
            type="button"
            variant="soft"
            color="gray"
            size="2"
            radius="large"
            onClick={() => onOpenChange(false)}
            disabled={upsertHoursMutation.isPending}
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
            loading={upsertHoursMutation.isPending}
            onClick={handleSave}
            style={{
              backgroundColor: '#F96F62',
              color: '#FFFFFF',
              cursor: upsertHoursMutation.isPending ? 'wait' : 'pointer',
            }}
          >
            Guardar horarios
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {errorMessage ? (
          <div
            role="alert"
            className="rounded-xl border border-[#F96F62]/40 bg-[#F96F62]/12 px-3 py-2.5 text-[12px] text-[#FFA399]"
          >
            {errorMessage}
          </div>
        ) : null}

        <KartaBusinessHoursEditor
          hours={hours}
          onChange={handleChange}
          disabled={upsertHoursMutation.isPending}
        />
      </div>
    </KartaModal>
  );
}
