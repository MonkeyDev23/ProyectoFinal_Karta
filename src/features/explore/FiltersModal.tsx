'use client';

import { useEffect, useState } from 'react';
import { Button, Text } from '@radix-ui/themes';
import { KartaBadge, KartaModal } from '@/components/ui';
import { useDietaryTagsQuery } from '@/hooks/use-karta-queries';

export type MaxPriceOption = null | 80 | 150 | 250;

export interface ExploreFilterDraft {
  maxPrice: MaxPriceOption;
  dietaryTagIds: number[];
}

export interface FiltersModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  maxPrice: MaxPriceOption;
  dietaryTagIds: number[];
  onApply: (next: ExploreFilterDraft) => void;
}

const PRICE_OPTIONS: readonly { value: MaxPriceOption; label: string }[] = [
  { value: null, label: 'Sin límite' },
  { value: 80, label: 'Hasta $80 MXN' },
  { value: 150, label: 'Hasta $150 MXN' },
  { value: 250, label: 'Hasta $250 MXN' },
] as const;

export function FiltersModal({
  open,
  onOpenChange,
  maxPrice,
  dietaryTagIds,
  onApply,
}: FiltersModalProps) {
  const { data: dietaryTags = [] } = useDietaryTagsQuery();
  const [draftMaxPrice, setDraftMaxPrice] = useState<MaxPriceOption>(maxPrice);
  const [draftDietaryIds, setDraftDietaryIds] =
    useState<number[]>(dietaryTagIds);

  useEffect(() => {
    if (!open) return;
    setDraftMaxPrice(maxPrice);
    setDraftDietaryIds(dietaryTagIds);
  }, [open, maxPrice, dietaryTagIds]);

  const handleOpenChange = (nextOpen: boolean) => {
    onOpenChange(nextOpen);
  };

  const toggleTag = (tagId: number) => {
    setDraftDietaryIds((prev) =>
      prev.includes(tagId)
        ? prev.filter((id) => id !== tagId)
        : [...prev, tagId],
    );
  };

  const handleClear = () => {
    setDraftMaxPrice(null);
    setDraftDietaryIds([]);
  };

  const handleApply = () => {
    onApply({
      maxPrice: draftMaxPrice,
      dietaryTagIds: draftDietaryIds,
    });
    onOpenChange(false);
  };

  return (
    <KartaModal
      open={open}
      onOpenChange={handleOpenChange}
      title="Filtros de búsqueda"
      description="Ajusta presupuesto máximo por platillo y preferencias dietéticas."
      maxWidth="sm"
      footer={
        <div className="flex w-full items-center justify-between gap-2">
          <Button
            type="button"
            variant="soft"
            color="gray"
            size="2"
            radius="large"
            onClick={handleClear}
            style={{
              backgroundColor: '#2B2E33',
              color: '#F1F2F4',
              cursor: 'pointer',
            }}
          >
            Limpiar
          </Button>
          <Button
            type="button"
            variant="solid"
            color="tomato"
            size="2"
            radius="large"
            onClick={handleApply}
            style={{
              backgroundColor: '#F96F62',
              color: '#FFFFFF',
              cursor: 'pointer',
            }}
          >
            Aplicar filtros
          </Button>
        </div>
      }
    >
      <div className="space-y-5">
        <div className="space-y-2.5">
          <Text as="p" size="2" weight="bold" className="text-[#F1F2F4]">
            Presupuesto máximo
          </Text>
          <div className="grid grid-cols-2 gap-2">
            {PRICE_OPTIONS.map((option) => {
              const isSelected = draftMaxPrice === option.value;
              return (
                <button
                  key={option.label}
                  type="button"
                  onClick={() => setDraftMaxPrice(option.value)}
                  className={`rounded-xl border px-3 py-2.5 text-[12px] font-semibold transition-all cursor-pointer ${
                    isSelected
                      ? 'border-[#F96F62] bg-[#F96F62]/15 text-[#F96F62]'
                      : 'border-white/[0.08] bg-[#1E2023] text-[#F1F2F4] hover:border-white/[0.16]'
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2.5">
          <Text as="p" size="2" weight="bold" className="text-[#F1F2F4]">
            Etiquetas dietéticas
          </Text>
          <div className="flex flex-wrap gap-2">
            {dietaryTags.map((tag) => {
              const isActive = draftDietaryIds.includes(tag.id);
              return (
                <KartaBadge
                  key={tag.id}
                  tone="coral"
                  active={isActive}
                  interactive
                  onClick={() => toggleTag(tag.id)}
                >
                  {tag.name}
                </KartaBadge>
              );
            })}
          </div>
          {dietaryTags.length === 0 ? (
            <Text as="p" size="1" className="text-[#9499A1]">
              Cargando etiquetas dietéticas...
            </Text>
          ) : null}
        </div>
      </div>
    </KartaModal>
  );
}
