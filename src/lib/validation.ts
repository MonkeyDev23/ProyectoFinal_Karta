import {
  ANALYTICS_EVENT_TYPES,
  REGION_KEYS,
  RESTAURANT_AUDIT_DECISIONS,
  RESTAURANT_AUDIT_MISSING_ITEMS,
  USER_ROLES,
  type AnalyticsEventType,
  type AuditDecisionInput,
  type BusinessHour,
  type BusinessHourInput,
  type CreateCategoryInput,
  type CreateDishInput,
  type CreateRestaurantInput,
  type LoginInput,
  type RegionKey,
  type RegisterInput,
  type RestaurantAuditDecision,
  type RestaurantAuditMissingItem,
  type SpiderNodeName,
  type UpdateCategoryInput,
  type UpdateDishInput,
  type UpdateRestaurantInput,
  type UpsertHoursInput,
  type UpsertLocationInput,
  type UserRole,
} from '@/types/karta';

export type ValidationSuccess<T> = {
  valid: true;
  data: T;
};

export type ValidationFailure = {
  valid: false;
  message: string;
  fieldErrors: Record<string, string>;
};

export type ValidationResult<T> = ValidationSuccess<T> | ValidationFailure;

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TIME_HH_MM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

function validResult<T>(data: T): ValidationSuccess<T> {
  return { valid: true, data };
}

function invalidResult(
  message: string,
  fieldErrors: Record<string, string>,
): ValidationFailure {
  return { valid: false, message, fieldErrors };
}

function isSafeImageUrl(value: string): boolean {
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return true;
  }
  return (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('/') ||
    trimmed.startsWith('data:image/')
  );
}

function sanitizePositiveIntIds(ids: number[] | undefined): number[] {
  if (!ids) {
    return [];
  }
  const unique = new Set<number>();
  for (const id of ids) {
    if (Number.isInteger(id) && id > 0) {
      unique.add(id);
    }
  }
  return Array.from(unique);
}

export function isUserRole(value: string | undefined): value is UserRole {
  if (!value) {
    return false;
  }
  return (USER_ROLES as readonly string[]).includes(value);
}

export function isRegionKey(value: string | undefined): value is RegionKey {
  if (!value) {
    return false;
  }
  return (REGION_KEYS as readonly string[]).includes(value);
}

export function isAnalyticsEventType(
  value: string | undefined,
): value is AnalyticsEventType {
  if (!value) {
    return false;
  }
  return (ANALYTICS_EVENT_TYPES as readonly string[]).includes(value);
}

export function isAuditDecision(
  value: string | undefined,
): value is RestaurantAuditDecision {
  if (!value) {
    return false;
  }
  return (RESTAURANT_AUDIT_DECISIONS as readonly string[]).includes(value);
}

export function isAuditMissingItem(
  value: string | undefined,
): value is RestaurantAuditMissingItem {
  if (!value) {
    return false;
  }
  return (RESTAURANT_AUDIT_MISSING_ITEMS as readonly string[]).includes(value);
}

export function isTimeHhMm(value: string): boolean {
  return TIME_HH_MM_REGEX.test(value.trim());
}

export function normalizeTimeHhMm(value: string): string {
  const trimmed = value.trim();
  if (TIME_HH_MM_REGEX.test(trimmed)) {
    return trimmed;
  }
  if (/^([01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(trimmed)) {
    return trimmed.slice(0, 5);
  }
  return '09:00';
}

export function isOpenAt(
  hours: BusinessHour[],
  dayOfWeek: number,
  timeHhMm: string,
): boolean {
  const entry = hours.find((item) => item.dayOfWeek === dayOfWeek);
  if (!entry || entry.isClosed) {
    return false;
  }

  const open = normalizeTimeHhMm(entry.openTime);
  const close = normalizeTimeHhMm(entry.closeTime);
  const current = normalizeTimeHhMm(timeHhMm);

  if (open === close) {
    return true;
  }
  if (open < close) {
    return current >= open && current <= close;
  }
  return current >= open || current <= close;
}

export function getCurrentDayAndTime(): {
  dayOfWeek: number;
  timeHhMm: string;
} {
  const now = new Date();
  try {
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Tijuana',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    const parts = formatter.formatToParts(now);
    const weekdayPart = parts.find((p) => p.type === 'weekday')?.value ?? '';
    const hourPart = parts.find((p) => p.type === 'hour')?.value ?? '12';
    const minutePart = parts.find((p) => p.type === 'minute')?.value ?? '00';

    const dayMap: Record<string, number> = {
      Sun: 0,
      Mon: 1,
      Tue: 2,
      Wed: 3,
      Thu: 4,
      Fri: 5,
      Sat: 6,
    };
    const dayOfWeek = dayMap[weekdayPart] ?? now.getDay();
    const normalizedHour = hourPart === '24' ? '00' : hourPart.padStart(2, '0');
    const normalizedMinute = minutePart.padStart(2, '0');

    return {
      dayOfWeek,
      timeHhMm: `${normalizedHour}:${normalizedMinute}`,
    };
  } catch {
    const hours = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    return {
      dayOfWeek: now.getDay(),
      timeHhMm: `${hours}:${minutes}`,
    };
  }
}

export function haversineMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const earthRadiusMeters = 6_371_000;
  const toRad = (deg: number): number => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(earthRadiusMeters * c);
}

export function resolveSpiderLocationNode(
  regionKey: RegionKey,
): SpiderNodeName {
  if (regionKey === 'TIJUANA') {
    return 'srv_loc_tijuana';
  }
  return 'srv_loc_rosarito';
}

export function validateLoginInput(
  input: LoginInput,
): ValidationResult<LoginInput> {
  const fieldErrors: Record<string, string> = {};
  const email = input.email.trim().toLowerCase();
  const password = input.password;

  if (!EMAIL_REGEX.test(email)) {
    fieldErrors.email = 'Ingresa un correo electrónico válido.';
  }
  if (password.length < 6) {
    fieldErrors.password = 'La contraseña debe tener al menos 6 caracteres.';
  }

  if (Object.keys(fieldErrors).length > 0) {
    return invalidResult('Revisa tus credenciales de acceso.', fieldErrors);
  }

  return validResult({ email, password });
}

export function validateRegisterInput(
  input: RegisterInput,
): ValidationResult<RegisterInput> {
  const fieldErrors: Record<string, string> = {};
  const fullName = input.fullName.trim();
  const email = input.email.trim().toLowerCase();
  const password = input.password;
  const role = input.role;

  if (fullName.length < 2 || fullName.length > 100) {
    fieldErrors.fullName = 'El nombre debe tener entre 2 y 100 caracteres.';
  }
  if (!EMAIL_REGEX.test(email)) {
    fieldErrors.email = 'Ingresa un correo electrónico válido.';
  }
  if (password.length < 6 || password.length > 100) {
    fieldErrors.password = 'La contraseña debe tener entre 6 y 100 caracteres.';
  }
  if (role !== 'explorer' && role !== 'owner') {
    fieldErrors.role = 'El rol debe ser explorador o propietario.';
  }

  if (Object.keys(fieldErrors).length > 0) {
    return invalidResult('Corrige los campos del registro.', fieldErrors);
  }

  return validResult({ fullName, email, password, role });
}

export function validateCreateRestaurantInput(
  input: CreateRestaurantInput,
): ValidationResult<CreateRestaurantInput> {
  const fieldErrors: Record<string, string> = {};
  const name = input.name.trim();
  const description = input.description?.trim() ?? '';
  const phone = input.phone?.trim() ?? '';
  const email = input.email?.trim().toLowerCase() ?? '';
  const coverImageUrl =
    input.coverImageUrl === undefined || input.coverImageUrl === null
      ? null
      : input.coverImageUrl.trim() || null;

  if (name.length < 2 || name.length > 150) {
    fieldErrors.name = 'El nombre del restaurante debe tener entre 2 y 150 caracteres.';
  }
  if (description.length > 1000) {
    fieldErrors.description = 'La descripción no puede superar 1000 caracteres.';
  }
  if (phone.length > 25) {
    fieldErrors.phone = 'El teléfono no puede superar 25 caracteres.';
  }
  if (email.length > 0 && !EMAIL_REGEX.test(email)) {
    fieldErrors.email = 'El correo de contacto no es válido.';
  }
  if (coverImageUrl && !isSafeImageUrl(coverImageUrl)) {
    fieldErrors.coverImageUrl = 'La URL de portada debe iniciar con http(s):// o /.';
  }

  if (Object.keys(fieldErrors).length > 0) {
    return invalidResult('Datos de restaurante inválidos.', fieldErrors);
  }

  return validResult({
    name,
    description: description.length > 0 ? description : undefined,
    coverImageUrl,
    phone: phone.length > 0 ? phone : undefined,
    email: email.length > 0 ? email : undefined,
    cuisineIds: sanitizePositiveIntIds(input.cuisineIds),
  });
}

export function validateUpdateRestaurantInput(
  input: UpdateRestaurantInput,
): ValidationResult<UpdateRestaurantInput> {
  const fieldErrors: Record<string, string> = {};
  const id = input.id.trim();

  if (id.length < 4) {
    fieldErrors.id = 'Identificador de restaurante inválido.';
  }

  const next: UpdateRestaurantInput = { id };

  if (input.name !== undefined) {
    const trimmedName = input.name.trim();
    if (trimmedName.length < 2 || trimmedName.length > 150) {
      fieldErrors.name = 'El nombre debe tener entre 2 y 150 caracteres.';
    } else {
      next.name = trimmedName;
    }
  }

  if (input.description !== undefined) {
    const trimmedDesc = input.description === null ? null : input.description.trim();
    if (trimmedDesc !== null && trimmedDesc.length > 1000) {
      fieldErrors.description = 'La descripción no puede superar 1000 caracteres.';
    } else {
      next.description = trimmedDesc && trimmedDesc.length > 0 ? trimmedDesc : null;
    }
  }

  if (input.coverImageUrl !== undefined) {
    const trimmedUrl =
      input.coverImageUrl === null ? null : input.coverImageUrl.trim();
    if (trimmedUrl && !isSafeImageUrl(trimmedUrl)) {
      fieldErrors.coverImageUrl = 'La URL de portada no es válida.';
    } else {
      next.coverImageUrl = trimmedUrl && trimmedUrl.length > 0 ? trimmedUrl : null;
    }
  }

  if (input.phone !== undefined) {
    const trimmedPhone = input.phone === null ? null : input.phone.trim();
    if (trimmedPhone !== null && trimmedPhone.length > 25) {
      fieldErrors.phone = 'El teléfono no puede superar 25 caracteres.';
    } else {
      next.phone = trimmedPhone && trimmedPhone.length > 0 ? trimmedPhone : null;
    }
  }

  if (input.email !== undefined) {
    const trimmedEmail =
      input.email === null ? null : input.email.trim().toLowerCase();
    if (trimmedEmail && !EMAIL_REGEX.test(trimmedEmail)) {
      fieldErrors.email = 'El correo de contacto no es válido.';
    } else {
      next.email = trimmedEmail && trimmedEmail.length > 0 ? trimmedEmail : null;
    }
  }

  if (input.cuisineIds !== undefined) {
    next.cuisineIds = sanitizePositiveIntIds(input.cuisineIds);
  }

  if (Object.keys(fieldErrors).length > 0) {
    return invalidResult('Revisa los datos a actualizar.', fieldErrors);
  }

  return validResult(next);
}

export function validateUpsertLocationInput(
  input: UpsertLocationInput,
): ValidationResult<UpsertLocationInput> {
  const fieldErrors: Record<string, string> = {};
  const restaurantId = input.restaurantId.trim();
  const addressLine = input.addressLine.trim();

  if (restaurantId.length < 4) {
    fieldErrors.restaurantId = 'Identificador de restaurante inválido.';
  }
  if (!isRegionKey(input.regionKey)) {
    fieldErrors.regionKey = 'Selecciona una región válida de Baja California.';
  }
  if (addressLine.length < 4 || addressLine.length > 255) {
    fieldErrors.addressLine = 'La dirección debe tener entre 4 y 255 caracteres.';
  }
  if (
    !Number.isFinite(input.latitude) ||
    input.latitude < -90 ||
    input.latitude > 90
  ) {
    fieldErrors.latitude = 'La latitud debe estar entre -90 y 90.';
  }
  if (
    !Number.isFinite(input.longitude) ||
    input.longitude < -180 ||
    input.longitude > 180
  ) {
    fieldErrors.longitude = 'La longitud debe estar entre -180 y 180.';
  }

  const neighborhood = input.neighborhood?.trim() ?? '';
  const zipCode = input.zipCode?.trim() ?? '';
  const city = input.city?.trim() ?? '';
  const state = input.state?.trim() ?? '';

  if (zipCode.length > 10) {
    fieldErrors.zipCode = 'El código postal no puede superar 10 caracteres.';
  }

  if (Object.keys(fieldErrors).length > 0) {
    return invalidResult('Datos de ubicación inválidos.', fieldErrors);
  }

  return validResult({
    restaurantId,
    regionKey: input.regionKey,
    addressLine,
    neighborhood: neighborhood.length > 0 ? neighborhood : undefined,
    zipCode: zipCode.length > 0 ? zipCode : undefined,
    city: city.length > 0 ? city : undefined,
    state: state.length > 0 ? state : undefined,
    latitude: Number(input.latitude.toFixed(8)),
    longitude: Number(input.longitude.toFixed(8)),
  });
}

export function validateUpsertHoursInput(
  input: UpsertHoursInput,
): ValidationResult<UpsertHoursInput> {
  const fieldErrors: Record<string, string> = {};
  const restaurantId = input.restaurantId.trim();

  if (restaurantId.length < 4) {
    fieldErrors.restaurantId = 'Identificador de restaurante inválido.';
  }
  if (!Array.isArray(input.hours) || input.hours.length === 0) {
    fieldErrors.hours = 'Debes proporcionar al menos un día de horario.';
  }

  const seenDays = new Set<number>();
  const normalizedHours: BusinessHourInput[] = [];

  for (const item of input.hours) {
    if (!Number.isInteger(item.dayOfWeek) || item.dayOfWeek < 0 || item.dayOfWeek > 6) {
      fieldErrors[`day_${item.dayOfWeek}`] = 'El día de la semana debe estar entre 0 y 6.';
      continue;
    }
    if (seenDays.has(item.dayOfWeek)) {
      fieldErrors[`day_${item.dayOfWeek}`] = 'No se permiten días duplicados.';
      continue;
    }
    seenDays.add(item.dayOfWeek);

    const openTime = normalizeTimeHhMm(item.openTime);
    const closeTime = normalizeTimeHhMm(item.closeTime);

    if (!item.isClosed) {
      if (!isTimeHhMm(openTime)) {
        fieldErrors[`open_${item.dayOfWeek}`] = 'Hora de apertura inválida (HH:MM).';
      }
      if (!isTimeHhMm(closeTime)) {
        fieldErrors[`close_${item.dayOfWeek}`] = 'Hora de cierre inválida (HH:MM).';
      }
    }

    normalizedHours.push({
      dayOfWeek: item.dayOfWeek,
      openTime,
      closeTime,
      isClosed: Boolean(item.isClosed),
    });
  }

  if (Object.keys(fieldErrors).length > 0) {
    return invalidResult('Revisa los horarios ingresados.', fieldErrors);
  }

  normalizedHours.sort((a, b) => a.dayOfWeek - b.dayOfWeek);

  return validResult({
    restaurantId,
    hours: normalizedHours,
  });
}

export function validateCreateCategoryInput(
  input: CreateCategoryInput,
): ValidationResult<CreateCategoryInput> {
  const fieldErrors: Record<string, string> = {};
  const restaurantId = input.restaurantId.trim();
  const name = input.name.trim();
  const displayOrder = input.displayOrder ?? 0;

  if (restaurantId.length < 4) {
    fieldErrors.restaurantId = 'Identificador de restaurante inválido.';
  }
  if (name.length < 2 || name.length > 100) {
    fieldErrors.name = 'El nombre de la categoría debe tener entre 2 y 100 caracteres.';
  }
  if (!Number.isInteger(displayOrder) || displayOrder < 0) {
    fieldErrors.displayOrder = 'El orden debe ser un entero mayor o igual a 0.';
  }

  if (Object.keys(fieldErrors).length > 0) {
    return invalidResult('Datos de categoría inválidos.', fieldErrors);
  }

  return validResult({
    restaurantId,
    name,
    displayOrder,
  });
}

export function validateUpdateCategoryInput(
  input: UpdateCategoryInput,
): ValidationResult<UpdateCategoryInput> {
  const fieldErrors: Record<string, string> = {};
  const name = input.name.trim();

  if (!Number.isInteger(input.categoryId) || input.categoryId <= 0) {
    fieldErrors.categoryId = 'Categoría inválida.';
  }
  if (name.length < 2 || name.length > 100) {
    fieldErrors.name = 'El nombre de la categoría debe tener entre 2 y 100 caracteres.';
  }
  if (
    input.displayOrder !== undefined &&
    (!Number.isInteger(input.displayOrder) || input.displayOrder < 0)
  ) {
    fieldErrors.displayOrder = 'El orden debe ser un entero mayor o igual a 0.';
  }

  if (Object.keys(fieldErrors).length > 0) {
    return invalidResult('Datos de categoría inválidos.', fieldErrors);
  }

  return validResult({
    categoryId: input.categoryId,
    name,
    displayOrder: input.displayOrder,
  });
}

export function validateCreateDishInput(
  input: CreateDishInput,
): ValidationResult<CreateDishInput> {
  const fieldErrors: Record<string, string> = {};
  const name = input.name.trim();
  const description = input.description?.trim() ?? '';
  const currency = (input.currency?.trim().toUpperCase() || 'MXN').slice(0, 5);
  const imageUrl =
    input.imageUrl === undefined || input.imageUrl === null
      ? null
      : input.imageUrl.trim() || null;

  if (!Number.isInteger(input.categoryId) || input.categoryId <= 0) {
    fieldErrors.categoryId = 'Selecciona una categoría válida.';
  }
  if (name.length < 2 || name.length > 150) {
    fieldErrors.name = 'El nombre del platillo debe tener entre 2 y 150 caracteres.';
  }
  if (description.length > 600) {
    fieldErrors.description = 'La descripción no puede superar 600 caracteres.';
  }
  if (!Number.isFinite(input.price) || input.price < 0 || input.price > 999999) {
    fieldErrors.price = 'El precio debe ser un número mayor o igual a 0.';
  }
  if (imageUrl && !isSafeImageUrl(imageUrl)) {
    fieldErrors.imageUrl = 'La URL de la imagen no es válida.';
  }

  if (Object.keys(fieldErrors).length > 0) {
    return invalidResult('Datos del platillo inválidos.', fieldErrors);
  }

  return validResult({
    categoryId: input.categoryId,
    name,
    description: description.length > 0 ? description : undefined,
    price: Number(input.price.toFixed(2)),
    currency,
    imageUrl,
    isAvailable: input.isAvailable ?? true,
    dietaryTagIds: sanitizePositiveIntIds(input.dietaryTagIds),
  });
}

export function validateUpdateDishInput(
  input: UpdateDishInput,
): ValidationResult<UpdateDishInput> {
  const fieldErrors: Record<string, string> = {};
  const dishId = input.dishId.trim();

  if (dishId.length < 4) {
    fieldErrors.dishId = 'Identificador de platillo inválido.';
  }

  const next: UpdateDishInput = { dishId };

  if (input.name !== undefined) {
    const trimmedName = input.name.trim();
    if (trimmedName.length < 2 || trimmedName.length > 150) {
      fieldErrors.name = 'El nombre del platillo debe tener entre 2 y 150 caracteres.';
    } else {
      next.name = trimmedName;
    }
  }

  if (input.description !== undefined) {
    const trimmedDesc = input.description === null ? null : input.description.trim();
    if (trimmedDesc !== null && trimmedDesc.length > 600) {
      fieldErrors.description = 'La descripción no puede superar 600 caracteres.';
    } else {
      next.description = trimmedDesc && trimmedDesc.length > 0 ? trimmedDesc : null;
    }
  }

  if (input.price !== undefined) {
    if (!Number.isFinite(input.price) || input.price < 0 || input.price > 999999) {
      fieldErrors.price = 'El precio debe ser un número mayor o igual a 0.';
    } else {
      next.price = Number(input.price.toFixed(2));
    }
  }

  if (input.currency !== undefined) {
    const trimmedCurrency = input.currency.trim().toUpperCase().slice(0, 5);
    if (trimmedCurrency.length < 2) {
      fieldErrors.currency = 'Moneda inválida.';
    } else {
      next.currency = trimmedCurrency;
    }
  }

  if (input.imageUrl !== undefined) {
    const trimmedUrl = input.imageUrl === null ? null : input.imageUrl.trim();
    if (trimmedUrl && !isSafeImageUrl(trimmedUrl)) {
      fieldErrors.imageUrl = 'La URL de la imagen no es válida.';
    } else {
      next.imageUrl = trimmedUrl && trimmedUrl.length > 0 ? trimmedUrl : null;
    }
  }

  if (input.isAvailable !== undefined) {
    next.isAvailable = Boolean(input.isAvailable);
  }

  if (input.dietaryTagIds !== undefined) {
    next.dietaryTagIds = sanitizePositiveIntIds(input.dietaryTagIds);
  }

  if (Object.keys(fieldErrors).length > 0) {
    return invalidResult('Revisa los cambios del platillo.', fieldErrors);
  }

  return validResult(next);
}

export function validateAuditDecisionInput(
  input: AuditDecisionInput,
): ValidationResult<AuditDecisionInput> {
  const fieldErrors: Record<string, string> = {};
  const restaurantId = input.restaurantId.trim();
  const reason = input.reason.trim();

  if (restaurantId.length < 4) {
    fieldErrors.restaurantId = 'Identificador de restaurante inválido.';
  }
  if (!isAuditDecision(input.decision)) {
    fieldErrors.decision = 'Dictamen de auditoría inválido.';
  }
  if (reason.length < 3 || reason.length > 1000) {
    fieldErrors.reason = 'Escribe un motivo entre 3 y 1000 caracteres.';
  }

  const missingItems: RestaurantAuditMissingItem[] = [];
  if (input.missingItems) {
    for (const item of input.missingItems) {
      if (isAuditMissingItem(item) && !missingItems.includes(item)) {
        missingItems.push(item);
      }
    }
  }

  if (Object.keys(fieldErrors).length > 0) {
    return invalidResult('Revisa los campos del dictamen.', fieldErrors);
  }

  return validResult({
    restaurantId,
    decision: input.decision,
    reason,
    missingItems,
  });
}
