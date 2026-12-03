'use client';

import Image from 'next/image';
import Link from 'next/link';
import { Text } from '@radix-ui/themes';
import {
  MapPin,
  Search,
  SlidersHorizontal,
  Star,
  UtensilsCrossed,
} from 'lucide-react';
import type { RegionKey, RestaurantPin } from '@/types/karta';
import {
  KartaBadge,
  KartaCard,
  KartaEmptyState,
  KartaModal,
} from '@/components/ui';
import {
  formatCurrencyMxn,
  formatDistance,
  formatRating,
} from '@/lib/ui-helpers';

export interface ActiveFilterSummaryItem {
  id: string;
  label: string;
  tone: 'coral' | 'success' | 'neutral' | 'blue';
}

export interface ResultsListModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pins: RestaurantPin[];
  selectedPinId: string | null;
  isLoading: boolean;
  isError: boolean;
  errorMessage?: string;
  activeSummaries: ActiveFilterSummaryItem[];
  onLocatePin: (pin: RestaurantPin) => void;
  onOpenFilters: () => void;
  onResetFilters: () => void;
}

function getSpiderShardShortLabel(regionKey: RegionKey): string {
  return regionKey === 'TIJUANA' ? 'Nodo Tijuana' : 'Nodo Rosarito';
}

export function ResultsListModal({
  open,
  onOpenChange,
  pins,
  selectedPinId,
  isLoading,
  isError,
  errorMessage,
  activeSummaries,
  onLocatePin,
  onOpenFilters,
  onResetFilters,
}: ResultsListModalProps) {
  const countTitle = isLoading
    ? 'Buscando restaurantes...'
    : `${pins.length} ${pins.length === 1 ? 'resultado encontrado' : 'resultados encontrados'}`;

  return (
    <KartaModal
      open={open}
      onOpenChange={onOpenChange}
      title={countTitle}
      description="Lista sincronizada con tu búsqueda, nodo SPIDER y filtros activos."
      maxWidth="md"
      footer={
        <div className="flex w-full items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              onOpenChange(false);
              onOpenFilters();
            }}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#2B2E33] px-3.5 text-xs font-semibold text-[#F1F2F4] transition-colors hover:border-white/[0.16] cursor-pointer"
          >
            <SlidersHorizontal size={14} />
            <span>Ajustar filtros</span>
          </button>

          {activeSummaries.length > 0 ? (
            <button
              type="button"
              onClick={onResetFilters}
              className="h-10 rounded-xl px-3 text-xs font-semibold text-[#F96F62] hover:bg-[#F96F62]/10 cursor-pointer"
            >
              Limpiar todo
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="h-10 rounded-xl bg-[#F96F62] px-4 text-xs font-bold text-white transition-colors hover:bg-[#FF8276] cursor-pointer"
            >
              Volver al mapa
            </button>
          )}
        </div>
      }
    >
      <div className="space-y-3">
        {activeSummaries.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1.5 pb-1">
            {activeSummaries.map((item) => (
              <KartaBadge key={item.id} tone={item.tone} size="sm">
                {item.label}
              </KartaBadge>
            ))}
          </div>
        ) : null}

        {isError ? (
          <KartaEmptyState
            compact
            icon={<UtensilsCrossed size={20} />}
            title="No se pudieron cargar los restaurantes"
            description={errorMessage ?? 'Intenta de nuevo en unos segundos.'}
          />
        ) : isLoading ? (
          <div className="space-y-3">
            <div className="h-28 animate-pulse rounded-2xl bg-[#1E2023]" />
            <div className="h-28 animate-pulse rounded-2xl bg-[#1E2023]" />
            <div className="h-28 animate-pulse rounded-2xl bg-[#1E2023]" />
          </div>
        ) : pins.length === 0 ? (
          <KartaEmptyState
            compact
            icon={<Search size={20} />}
            title="Sin resultados con estos filtros"
            description="Prueba cambiando de nodo o quitando alguno de los filtros activos."
            action={
              <button
                type="button"
                onClick={onResetFilters}
                className="rounded-full bg-[#F96F62] px-4 py-2 text-xs font-semibold text-white hover:bg-[#FF8276] cursor-pointer"
              >
                Ver todos los locales
              </button>
            }
          />
        ) : (
          <div className="space-y-3">
            {pins.map((pin) => {
              const isSelected = selectedPinId === pin.id;
              return (
                <KartaCard
                  key={pin.id}
                  padding="sm"
                  selected={isSelected}
                >
                  <div className="flex gap-3">
                    <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-xl bg-[#141517]">
                      {pin.coverImageUrl ? (
                        <Image
                          src={pin.coverImageUrl}
                          alt={pin.name}
                          fill
                          sizes="96px"
                          className="object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-[#9499A1]">
                          <UtensilsCrossed size={22} />
                        </div>
                      )}
                    </div>

                    <div className="flex min-w-0 flex-1 flex-col justify-between">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <Text
                            as="p"
                            size="3"
                            weight="bold"
                            className="truncate leading-tight text-[#F1F2F4]"
                          >
                            {pin.name}
                          </Text>
                          <span className="inline-flex shrink-0 items-center gap-0.5 text-[11px] font-bold text-[#F5A623]">
                            <Star size={11} fill="#F5A623" />
                            {formatRating(pin.rating)}
                          </span>
                        </div>

                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-[#9499A1]">
                          <span>{formatDistance(pin.distanceMeters)}</span>
                          <span>•</span>
                          <span>
                            {pin.minPrice !== null
                              ? `Desde ${formatCurrencyMxn(pin.minPrice, { showCurrency: false })}`
                              : 'Menú disponible'}
                          </span>
                        </div>
                      </div>

                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1">
                          <KartaBadge
                            tone={pin.isOpen ? 'success' : 'neutral'}
                            size="sm"
                          >
                            {pin.isOpen ? 'Abierto' : 'Cerrado'}
                          </KartaBadge>
                          <KartaBadge tone="blue" size="sm">
                            {getSpiderShardShortLabel(pin.regionKey)}
                          </KartaBadge>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              onLocatePin(pin);
                              onOpenChange(false);
                            }}
                            className="inline-flex items-center gap-1 rounded-full border border-white/[0.08] bg-[#2B2E33] px-2.5 py-1 text-[11px] font-semibold text-[#F1F2F4] transition-colors hover:border-[#F96F62] hover:text-[#F96F62] cursor-pointer"
                          >
                            <MapPin size={11} />
                            <span>Mapa</span>
                          </button>

                          <Link
                            href={`/restaurants/${pin.id}`}
                            onClick={() => onOpenChange(false)}
                            className="rounded-full bg-[#F96F62] px-3 py-1 text-[11px] font-bold text-white transition-colors hover:bg-[#FF8276]"
                          >
                            Ver menú
                          </Link>
                        </div>
                      </div>
                    </div>
                  </div>
                </KartaCard>
              );
            })}
          </div>
        )}
      </div>
    </KartaModal>
  );
}
