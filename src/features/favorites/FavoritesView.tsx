'use client';

import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Button, Flex, Text } from '@radix-ui/themes';
import { Heart, MapPin, Star, UtensilsCrossed } from 'lucide-react';
import {
  KartaBadge,
  KartaCard,
  KartaEmptyState,
  KartaSegmented,
} from '@/components/ui';
import {
  useCurrentUserQuery,
  useFavoriteDishesQuery,
  useFavoritePlacesQuery,
  useToggleFavoriteDishMutation,
  useToggleFavoritePlaceMutation,
} from '@/hooks/use-karta-queries';
import { formatCurrencyMxn, formatRating } from '@/lib/ui-helpers';
import { AuthModal } from '@/features/account/AuthModal';

type FavoritesTab = 'places' | 'dishes';

export function FavoritesView() {
  const { data: session, isLoading: loadingUser } = useCurrentUserQuery();
  const isAuthenticated = Boolean(session);

  const [activeTab, setActiveTab] = useState<FavoritesTab>('places');
  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false);

  const { data: favoritePlaces = [], isLoading: loadingPlaces } =
    useFavoritePlacesQuery(isAuthenticated);
  const { data: favoriteDishes = [], isLoading: loadingDishes } =
    useFavoriteDishesQuery(isAuthenticated);

  const togglePlaceMutation = useToggleFavoritePlaceMutation();
  const toggleDishMutation = useToggleFavoriteDishMutation();

  if (loadingUser) {
    return (
      <div className="space-y-3 p-4">
        <div className="h-10 animate-pulse rounded-full bg-[#1E2023]" />
        <div className="h-24 animate-pulse rounded-2xl bg-[#1E2023]" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="flex flex-1 flex-col justify-center p-4">
        <KartaEmptyState
          icon={<Heart size={22} />}
          title="Guarda tus antojos favoritos"
          description="Inicia sesión para consultar tus restaurantes y platillos guardados desde cualquier dispositivo."
          action={
            <Button
              type="button"
              variant="solid"
              color="tomato"
              size="2"
              radius="large"
              onClick={() => setAuthModalOpen(true)}
              style={{
                backgroundColor: '#F96F62',
                color: '#FFFFFF',
                cursor: 'pointer',
              }}
            >
              Iniciar sesión
            </Button>
          }
        />

        <AuthModal
          open={authModalOpen}
          onOpenChange={setAuthModalOpen}
          initialMode="login"
        />
      </div>
    );
  }

  return (
    <div className="space-y-4 p-4 pb-6">
      <div>
        <Text as="p" size="5" weight="bold" className="text-[#F1F2F4]">
          Favoritos
        </Text>
        <Text as="p" size="2" className="text-[#9499A1]">
          Tus lugares y platillos guardados en Karta
        </Text>
      </div>

      <KartaSegmented<FavoritesTab>
        value={activeTab}
        onChange={setActiveTab}
        ariaLabel="Categoría de favoritos"
        options={[
          { value: 'places', label: 'Lugares', count: favoritePlaces.length },
          { value: 'dishes', label: 'Platillos', count: favoriteDishes.length },
        ]}
      />

      {activeTab === 'places' ? (
        loadingPlaces ? (
          <div className="space-y-3">
            <div className="h-24 animate-pulse rounded-2xl bg-[#1E2023]" />
            <div className="h-24 animate-pulse rounded-2xl bg-[#1E2023]" />
          </div>
        ) : favoritePlaces.length === 0 ? (
          <KartaEmptyState
            icon={<Heart size={20} />}
            title="Aún no guardas lugares"
            description="Explora el mapa de Tijuana y Rosarito y toca el corazón para guardar tus restaurantes favoritos."
            action={
              <Link
                href="/"
                className="inline-flex rounded-full bg-[#F96F62] px-4 py-2 text-[12px] font-semibold text-white hover:bg-[#FF8276]"
              >
                Explorar lugares
              </Link>
            }
          />
        ) : (
          <div className="space-y-3">
            {favoritePlaces.map(({ restaurant }) => (
              <KartaCard key={restaurant.id} padding="sm">
                <div className="flex items-center gap-3">
                  <Link
                    href={`/restaurants/${restaurant.id}`}
                    className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-[#141517]"
                  >
                    {restaurant.coverImageUrl ? (
                      <Image
                        src={restaurant.coverImageUrl}
                        alt={restaurant.name}
                        fill
                        sizes="80px"
                        className="object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-[#9499A1]">
                        <UtensilsCrossed size={18} />
                      </div>
                    )}
                  </Link>

                  <div className="min-w-0 flex-1">
                    <Flex align="start" justify="between" gap="2">
                      <Link
                        href={`/restaurants/${restaurant.id}`}
                        className="min-w-0 flex-1"
                      >
                        <Text
                          as="p"
                          size="3"
                          weight="bold"
                          className="truncate text-[#F1F2F4] hover:text-[#F96F62]"
                        >
                          {restaurant.name}
                        </Text>
                      </Link>

                      <button
                        type="button"
                        onClick={() =>
                          togglePlaceMutation.mutate({
                            restaurantId: restaurant.id,
                          })
                        }
                        aria-label={`Quitar ${restaurant.name} de favoritos`}
                        className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#F96F62]/40 bg-[#F96F62]/15 text-[#F96F62] transition-transform active:scale-90"
                      >
                        <Heart size={14} fill="#F96F62" />
                      </button>
                    </Flex>

                    <div className="mt-1 flex items-center gap-2 text-[11px] text-[#9499A1]">
                      <span className="inline-flex items-center gap-0.5 font-semibold text-[#F5A623]">
                        <Star size={11} fill="#F5A623" />
                        {formatRating(restaurant.rating)}
                      </span>
                      {restaurant.location ? (
                        <span className="inline-flex items-center gap-1 truncate">
                          <MapPin size={11} />
                          {restaurant.location.neighborhood ??
                            restaurant.location.city ??
                            restaurant.location.addressLine}
                        </span>
                      ) : null}
                    </div>

                    {restaurant.cuisines.length > 0 ? (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {restaurant.cuisines.slice(0, 2).map((cuisine) => (
                          <KartaBadge
                            key={cuisine.id}
                            tone="neutral"
                            size="sm"
                          >
                            {cuisine.name}
                          </KartaBadge>
                        ))}
                      </div>
                    ) : null}
                  </div>
                </div>
              </KartaCard>
            ))}
          </div>
        )
      ) : loadingDishes ? (
        <div className="space-y-3">
          <div className="h-24 animate-pulse rounded-2xl bg-[#1E2023]" />
          <div className="h-24 animate-pulse rounded-2xl bg-[#1E2023]" />
        </div>
      ) : favoriteDishes.length === 0 ? (
        <KartaEmptyState
          icon={<UtensilsCrossed size={20} />}
          title="Sin platillos guardados"
          description="Abre el menú de un restaurante y guarda los platillos que quieras probar pronto."
          action={
            <Link
              href="/"
              className="inline-flex rounded-full bg-[#F96F62] px-4 py-2 text-[12px] font-semibold text-white hover:bg-[#FF8276]"
            >
              Descubrir menús
            </Link>
          }
        />
      ) : (
        <div className="space-y-3">
          {favoriteDishes.map(({ dish }) => (
            <KartaCard key={dish.id} padding="sm">
              <div className="flex items-center gap-3">
                <Link
                  href={`/restaurants/${dish.restaurant.id}`}
                  className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-[#141517]"
                >
                  {dish.imageUrl ? (
                    <Image
                      src={dish.imageUrl}
                      alt={dish.name}
                      fill
                      sizes="80px"
                      className="object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-[#9499A1]">
                      <UtensilsCrossed size={18} />
                    </div>
                  )}
                </Link>

                <div className="min-w-0 flex-1">
                  <Flex align="start" justify="between" gap="2">
                    <div className="min-w-0 flex-1">
                      <Link href={`/restaurants/${dish.restaurant.id}`}>
                        <Text
                          as="p"
                          size="3"
                          weight="bold"
                          className="truncate text-[#F1F2F4] hover:text-[#F96F62]"
                        >
                          {dish.name}
                        </Text>
                      </Link>
                      <Text as="p" size="1" className="truncate text-[#9499A1]">
                        {dish.restaurant.name}
                      </Text>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        toggleDishMutation.mutate({ dishId: dish.id })
                      }
                      aria-label={`Quitar ${dish.name} de favoritos`}
                      className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#F96F62]/40 bg-[#F96F62]/15 text-[#F96F62] transition-transform active:scale-90"
                    >
                      <Heart size={14} fill="#F96F62" />
                    </button>
                  </Flex>

                  <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5">
                    <Text size="2" weight="bold" className="text-[#F96F62]">
                      {formatCurrencyMxn(dish.price)}
                    </Text>

                    <KartaBadge
                      tone={dish.isAvailable ? 'success' : 'neutral'}
                      size="sm"
                    >
                      {dish.isAvailable ? 'Disponible' : 'Agotado'}
                    </KartaBadge>
                  </div>
                </div>
              </div>
            </KartaCard>
          ))}
        </div>
      )}
    </div>
  );
}
