'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import { Button, Flex, Text } from '@radix-ui/themes';
import {
  ChevronDown,
  ChevronUp,
  Clock,
  Heart,
  MapPin,
  Navigation,
  Phone,
  Server,
  Star,
  UtensilsCrossed,
} from 'lucide-react';
import type { Dish } from '@/types/karta';
import {
  KartaBadge,
  KartaCard,
  KartaEmptyState,
  KartaStackHeader,
} from '@/components/ui';
import {
  useCurrentUserQuery,
  useFavoriteDishesQuery,
  useFavoritePlacesQuery,
  useRestaurantDetailQuery,
  useRestaurantMenuQuery,
  useToggleFavoriteDishMutation,
  useToggleFavoritePlaceMutation,
  useTrackAnalyticsEventMutation,
} from '@/hooks/use-karta-queries';
import {
  DAY_NAMES,
  DAY_ORDER,
  formatCurrencyMxn,
  formatRating,
  getTodayHoursLabel,
} from '@/lib/ui-helpers';
import { DishDetailModal } from '@/features/restaurant/DishDetailModal';
import { AuthModal } from '@/features/account/AuthModal';

export interface RestaurantDetailViewProps {
  restaurantId: string;
}

export function RestaurantDetailView({
  restaurantId,
}: RestaurantDetailViewProps) {
  const { data: session } = useCurrentUserQuery();
  const isAuthenticated = Boolean(session);

  const {
    data: restaurant,
    isLoading: loadingRestaurant,
    isError,
    error,
  } = useRestaurantDetailQuery(restaurantId);
  const { data: menu, isLoading: loadingMenu } =
    useRestaurantMenuQuery(restaurantId);
  const { data: favoritePlaces = [] } = useFavoritePlacesQuery(isAuthenticated);
  const { data: favoriteDishes = [] } = useFavoriteDishesQuery(isAuthenticated);

  const togglePlaceMutation = useToggleFavoritePlaceMutation();
  const toggleDishMutation = useToggleFavoriteDishMutation();
  const trackEventMutation = useTrackAnalyticsEventMutation();

  const [hoursExpanded, setHoursExpanded] = useState<boolean>(false);
  const [selectedDish, setSelectedDish] = useState<Dish | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false);

  const trackedViewRef = useRef<string | null>(null);
  useEffect(() => {
    if (restaurant && trackedViewRef.current !== restaurant.id) {
      trackedViewRef.current = restaurant.id;
      trackEventMutation.mutate({
        restaurantId: restaurant.id,
        eventType: 'view_menu',
      });
    }
  }, [restaurant, trackEventMutation]);

  const isPlaceFavorite = useMemo(
    () => favoritePlaces.some((item) => item.restaurant.id === restaurantId),
    [favoritePlaces, restaurantId],
  );

  const favoriteDishIds = useMemo(
    () => new Set(favoriteDishes.map((item) => item.dish.id)),
    [favoriteDishes],
  );

  const handleTogglePlaceFavorite = () => {
    if (!isAuthenticated) {
      setAuthModalOpen(true);
      return;
    }
    if (!restaurant) return;
    togglePlaceMutation.mutate({
      restaurantId: restaurant.id,
      preview: {
        id: restaurant.id,
        name: restaurant.name,
        rating: restaurant.rating,
        reviewCount: restaurant.reviewCount,
        status: restaurant.status,
        coverImageUrl: restaurant.coverImageUrl,
        location: restaurant.location
          ? {
              addressLine: restaurant.location.addressLine,
              neighborhood: restaurant.location.neighborhood,
              city: restaurant.location.city,
              regionKey: restaurant.location.regionKey,
              latitude: restaurant.location.latitude,
              longitude: restaurant.location.longitude,
            }
          : null,
        cuisines: restaurant.cuisines,
      },
    });
  };

  const handleToggleDishFavorite = (dish: Dish) => {
    if (!isAuthenticated) {
      setAuthModalOpen(true);
      return;
    }
    if (!restaurant) return;
    toggleDishMutation.mutate({
      dishId: dish.id,
      preview: {
        id: dish.id,
        name: dish.name,
        description: dish.description,
        price: dish.price,
        currency: dish.currency,
        imageUrl: dish.imageUrl,
        isAvailable: dish.isAvailable,
        dietaryTags: dish.dietaryTags,
        restaurant: {
          id: restaurant.id,
          name: restaurant.name,
        },
      },
    });
  };

  const handleOpenDirections = () => {
    if (!restaurant?.location) return;
    trackEventMutation.mutate({
      restaurantId: restaurant.id,
      eventType: 'click_navigation',
    });
    const { latitude, longitude } = restaurant.location;
    const mapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${latitude},${longitude}`;
    window.open(mapsUrl, '_blank', 'noopener,noreferrer');
  };

  const spiderNodeLabel =
    restaurant?.location?.spiderNode ??
    (restaurant?.location?.regionKey === 'TIJUANA'
      ? 'srv_loc_tijuana'
      : 'srv_loc_rosarito');

  return (
    <div className="flex min-h-full flex-col">
      <KartaStackHeader
        title={restaurant?.name ?? 'Restaurante'}
        subtitle={restaurant?.location?.neighborhood ?? restaurant?.location?.city ?? undefined}
        backHref="/"
        right={
          <button
            type="button"
            onClick={handleTogglePlaceFavorite}
            aria-label={
              isPlaceFavorite ? 'Quitar de favoritos' : 'Guardar en favoritos'
            }
            className={`flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border transition-all active:scale-95 ${
              isPlaceFavorite
                ? 'border-[#F96F62] bg-[#F96F62]/20 text-[#F96F62]'
                : 'border-white/[0.08] bg-[#1E2023] text-[#F1F2F4] hover:border-white/[0.16]'
            }`}
          >
            <Heart
              size={17}
              fill={isPlaceFavorite ? '#F96F62' : 'none'}
            />
          </button>
        }
      />

      {loadingRestaurant ? (
        <div className="space-y-4 p-4">
          <div className="h-44 animate-pulse rounded-[18px] bg-[#1E2023]" />
          <div className="h-24 animate-pulse rounded-2xl bg-[#1E2023]" />
          <div className="h-32 animate-pulse rounded-2xl bg-[#1E2023]" />
        </div>
      ) : isError || !restaurant ? (
        <div className="p-4">
          <KartaEmptyState
            icon={<UtensilsCrossed size={22} />}
            title="Restaurante no disponible"
            description={error?.message ?? 'No encontramos este lugar.'}
          />
        </div>
      ) : (
        <>
          <div className="flex-1 space-y-4 p-4 pb-6">
            {/* Cover Banner */}
            <div className="relative h-48 w-full overflow-hidden rounded-[18px] border border-white/[0.08] bg-[#141517]">
              {restaurant.coverImageUrl ? (
                <Image
                  src={restaurant.coverImageUrl}
                  alt={restaurant.name}
                  fill
                  sizes="(max-width: 540px) 100vw, 500px"
                  className="object-cover"
                  priority
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-[#9499A1]">
                  <UtensilsCrossed size={34} />
                </div>
              )}
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#141517]/92 to-transparent" />
              <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2">
                <KartaBadge
                  tone={restaurant.isOpen ? 'success' : 'neutral'}
                  size="sm"
                >
                  {restaurant.isOpen ? 'Abierto ahora' : 'Cerrado'}
                </KartaBadge>
                <span className="karta-floating-pill inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold text-[#F5A623]">
                  <Star size={12} fill="#F5A623" />
                  {formatRating(restaurant.rating)}
                  <span className="font-normal text-[#9499A1]">
                    ({restaurant.reviewCount})
                  </span>
                </span>
              </div>
            </div>

            {/* Info Card */}
            <KartaCard padding="md" className="space-y-3">
              <div>
                <Text as="p" size="5" weight="bold" className="text-[#F1F2F4]">
                  {restaurant.name}
                </Text>
                <div className="mt-1 flex items-center gap-1.5 text-[12px] text-[#9499A1]">
                  <Clock size={13} className="text-[#F96F62]" />
                  <span>Hoy: {getTodayHoursLabel(restaurant.businessHours)}</span>
                </div>
              </div>

              {restaurant.description ? (
                <Text
                  as="p"
                  size="2"
                  className="leading-relaxed text-[#F1F2F4]/90"
                >
                  {restaurant.description}
                </Text>
              ) : null}

              {restaurant.cuisines.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {restaurant.cuisines.map((cuisine) => (
                    <KartaBadge key={cuisine.id} tone="coral" size="sm">
                      {cuisine.name}
                    </KartaBadge>
                  ))}
                </div>
              ) : null}

              {restaurant.location ? (
                <div className="space-y-1.5 border-t border-white/[0.08] pt-3">
                  <Flex align="start" gap="2">
                    <MapPin
                      size={14}
                      className="mt-0.5 shrink-0 text-[#F96F62]"
                    />
                    <Text size="2" className="text-[#F1F2F4]">
                      {restaurant.location.addressLine}
                      {restaurant.location.neighborhood
                        ? `, ${restaurant.location.neighborhood}`
                        : ''}
                      {restaurant.location.city
                        ? ` • ${restaurant.location.city}`
                        : ''}
                    </Text>
                  </Flex>

                  <div className="flex flex-wrap items-center gap-2 pl-5">
                    <KartaBadge
                      tone="blue"
                      size="sm"
                      icon={<Server size={10} />}
                    >
                      {spiderNodeLabel}
                    </KartaBadge>
                    {restaurant.phone ? (
                      <span className="inline-flex items-center gap-1 text-[11px] text-[#9499A1]">
                        <Phone size={11} />
                        {restaurant.phone}
                      </span>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </KartaCard>

            {/* Collapsible 7-day Hours */}
            {restaurant.businessHours.length > 0 ? (
              <KartaCard padding="none" className="overflow-hidden">
                <button
                  type="button"
                  onClick={() => setHoursExpanded((prev) => !prev)}
                  className="flex w-full cursor-pointer items-center justify-between px-4 py-3 text-left transition-colors hover:bg-[#24262A]"
                >
                  <Flex align="center" gap="2">
                    <Clock size={15} className="text-[#F96F62]" />
                    <Text size="2" weight="bold" className="text-[#F1F2F4]">
                      Horarios de atención
                    </Text>
                  </Flex>
                  {hoursExpanded ? (
                    <ChevronUp size={16} className="text-[#9499A1]" />
                  ) : (
                    <ChevronDown size={16} className="text-[#9499A1]" />
                  )}
                </button>

                {hoursExpanded ? (
                  <div className="divide-y divide-white/[0.08] border-t border-white/[0.08] bg-[#141517] px-4 py-1.5">
                    {DAY_ORDER.map((day) => {
                      const entry = restaurant.businessHours.find(
                        (item) => item.dayOfWeek === day,
                      );
                      return (
                        <div
                          key={day}
                          className="flex items-center justify-between py-2 text-[12px]"
                        >
                          <span className="font-medium text-[#F1F2F4]">
                            {DAY_NAMES[day]}
                          </span>
                          <span
                            className={
                              entry && !entry.isClosed
                                ? 'text-[#F1F2F4]/85'
                                : 'text-[#9499A1]'
                            }
                          >
                            {entry
                              ? entry.isClosed
                                ? 'Cerrado'
                                : `${entry.openTime} – ${entry.closeTime}`
                              : 'Sin horario'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                ) : null}
              </KartaCard>
            ) : null}

            {/* Menu Section */}
            <div className="space-y-4">
              <Flex align="center" justify="between" className="px-0.5">
                <Text size="4" weight="bold" className="text-[#F1F2F4]">
                  Menú
                </Text>
                {menu ? (
                  <Text size="1" className="text-[#9499A1]">
                    {menu.categories.length}{' '}
                    {menu.categories.length === 1 ? 'categoría' : 'categorías'}
                  </Text>
                ) : null}
              </Flex>

              {loadingMenu ? (
                <div className="space-y-2.5">
                  <div className="h-24 animate-pulse rounded-2xl bg-[#1E2023]" />
                  <div className="h-24 animate-pulse rounded-2xl bg-[#1E2023]" />
                </div>
              ) : !menu || menu.categories.length === 0 ? (
                <KartaEmptyState
                  compact
                  icon={<UtensilsCrossed size={20} />}
                  title="Menú en preparación"
                  description="Este restaurante aún no ha publicado platillos disponibles."
                />
              ) : (
                menu.categories.map((category) => (
                  <section key={category.id} className="space-y-2.5">
                    <Text
                      as="p"
                      size="2"
                      weight="bold"
                      className="px-0.5 uppercase tracking-wider text-[#F96F62]"
                    >
                      {category.name}
                    </Text>

                    {category.dishes.length === 0 ? (
                      <Text as="p" size="1" className="px-1 text-[#9499A1]">
                        Sin platillos disponibles en esta categoría.
                      </Text>
                    ) : (
                      <div className="space-y-2.5">
                        {category.dishes.map((dish) => {
                          const isFav = favoriteDishIds.has(dish.id);
                          return (
                            <KartaCard
                              key={dish.id}
                              padding="sm"
                              onClick={() => setSelectedDish(dish)}
                            >
                              <div className="flex items-start gap-3">
                                <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-[#141517]">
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
                                </div>

                                <div className="min-w-0 flex-1">
                                  <div className="flex items-start justify-between gap-2">
                                    <Text
                                      as="p"
                                      size="3"
                                      weight="bold"
                                      className="truncate text-[#F1F2F4]"
                                    >
                                      {dish.name}
                                    </Text>

                                    <button
                                      type="button"
                                      onClick={(event) => {
                                        event.stopPropagation();
                                        handleToggleDishFavorite(dish);
                                      }}
                                      aria-label={
                                        isFav
                                          ? `Quitar ${dish.name} de favoritos`
                                          : `Guardar ${dish.name} en favoritos`
                                      }
                                      className={`flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full border transition-colors ${
                                        isFav
                                          ? 'border-[#F96F62] bg-[#F96F62]/20 text-[#F96F62]'
                                          : 'border-white/[0.10] bg-[#141517] text-[#9499A1] hover:text-[#F1F2F4]'
                                      }`}
                                    >
                                      <Heart
                                        size={13}
                                        fill={isFav ? '#F96F62' : 'none'}
                                      />
                                    </button>
                                  </div>

                                  {dish.description ? (
                                    <Text
                                      as="p"
                                      size="1"
                                      className="mt-0.5 line-clamp-2 leading-snug text-[#9499A1]"
                                    >
                                      {dish.description}
                                    </Text>
                                  ) : null}

                                  <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5">
                                    <Text
                                      size="2"
                                      weight="bold"
                                      className="text-[#F96F62]"
                                    >
                                      {formatCurrencyMxn(dish.price)}
                                    </Text>

                                    {dish.dietaryTags.length > 0 ? (
                                      <div className="flex flex-wrap gap-1">
                                        {dish.dietaryTags
                                          .slice(0, 2)
                                          .map((tag) => (
                                            <KartaBadge
                                              key={tag.id}
                                              tone="neutral"
                                              size="sm"
                                            >
                                              {tag.name}
                                            </KartaBadge>
                                          ))}
                                      </div>
                                    ) : null}
                                  </div>
                                </div>
                              </div>
                            </KartaCard>
                          );
                        })}
                      </div>
                    )}
                  </section>
                ))
              )}
            </div>
          </div>

          {/* Sticky Bottom CTA */}
          {restaurant.location ? (
            <div className="sticky bottom-0 z-20 shrink-0 border-t border-white/[0.08] bg-[#141517]/88 px-4 py-3 backdrop-blur-xl">
              <Button
                type="button"
                variant="solid"
                color="tomato"
                size="3"
                radius="large"
                onClick={handleOpenDirections}
                style={{
                  width: '100%',
                  backgroundColor: '#F96F62',
                  color: '#FFFFFF',
                  cursor: 'pointer',
                }}
              >
                <Navigation size={16} />
                <span>Cómo llegar</span>
              </Button>
            </div>
          ) : null}
        </>
      )}

      <DishDetailModal
        open={selectedDish !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedDish(null);
        }}
        dish={selectedDish}
        restaurantName={restaurant?.name ?? ''}
        isFavorite={
          selectedDish ? favoriteDishIds.has(selectedDish.id) : false
        }
        onToggleFavorite={handleToggleDishFavorite}
        isTogglingFavorite={toggleDishMutation.isPending}
      />

      <AuthModal
        open={authModalOpen}
        onOpenChange={setAuthModalOpen}
        initialMode="login"
      />
    </div>
  );
}
