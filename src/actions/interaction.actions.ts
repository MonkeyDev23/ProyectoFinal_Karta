'use server';

import type {
  ActionResult,
  AnalyticsSummary,
  FavoriteDish,
  FavoritePlace,
  ToggleResult,
  TrackAnalyticsInput,
  User,
} from '@/types/karta';
import { fail, ok } from '@/lib/action-result';
import {
  findRestaurantById,
  findUserById,
  getRestaurantAnalyticsSummary,
  insertAnalyticsEvent,
  listFavoriteDishes,
  listFavoritePlaces,
  toggleFavoriteDish,
  toggleFavoritePlace,
} from '@/lib/db';
import { getSessionPayload } from '@/lib/session';
import { isAnalyticsEventType } from '@/lib/validation';

async function requireAuthenticatedUser(): Promise<ActionResult<User>> {
  const payload = await getSessionPayload();
  if (!payload) {
    return fail('UNAUTHORIZED', 'Debes iniciar sesión para gestionar tus favoritos.');
  }
  const found = await findUserById(payload.userId);
  if (!found) {
    return fail('UNAUTHORIZED', 'Tu sesión no es válida. Inicia sesión de nuevo.');
  }
  return ok(found.user);
}

export async function getFavoritePlacesAction(): Promise<
  ActionResult<FavoritePlace[]>
> {
  const auth = await requireAuthenticatedUser();
  if (!auth.ok) {
    return auth;
  }

  try {
    const places = await listFavoritePlaces(auth.data.id);
    return ok(places);
  } catch {
    return fail('DATABASE_ERROR', 'No se pudieron cargar tus lugares favoritos.');
  }
}

export async function toggleFavoritePlaceAction(
  restaurantId: string,
): Promise<ActionResult<ToggleResult>> {
  const auth = await requireAuthenticatedUser();
  if (!auth.ok) {
    return auth;
  }

  const id = restaurantId.trim();
  if (id.length < 4) {
    return fail('VALIDATION_ERROR', 'Identificador de restaurante inválido.');
  }

  try {
    const result = await toggleFavoritePlace(auth.data.id, id);
    if (!result) {
      return fail('NOT_FOUND', 'Restaurante no encontrado.');
    }

    if (result.saved) {
      await insertAnalyticsEvent({
        restaurantId: id,
        userId: auth.data.id,
        eventType: 'save',
      });
    }

    return ok({
      saved: result.saved,
      id,
    });
  } catch {
    return fail('DATABASE_ERROR', 'No se pudo actualizar tu lista de favoritos.');
  }
}

export async function getFavoriteDishesAction(): Promise<
  ActionResult<FavoriteDish[]>
> {
  const auth = await requireAuthenticatedUser();
  if (!auth.ok) {
    return auth;
  }

  try {
    const dishes = await listFavoriteDishes(auth.data.id);
    return ok(dishes);
  } catch {
    return fail('DATABASE_ERROR', 'No se pudieron cargar tus platillos favoritos.');
  }
}

export async function toggleFavoriteDishAction(
  dishId: string,
): Promise<ActionResult<ToggleResult>> {
  const auth = await requireAuthenticatedUser();
  if (!auth.ok) {
    return auth;
  }

  const id = dishId.trim();
  if (id.length < 4) {
    return fail('VALIDATION_ERROR', 'Identificador de platillo inválido.');
  }

  try {
    const result = await toggleFavoriteDish(auth.data.id, id);
    if (!result) {
      return fail('NOT_FOUND', 'Platillo no encontrado.');
    }

    return ok({
      saved: result.saved,
      id,
    });
  } catch {
    return fail('DATABASE_ERROR', 'No se pudo actualizar tus platillos favoritos.');
  }
}

export async function trackAnalyticsEventAction(
  input: TrackAnalyticsInput,
): Promise<ActionResult<{ ok: true }>> {
  const restaurantId = input.restaurantId.trim();
  if (restaurantId.length < 4) {
    return fail('VALIDATION_ERROR', 'Identificador de restaurante inválido.');
  }
  if (!isAnalyticsEventType(input.eventType)) {
    return fail('VALIDATION_ERROR', 'Tipo de evento analítico inválido.');
  }

  try {
    const session = await getSessionPayload();
    const inserted = await insertAnalyticsEvent({
      restaurantId,
      userId: session?.userId ?? null,
      eventType: input.eventType,
    });
    if (!inserted) {
      return fail('NOT_FOUND', 'Restaurante no encontrado.');
    }
    return ok({ ok: true });
  } catch {
    return fail('DATABASE_ERROR', 'No se pudo registrar el evento analítico.');
  }
}

export async function getRestaurantAnalyticsAction(
  restaurantId: string,
): Promise<ActionResult<AnalyticsSummary>> {
  const auth = await requireAuthenticatedUser();
  if (!auth.ok) {
    return auth;
  }

  if (auth.data.role !== 'owner' && auth.data.role !== 'admin') {
    return fail('FORBIDDEN', 'Solo propietarios y administradores pueden ver analíticas.');
  }

  const id = restaurantId.trim();
  if (id.length < 4) {
    return fail('VALIDATION_ERROR', 'Identificador de restaurante inválido.');
  }

  try {
    const restaurant = await findRestaurantById(id);
    if (!restaurant) {
      return fail('NOT_FOUND', 'Restaurante no encontrado.');
    }
    if (auth.data.role !== 'admin' && restaurant.ownerId !== auth.data.id) {
      return fail('FORBIDDEN', 'No tienes permiso para ver analíticas de este restaurante.');
    }

    const summary = await getRestaurantAnalyticsSummary(id);
    return ok(summary);
  } catch {
    return fail('DATABASE_ERROR', 'No se pudieron consultar las métricas del restaurante.');
  }
}
