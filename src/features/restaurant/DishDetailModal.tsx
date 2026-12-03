'use client';

import Image from 'next/image';
import { Button, Flex, Text } from '@radix-ui/themes';
import { Heart, UtensilsCrossed } from 'lucide-react';
import type { Dish } from '@/types/karta';
import { KartaBadge, KartaModal } from '@/components/ui';
import { formatCurrencyMxn } from '@/lib/ui-helpers';

export interface DishDetailModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  dish: Dish | null;
  restaurantName: string;
  isFavorite: boolean;
  onToggleFavorite: (dish: Dish) => void;
  isTogglingFavorite?: boolean;
}

export function DishDetailModal({
  open,
  onOpenChange,
  dish,
  restaurantName,
  isFavorite,
  onToggleFavorite,
  isTogglingFavorite = false,
}: DishDetailModalProps) {
  if (!dish) {
    return null;
  }

  return (
    <KartaModal
      open={open}
      onOpenChange={onOpenChange}
      title={dish.name}
      description={restaurantName}
      maxWidth="sm"
      footer={
        <div className="flex w-full items-center justify-between gap-2">
          <Text size="4" weight="bold" className="text-[#F96F62]">
            {formatCurrencyMxn(dish.price)}
          </Text>

          <Button
            type="button"
            variant={isFavorite ? 'solid' : 'soft'}
            color={isFavorite ? 'tomato' : 'gray'}
            size="2"
            radius="large"
            disabled={isTogglingFavorite}
            onClick={() => onToggleFavorite(dish)}
            style={{
              backgroundColor: isFavorite ? '#F96F62' : '#2B2E33',
              color: isFavorite ? '#FFFFFF' : '#F1F2F4',
              cursor: isTogglingFavorite ? 'wait' : 'pointer',
            }}
          >
            <Heart
              size={14}
              fill={isFavorite ? '#FFFFFF' : 'none'}
            />
            <span>{isFavorite ? 'Guardado' : 'Guardar platillo'}</span>
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="relative h-48 w-full overflow-hidden rounded-2xl border border-white/[0.08] bg-[#141517]">
          {dish.imageUrl ? (
            <Image
              src={dish.imageUrl}
              alt={dish.name}
              fill
              sizes="(max-width: 540px) 100vw, 400px"
              className="object-cover"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-[#9499A1]">
              <UtensilsCrossed size={32} />
            </div>
          )}
        </div>

        <Flex align="center" justify="between" gap="2" wrap="wrap">
          <KartaBadge
            tone={dish.isAvailable ? 'success' : 'neutral'}
            size="sm"
          >
            {dish.isAvailable ? 'Disponible hoy' : 'Agotado'}
          </KartaBadge>

          <Text size="3" weight="bold" className="text-[#F1F2F4]">
            {formatCurrencyMxn(dish.price)}
          </Text>
        </Flex>

        {dish.description ? (
          <Text as="p" size="2" className="leading-relaxed text-[#F1F2F4]/90">
            {dish.description}
          </Text>
        ) : (
          <Text as="p" size="2" className="italic text-[#9499A1]">
            Sin descripción adicional.
          </Text>
        )}

        {dish.dietaryTags.length > 0 ? (
          <div className="space-y-1.5">
            <Text
              as="p"
              size="1"
              weight="bold"
              className="uppercase tracking-wider text-[#9499A1]"
            >
              Etiquetas dietéticas
            </Text>
            <div className="flex flex-wrap gap-1.5">
              {dish.dietaryTags.map((tag) => (
                <KartaBadge key={tag.id} tone="coral" size="sm">
                  {tag.name}
                </KartaBadge>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </KartaModal>
  );
}
