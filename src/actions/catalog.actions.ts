'use server';

import type {
  ActionResult,
  Cuisine,
  DietaryTag,
  NearbyQueryInput,
  NearbyResponse,
  Restaurant,
  RestaurantMenu,
  RestaurantPin,
} from '@/types/karta';
import { fail, ok } from '@/lib/action-result';
import {
  findRestaurantById,
  findUserById,
  getDataSourceMode,
  getRestaurantMenu,
  listActiveRestaurantsForNearby,
  listCuisines,
  listDietaryTags,
  ReplicaUnavailableError,
} from '@/lib/db';
import { getSessionPayload } from '@/lib/session';
import {
  getCurrentDayAndTime,
  haversineMeters,
  isRegionKey,
  resolveSpiderLocationNode,
} from '@/lib/validation';

const DEFAULT_LAT = 32.5149;
const DEFAULT_LNG = -117.0382;
const DEFAULT_RADIUS_METERS = 50_000;
const MAX_RADIUS_METERS = 250_000;
const DEFAULT_LIMIT = 50;

export async function getCuisinesAction(): Promise<ActionResult<Cuisine[]>> {
  try {
    const cuisines = await listCuisines();
    return ok(cuisines);
  } catch (err) {
    if (err instanceof ReplicaUnavailableError) {
      return fail('DATABASE_ERROR', err.message);
    }
    return fail('DATABASE_ERROR', 'No se pudieron cargar los tipos de cocina.');
  }
}

export async function getDietaryTagsAction(): Promise<
  ActionResult<DietaryTag[]>
> {
  try {
    const tags = await listDietaryTags();
    return ok(tags);
  } catch (err) {
    if (err instanceof ReplicaUnavailableError) {
      return fail('DATABASE_ERROR', err.message);
    }
    return fail('DATABASE_ERROR', 'No se pudieron cargar las etiquetas dietéticas.');
  }
}

export async function getNearbyRestaurantsAction(
  query: NearbyQueryInput,
): Promise<ActionResult<NearbyResponse>> {
  try {
    const lat = Number.isFinite(query.lat) ? query.lat : DEFAULT_LAT;
    const lng = Number.isFinite(query.lng) ? query.lng : DEFAULT_LNG;
    const rawRadius =
      query.radius !== undefined && Number.isFinite(query.radius)
        ? query.radius
        : DEFAULT_RADIUS_METERS;
    const radiusMeters = Math.min(Math.max(Math.round(rawRadius), 100), MAX_RADIUS_METERS);

    const rawLimit =
      query.limit !== undefined && Number.isFinite(query.limit)
        ? query.limit
        : DEFAULT_LIMIT;
    const limit = Math.min(Math.max(Math.trunc(rawLimit), 1), 100);

    const regionFilter =
      query.regionKey && query.regionKey !== 'ALL' && isRegionKey(query.regionKey)
        ? query.regionKey
        : null;

    const cuisineIds = (query.cuisineIds ?? []).filter(
      (id) => Number.isInteger(id) && id > 0,
    );
    const dietaryTagIds = (query.dietaryTagIds ?? []).filter(
      (id) => Number.isInteger(id) && id > 0,
    );
    const maxPrice =
      query.maxPrice !== undefined &&
      query.maxPrice !== null &&
      Number.isFinite(query.maxPrice) &&
      query.maxPrice > 0
        ? query.maxPrice
        : null;
    const searchTerm = (query.q ?? '').trim().toLowerCase();
    const openNowOnly = Boolean(query.openNow);

    const [candidates, dataSource] = await Promise.all([
      listActiveRestaurantsForNearby(regionFilter),
      getDataSourceMode(),
    ]);

    const { dayOfWeek } = getCurrentDayAndTime();
    const pins: RestaurantPin[] = [];

    for (const item of candidates) {
      const { restaurant, minPrice, dishDietaryTagIds, dishNames } = item;
      const loc = restaurant.location;
      if (!loc) {
        continue;
      }

      if (regionFilter && loc.regionKey !== regionFilter) {
        continue;
      }

      const distanceMeters = haversineMeters(
        lat,
        lng,
        loc.latitude,
        loc.longitude,
      );
      if (distanceMeters > radiusMeters) {
        continue;
      }

      if (cuisineIds.length > 0) {
        const hasMatchingCuisine = restaurant.cuisines.some((c) =>
          cuisineIds.includes(c.id),
        );
        if (!hasMatchingCuisine) {
          continue;
        }
      }

      if (dietaryTagIds.length > 0) {
        const hasAllTags = dietaryTagIds.every((tagId) =>
          dishDietaryTagIds.includes(tagId),
        );
        if (!hasAllTags) {
          continue;
        }
      }

      if (maxPrice !== null) {
        if (minPrice === null || minPrice > maxPrice) {
          continue;
        }
      }

      if (openNowOnly && !restaurant.isOpen) {
        continue;
      }

      if (searchTerm.length > 0) {
        const haystackParts = [
          restaurant.name,
          restaurant.description ?? '',
          loc.addressLine,
          loc.neighborhood ?? '',
          loc.city ?? '',
          loc.regionKey,
          ...restaurant.cuisines.map((c) => c.name),
          ...dishNames,
        ];
        const matchesQuery = haystackParts.some((part) =>
          part.toLowerCase().includes(searchTerm),
        );
        if (!matchesQuery) {
          continue;
        }
      }

      const todayHour = restaurant.businessHours.find(
        (h) => h.dayOfWeek === dayOfWeek,
      );

      pins.push({
        id: restaurant.id,
        name: restaurant.name,
        description: restaurant.description,
        rating: restaurant.rating,
        reviewCount: restaurant.reviewCount,
        coverImageUrl: restaurant.coverImageUrl,
        minPrice,
        distanceMeters,
        isOpen: restaurant.isOpen,
        regionKey: loc.regionKey,
        spiderNode: resolveSpiderLocationNode(loc.regionKey),
        location: {
          addressLine: loc.addressLine,
          neighborhood: loc.neighborhood,
          city: loc.city,
          state: loc.state,
          regionKey: loc.regionKey,
          latitude: loc.latitude,
          longitude: loc.longitude,
        },
        cuisines: restaurant.cuisines,
        hoursToday: todayHour
          ? {
              openTime: todayHour.openTime,
              closeTime: todayHour.closeTime,
              isClosed: todayHour.isClosed,
            }
          : null,
      });
    }

    pins.sort((a, b) => a.distanceMeters - b.distanceMeters);
    const limitedPins = pins.slice(0, limit);

    return ok({
      count: limitedPins.length,
      radiusMeters,
      dataSource,
      pins: limitedPins,
    });
  } catch (err) {
    if (err instanceof ReplicaUnavailableError) {
      return fail('DATABASE_ERROR', err.message);
    }
    return fail('DATABASE_ERROR', 'No se pudieron consultar los restaurantes cercanos.');
  }
}

export async function getRestaurantDetailAction(
  restaurantId: string,
): Promise<ActionResult<Restaurant>> {
  const id = restaurantId.trim();
  if (id.length < 4) {
    return fail('VALIDATION_ERROR', 'Identificador de restaurante inválido.');
  }

  try {
    const session = await getSessionPayload();
    const readSource =
      session?.role === 'owner' || session?.role === 'admin'
        ? 'primary'
        : 'replica';
    const restaurant = await findRestaurantById(id, readSource);
    if (!restaurant) {
      return fail('NOT_FOUND', 'Restaurante no encontrado.');
    }

    if (restaurant.status !== 'active') {
      const user = session ? await findUserById(session.userId) : null;
      const canInspect =
        user !== null &&
        (user.user.role === 'admin' || restaurant.ownerId === user.user.id);
      if (!canInspect) {
        return fail('NOT_FOUND', 'Restaurante no disponible públicamente.');
      }
    }

    return ok(restaurant);
  } catch (err) {
    if (err instanceof ReplicaUnavailableError) {
      return fail('DATABASE_ERROR', err.message);
    }
    return fail('DATABASE_ERROR', 'No se pudo cargar el detalle del restaurante.');
  }
}

export async function getRestaurantMenuAction(
  restaurantId: string,
): Promise<ActionResult<RestaurantMenu>> {
  const id = restaurantId.trim();
  if (id.length < 4) {
    return fail('VALIDATION_ERROR', 'Identificador de restaurante inválido.');
  }

  try {
    const menu = await getRestaurantMenu(id, false, 'replica');
    if (!menu) {
      return fail('NOT_FOUND', 'Menú no encontrado.');
    }
    return ok(menu);
  } catch (err) {
    if (err instanceof ReplicaUnavailableError) {
      return fail('DATABASE_ERROR', err.message);
    }
    return fail('DATABASE_ERROR', 'No se pudo cargar el menú del restaurante.');
  }
}
