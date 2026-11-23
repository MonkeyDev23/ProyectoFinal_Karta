'use server';

import type {
  ActionResult,
  AuditDecisionInput,
  BusinessHour,
  CreateCategoryInput,
  CreateDishInput,
  CreateRestaurantInput,
  DeleteResult,
  Dish,
  MenuCategory,
  Restaurant,
  RestaurantAuditDecision,
  RestaurantAuditNotice,
  RestaurantLocation,
  RestaurantMenu,
  ReviewRestaurant,
  UpdateCategoryInput,
  UpdateDishInput,
  UpdateRestaurantInput,
  UpsertHoursInput,
  UpsertLocationInput,
  User,
  UserRole,
} from '@/types/karta';
import { fail, ok } from '@/lib/action-result';
import {
  applyAuditDecision,
  createCategory,
  createDish,
  createRestaurant,
  deleteCategory,
  deleteDish,
  deleteRestaurant,
  findCategoryOwnerMeta,
  findDishOwnerMeta,
  findRestaurantById,
  findUserById,
  getRestaurantMenu,
  listAuditNoticesByOwner,
  listPendingReviewRestaurants,
  listRestaurantsByOwner,
  setRestaurantStatus,
  updateCategory,
  updateDish,
  updateRestaurant,
  upsertHours,
  upsertLocation,
} from '@/lib/db';
import { getSessionPayload } from '@/lib/session';
import {
  validateAuditDecisionInput,
  validateCreateCategoryInput,
  validateCreateDishInput,
  validateCreateRestaurantInput,
  validateUpdateCategoryInput,
  validateUpdateDishInput,
  validateUpdateRestaurantInput,
  validateUpsertHoursInput,
  validateUpsertLocationInput,
} from '@/lib/validation';

async function requireRole(
  allowedRoles: readonly UserRole[],
): Promise<ActionResult<User>> {
  const payload = await getSessionPayload();
  if (!payload) {
    return fail('UNAUTHORIZED', 'Debes iniciar sesión para continuar.');
  }
  const found = await findUserById(payload.userId);
  if (!found) {
    return fail('UNAUTHORIZED', 'Tu sesión expiró. Inicia sesión de nuevo.');
  }
  if (!allowedRoles.includes(found.user.role)) {
    return fail(
      'FORBIDDEN',
      'No tienes permisos para realizar esta acción con tu rol actual.',
    );
  }
  return ok(found.user);
}

async function verifyRestaurantOwnership(
  restaurantId: string,
  user: User,
): Promise<ActionResult<Restaurant>> {
  const restaurant = await findRestaurantById(restaurantId);
  if (!restaurant) {
    return fail('NOT_FOUND', 'Restaurante no encontrado.');
  }
  if (user.role !== 'admin' && restaurant.ownerId !== user.id) {
    return fail('FORBIDDEN', 'No eres propietario de este restaurante.');
  }
  return ok(restaurant);
}

export async function getMyRestaurantsAction(): Promise<
  ActionResult<Restaurant[]>
> {
  const auth = await requireRole(['owner', 'admin']);
  if (!auth.ok) {
    return auth;
  }

  try {
    const restaurants = await listRestaurantsByOwner(
      auth.data.id,
      auth.data.role === 'admin',
    );
    return ok(restaurants);
  } catch {
    return fail('DATABASE_ERROR', 'No se pudieron cargar tus restaurantes.');
  }
}

export async function getOwnedMenuAction(
  restaurantId: string,
): Promise<ActionResult<RestaurantMenu>> {
  const auth = await requireRole(['owner', 'admin']);
  if (!auth.ok) {
    return auth;
  }

  const id = restaurantId.trim();
  if (id.length < 4) {
    return fail('VALIDATION_ERROR', 'Identificador de restaurante inválido.');
  }

  try {
    const ownership = await verifyRestaurantOwnership(id, auth.data);
    if (!ownership.ok) {
      return ownership;
    }

    const menu = await getRestaurantMenu(id, true);
    if (!menu) {
      return fail('NOT_FOUND', 'Menú no encontrado.');
    }
    return ok(menu);
  } catch {
    return fail('DATABASE_ERROR', 'No se pudo cargar el menú del restaurante.');
  }
}

export async function getMyAuditNoticesAction(): Promise<
  ActionResult<RestaurantAuditNotice[]>
> {
  const auth = await requireRole(['owner', 'admin']);
  if (!auth.ok) {
    return auth;
  }

  try {
    const notices = await listAuditNoticesByOwner(auth.data.id);
    return ok(notices);
  } catch {
    return fail('DATABASE_ERROR', 'No se pudieron cargar los avisos de auditoría.');
  }
}

export async function createRestaurantAction(
  input: CreateRestaurantInput,
): Promise<ActionResult<Restaurant>> {
  const auth = await requireRole(['owner', 'admin']);
  if (!auth.ok) {
    return auth;
  }

  const validation = validateCreateRestaurantInput(input);
  if (!validation.valid) {
    return fail('VALIDATION_ERROR', validation.message, validation.fieldErrors);
  }

  try {
    const created = await createRestaurant(auth.data.id, validation.data, {
      actorId: auth.data.id,
      actorRole: auth.data.role,
    });
    return ok(created);
  } catch {
    return fail('DATABASE_ERROR', 'No se pudo crear el restaurante.');
  }
}

export async function updateRestaurantAction(
  input: UpdateRestaurantInput,
): Promise<ActionResult<Restaurant>> {
  const auth = await requireRole(['owner', 'admin']);
  if (!auth.ok) {
    return auth;
  }

  const validation = validateUpdateRestaurantInput(input);
  if (!validation.valid) {
    return fail('VALIDATION_ERROR', validation.message, validation.fieldErrors);
  }

  try {
    const ownership = await verifyRestaurantOwnership(
      validation.data.id,
      auth.data,
    );
    if (!ownership.ok) {
      return ownership;
    }

    const updated = await updateRestaurant(validation.data, {
      actorId: auth.data.id,
      actorRole: auth.data.role,
    });
    if (!updated) {
      return fail('NOT_FOUND', 'Restaurante no encontrado.');
    }
    return ok(updated);
  } catch {
    return fail('DATABASE_ERROR', 'No se pudo actualizar el restaurante.');
  }
}

export async function deleteRestaurantAction(
  restaurantId: string,
): Promise<ActionResult<DeleteResult>> {
  const auth = await requireRole(['owner', 'admin']);
  if (!auth.ok) {
    return auth;
  }

  const id = restaurantId.trim();
  if (id.length < 4) {
    return fail('VALIDATION_ERROR', 'Identificador de restaurante inválido.');
  }

  try {
    const ownership = await verifyRestaurantOwnership(id, auth.data);
    if (!ownership.ok) {
      return ownership;
    }

    const removed = await deleteRestaurant(id, {
      actorId: auth.data.id,
      actorRole: auth.data.role,
    });
    if (!removed) {
      return fail('NOT_FOUND', 'Restaurante no encontrado.');
    }
    return ok({ ok: true, deletedId: id });
  } catch {
    return fail('DATABASE_ERROR', 'No se pudo eliminar el restaurante.');
  }
}

export async function upsertLocationAction(
  input: UpsertLocationInput,
): Promise<ActionResult<RestaurantLocation>> {
  const auth = await requireRole(['owner', 'admin']);
  if (!auth.ok) {
    return auth;
  }

  const validation = validateUpsertLocationInput(input);
  if (!validation.valid) {
    return fail('VALIDATION_ERROR', validation.message, validation.fieldErrors);
  }

  try {
    const ownership = await verifyRestaurantOwnership(
      validation.data.restaurantId,
      auth.data,
    );
    if (!ownership.ok) {
      return ownership;
    }

    const location = await upsertLocation(validation.data, {
      actorId: auth.data.id,
      actorRole: auth.data.role,
    });
    return ok(location);
  } catch {
    return fail('DATABASE_ERROR', 'No se pudo guardar la ubicación.');
  }
}

export async function upsertHoursAction(
  input: UpsertHoursInput,
): Promise<ActionResult<BusinessHour[]>> {
  const auth = await requireRole(['owner', 'admin']);
  if (!auth.ok) {
    return auth;
  }

  const validation = validateUpsertHoursInput(input);
  if (!validation.valid) {
    return fail('VALIDATION_ERROR', validation.message, validation.fieldErrors);
  }

  try {
    const ownership = await verifyRestaurantOwnership(
      validation.data.restaurantId,
      auth.data,
    );
    if (!ownership.ok) {
      return ownership;
    }

    const hours = await upsertHours(validation.data, {
      actorId: auth.data.id,
      actorRole: auth.data.role,
    });
    return ok(hours);
  } catch {
    return fail('DATABASE_ERROR', 'No se pudieron guardar los horarios.');
  }
}

export async function submitRestaurantAction(
  restaurantId: string,
): Promise<ActionResult<Restaurant>> {
  const auth = await requireRole(['owner', 'admin']);
  if (!auth.ok) {
    return auth;
  }

  const id = restaurantId.trim();
  if (id.length < 4) {
    return fail('VALIDATION_ERROR', 'Identificador de restaurante inválido.');
  }

  try {
    const ownership = await verifyRestaurantOwnership(id, auth.data);
    if (!ownership.ok) {
      return ownership;
    }

    if (!ownership.data.location) {
      return fail(
        'VALIDATION_ERROR',
        'Debes registrar la ubicación antes de enviar el restaurante a revisión.',
        { location: 'Agrega una dirección y coordenadas válidas.' },
      );
    }

    const updated = await setRestaurantStatus(id, 'pending_review', {
      actorId: auth.data.id,
      actorRole: auth.data.role,
    });
    if (!updated) {
      return fail('NOT_FOUND', 'Restaurante no encontrado.');
    }
    return ok(updated);
  } catch {
    return fail('DATABASE_ERROR', 'No se pudo enviar el restaurante a revisión.');
  }
}

export async function createCategoryAction(
  input: CreateCategoryInput,
): Promise<ActionResult<MenuCategory>> {
  const auth = await requireRole(['owner', 'admin']);
  if (!auth.ok) {
    return auth;
  }

  const validation = validateCreateCategoryInput(input);
  if (!validation.valid) {
    return fail('VALIDATION_ERROR', validation.message, validation.fieldErrors);
  }

  try {
    const ownership = await verifyRestaurantOwnership(
      validation.data.restaurantId,
      auth.data,
    );
    if (!ownership.ok) {
      return ownership;
    }

    const category = await createCategory(validation.data, {
      actorId: auth.data.id,
      actorRole: auth.data.role,
    });
    return ok(category);
  } catch {
    return fail('DATABASE_ERROR', 'No se pudo crear la categoría.');
  }
}

export async function updateCategoryAction(
  input: UpdateCategoryInput,
): Promise<ActionResult<MenuCategory>> {
  const auth = await requireRole(['owner', 'admin']);
  if (!auth.ok) {
    return auth;
  }

  const validation = validateUpdateCategoryInput(input);
  if (!validation.valid) {
    return fail('VALIDATION_ERROR', validation.message, validation.fieldErrors);
  }

  try {
    const meta = await findCategoryOwnerMeta(validation.data.categoryId);
    if (!meta) {
      return fail('NOT_FOUND', 'Categoría no encontrada.');
    }
    if (auth.data.role !== 'admin' && meta.ownerId !== auth.data.id) {
      return fail('FORBIDDEN', 'No tienes permiso para modificar esta categoría.');
    }

    const updated = await updateCategory(validation.data, {
      actorId: auth.data.id,
      actorRole: auth.data.role,
    });
    if (!updated) {
      return fail('NOT_FOUND', 'Categoría no encontrada.');
    }
    return ok(updated);
  } catch {
    return fail('DATABASE_ERROR', 'No se pudo actualizar la categoría.');
  }
}

export async function deleteCategoryAction(
  categoryId: number,
): Promise<ActionResult<DeleteResult>> {
  const auth = await requireRole(['owner', 'admin']);
  if (!auth.ok) {
    return auth;
  }

  if (!Number.isInteger(categoryId) || categoryId <= 0) {
    return fail('VALIDATION_ERROR', 'Identificador de categoría inválido.');
  }

  try {
    const meta = await findCategoryOwnerMeta(categoryId);
    if (!meta) {
      return fail('NOT_FOUND', 'Categoría no encontrada.');
    }
    if (auth.data.role !== 'admin' && meta.ownerId !== auth.data.id) {
      return fail('FORBIDDEN', 'No tienes permiso para eliminar esta categoría.');
    }

    const deleted = await deleteCategory(categoryId, {
      actorId: auth.data.id,
      actorRole: auth.data.role,
    });
    if (!deleted) {
      return fail('NOT_FOUND', 'Categoría no encontrada.');
    }
    return ok({ ok: true, deletedId: String(categoryId) });
  } catch {
    return fail('DATABASE_ERROR', 'No se pudo eliminar la categoría.');
  }
}

export async function createDishAction(
  input: CreateDishInput,
): Promise<ActionResult<Dish>> {
  const auth = await requireRole(['owner', 'admin']);
  if (!auth.ok) {
    return auth;
  }

  const validation = validateCreateDishInput(input);
  if (!validation.valid) {
    return fail('VALIDATION_ERROR', validation.message, validation.fieldErrors);
  }

  try {
    const meta = await findCategoryOwnerMeta(validation.data.categoryId);
    if (!meta) {
      return fail('NOT_FOUND', 'La categoría seleccionada no existe.');
    }
    if (auth.data.role !== 'admin' && meta.ownerId !== auth.data.id) {
      return fail(
        'FORBIDDEN',
        'No tienes permiso para agregar platillos en esta categoría.',
      );
    }

    const created = await createDish(validation.data, {
      actorId: auth.data.id,
      actorRole: auth.data.role,
    });
    return ok(created);
  } catch {
    return fail('DATABASE_ERROR', 'No se pudo crear el platillo.');
  }
}

export async function updateDishAction(
  input: UpdateDishInput,
): Promise<ActionResult<Dish>> {
  const auth = await requireRole(['owner', 'admin']);
  if (!auth.ok) {
    return auth;
  }

  const validation = validateUpdateDishInput(input);
  if (!validation.valid) {
    return fail('VALIDATION_ERROR', validation.message, validation.fieldErrors);
  }

  try {
    const meta = await findDishOwnerMeta(validation.data.dishId);
    if (!meta) {
      return fail('NOT_FOUND', 'Platillo no encontrado.');
    }
    if (auth.data.role !== 'admin' && meta.ownerId !== auth.data.id) {
      return fail('FORBIDDEN', 'No tienes permiso para editar este platillo.');
    }

    const updated = await updateDish(validation.data, {
      actorId: auth.data.id,
      actorRole: auth.data.role,
    });
    if (!updated) {
      return fail('NOT_FOUND', 'Platillo no encontrado.');
    }
    return ok(updated);
  } catch {
    return fail('DATABASE_ERROR', 'No se pudo actualizar el platillo.');
  }
}

export async function toggleDishAvailabilityAction(
  dishId: string,
  isAvailable: boolean,
): Promise<ActionResult<Dish>> {
  const auth = await requireRole(['owner', 'admin']);
  if (!auth.ok) {
    return auth;
  }

  const id = dishId.trim();
  if (id.length < 4) {
    return fail('VALIDATION_ERROR', 'Identificador de platillo inválido.');
  }

  try {
    const meta = await findDishOwnerMeta(id);
    if (!meta) {
      return fail('NOT_FOUND', 'Platillo no encontrado.');
    }
    if (auth.data.role !== 'admin' && meta.ownerId !== auth.data.id) {
      return fail('FORBIDDEN', 'No tienes permiso para modificar este platillo.');
    }

    const updated = await updateDish(
      { dishId: id, isAvailable: Boolean(isAvailable) },
      {
        actorId: auth.data.id,
        actorRole: auth.data.role,
      },
    );
    if (!updated) {
      return fail('NOT_FOUND', 'Platillo no encontrado.');
    }
    return ok(updated);
  } catch {
    return fail('DATABASE_ERROR', 'No se pudo cambiar la disponibilidad del platillo.');
  }
}

export async function deleteDishAction(
  dishId: string,
): Promise<ActionResult<DeleteResult>> {
  const auth = await requireRole(['owner', 'admin']);
  if (!auth.ok) {
    return auth;
  }

  const id = dishId.trim();
  if (id.length < 4) {
    return fail('VALIDATION_ERROR', 'Identificador de platillo inválido.');
  }

  try {
    const meta = await findDishOwnerMeta(id);
    if (!meta) {
      return fail('NOT_FOUND', 'Platillo no encontrado.');
    }
    if (auth.data.role !== 'admin' && meta.ownerId !== auth.data.id) {
      return fail('FORBIDDEN', 'No tienes permiso para eliminar este platillo.');
    }

    const deleted = await deleteDish(id, {
      actorId: auth.data.id,
      actorRole: auth.data.role,
    });
    if (!deleted) {
      return fail('NOT_FOUND', 'Platillo no encontrado.');
    }
    return ok({ ok: true, deletedId: id });
  } catch {
    return fail('DATABASE_ERROR', 'No se pudo eliminar el platillo.');
  }
}

export async function getAdminPendingReviewAction(): Promise<
  ActionResult<ReviewRestaurant[]>
> {
  const auth = await requireRole(['admin']);
  if (!auth.ok) {
    return auth;
  }

  try {
    const pending = await listPendingReviewRestaurants();
    return ok(pending);
  } catch {
    return fail('DATABASE_ERROR', 'No se pudo cargar la cola de revisión.');
  }
}

export async function submitAuditDecisionAction(
  input: AuditDecisionInput,
): Promise<ActionResult<{ decision: RestaurantAuditDecision }>> {
  const auth = await requireRole(['admin']);
  if (!auth.ok) {
    return auth;
  }

  const validation = validateAuditDecisionInput(input);
  if (!validation.valid) {
    return fail('VALIDATION_ERROR', validation.message, validation.fieldErrors);
  }

  try {
    const result = await applyAuditDecision(validation.data, {
      actorId: auth.data.id,
      actorRole: auth.data.role,
    });
    if (!result) {
      return fail('NOT_FOUND', 'Restaurante no encontrado para auditar.');
    }
    return ok(result);
  } catch {
    return fail('DATABASE_ERROR', 'No se pudo registrar el dictamen de auditoría.');
  }
}
