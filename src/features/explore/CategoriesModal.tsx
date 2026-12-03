'use client';

import type { ReactNode } from 'react';
import {
  Check,
  Coffee,
  Fish,
  Flame,
  LayoutGrid,
  Leaf,
  Pizza,
  Sandwich,
  Soup,
  UtensilsCrossed,
} from 'lucide-react';
import type { Cuisine } from '@/types/karta';
import { KartaModal } from '@/components/ui';

export function getCategoryIcon(
  categoryName: string | null,
  size = 16,
): ReactNode {
  if (!categoryName) {
    return <LayoutGrid size={size} />;
  }
  const normalized = categoryName
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (normalized.includes('cafet') || normalized.includes('coffee')) {
    return <Coffee size={size} />;
  }
  if (normalized.includes('hamburg') || normalized.includes('burger')) {
    return <Sandwich size={size} />;
  }
  if (normalized.includes('ital') || normalized.includes('pizza')) {
    return <Pizza size={size} />;
  }
  if (
    normalized.includes('japon') ||
    normalized.includes('sushi') ||
    normalized.includes('ramen')
  ) {
    return <Soup size={size} />;
  }
  if (normalized.includes('marisc') || normalized.includes('pesc')) {
    return <Fish size={size} />;
  }
  if (normalized.includes('vegan') || normalized.includes('veget')) {
    return <Leaf size={size} />;
  }
  if (normalized.includes('taco') || normalized.includes('mexic')) {
    return <Flame size={size} />;
  }
  return <UtensilsCrossed size={size} />;
}

export interface CategoriesModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  cuisines: Cuisine[];
  selectedCuisineId: number | null;
  onSelectCuisine: (cuisineId: number | null) => void;
}

export function CategoriesModal({
  open,
  onOpenChange,
  cuisines,
  selectedCuisineId,
  onSelectCuisine,
}: CategoriesModalProps) {
  const handlePick = (cuisineId: number | null) => {
    onSelectCuisine(cuisineId);
    onOpenChange(false);
  };

  return (
    <KartaModal
      open={open}
      onOpenChange={onOpenChange}
      title="Categorías"
      description="Elige una categoría para filtrar los restaurantes en el mapa."
      maxWidth="sm"
    >
      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => handlePick(null)}
          aria-pressed={selectedCuisineId === null}
          className={`flex items-center justify-between gap-2 rounded-2xl border px-3.5 py-3 text-left transition-all cursor-pointer ${
            selectedCuisineId === null
              ? 'border-[#F96F62] bg-[#F96F62]/18 text-[#F96F62]'
              : 'border-white/[0.08] bg-[#1E2023] text-[#F1F2F4] hover:border-white/[0.16]'
          }`}
        >
          <span className="flex min-w-0 items-center gap-2.5">
            <span
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                selectedCuisineId === null
                  ? 'bg-[#F96F62] text-white'
                  : 'bg-[#2B2E33] text-[#F96F62]'
              }`}
            >
              {getCategoryIcon(null, 16)}
            </span>
            <span className="truncate text-[13px] font-semibold">Todos</span>
          </span>
          {selectedCuisineId === null ? (
            <Check size={15} className="shrink-0" />
          ) : null}
        </button>

        {cuisines.map((cuisine) => {
          const isActive = selectedCuisineId === cuisine.id;
          return (
            <button
              key={cuisine.id}
              type="button"
              onClick={() => handlePick(cuisine.id)}
              aria-pressed={isActive}
              className={`flex items-center justify-between gap-2 rounded-2xl border px-3.5 py-3 text-left transition-all cursor-pointer ${
                isActive
                  ? 'border-[#F96F62] bg-[#F96F62]/18 text-[#F96F62]'
                  : 'border-white/[0.08] bg-[#1E2023] text-[#F1F2F4] hover:border-white/[0.16]'
              }`}
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                    isActive
                      ? 'bg-[#F96F62] text-white'
                      : 'bg-[#2B2E33] text-[#F96F62]'
                  }`}
                >
                  {getCategoryIcon(cuisine.name, 16)}
                </span>
                <span className="truncate text-[13px] font-semibold">
                  {cuisine.name}
                </span>
              </span>
              {isActive ? <Check size={15} className="shrink-0" /> : null}
            </button>
          );
        })}
      </div>
    </KartaModal>
  );
}
