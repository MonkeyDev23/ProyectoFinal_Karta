'use client';

import { useCallback, useState } from 'react';
import type {
  AnalyticsEventType,
  BusinessHour,
  RegionKey,
  RestaurantAuditDecision,
  RestaurantAuditMissingItem,
  RestaurantStatus,
  UserRole,
} from '@/types/karta';

export const KARTA_COLORS = {
  outerBg: '#0A0B0C',
  bg: '#141517',
  surface: '#1E2023',
  surfaceElevated: '#24262A',
  chip: '#2B2E33',
  border: 'rgba(255, 255, 255, 0.08)',
  accent: '#F96F62',
  accentHover: '#FF8276',
  text: '#F1F2F4',
  muted: '#9499A1',
  success: '#2ECC71',
  warning: '#F5A623',
  blue: '#4DA3FF',
} as const;

export const DAY_NAMES: readonly string[] = [
  'Domingo',
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
  'Sábado',
] as const;

export const DAY_SHORT: readonly string[] = [
  'Dom',
  'Lun',
  'Mar',
  'Mié',
  'Jue',
  'Vie',
  'Sáb',
] as const;

export const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;

export const AUDIT_MISSING_ITEM_LABELS: Record<RestaurantAuditMissingItem, string> = {
  description: 'Descripción del local',
  contact: 'Teléfono o correo de contacto',
  cuisine: 'Tipos de cocina',
  location: 'Ubicación y coordenadas',
  hours: 'Horarios de atención',
  menu: 'Menú y platillos',
  images: 'Imágenes de portada o platillos',
  other: 'Otros detalles',
};

export const REGION_LABELS: Record<RegionKey, string> = {
  TIJUANA: 'Tijuana (Nodo 1)',
  ROSARITO: 'Rosarito (Nodo 2)',
  ENSENADA: 'Ensenada (Nodo 2)',
  OTROS: 'Otros (Nodo 2)',
};

export type StatusTone = 'coral' | 'success' | 'neutral' | 'warning';

export function formatCurrencyMxn(
  value: number | null | undefined,
  options?: { showCurrency?: boolean },
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '—';
  }
  const showCurrency = options?.showCurrency ?? true;
  const isWhole = Math.abs(value - Math.round(value)) < 0.005;
  const formattedNumber = value.toLocaleString('es-MX', {
    minimumFractionDigits: isWhole ? 0 : 2,
    maximumFractionDigits: isWhole ? 0 : 2,
  });
  return showCurrency ? `$${formattedNumber} MXN` : `$${formattedNumber}`;
}

export function formatDistance(meters: number): string {
  if (!Number.isFinite(meters) || meters < 0) {
    return '—';
  }
  if (meters < 1000) {
    return `${Math.round(meters)} m`;
  }
  return `${(meters / 1000).toFixed(1)} km`;
}

export function formatRating(rating: number): string {
  if (!Number.isFinite(rating) || rating < 0) {
    return '0.0';
  }
  return rating.toFixed(1);
}

export function getStatusLabel(status: RestaurantStatus): string {
  switch (status) {
    case 'active':
      return 'Activo';
    case 'pending_review':
      return 'En revisión';
    case 'draft':
      return 'Borrador';
    case 'suspended':
      return 'Suspendido';
  }
}

export function getStatusTone(status: RestaurantStatus): StatusTone {
  switch (status) {
    case 'active':
      return 'success';
    case 'pending_review':
      return 'warning';
    case 'draft':
      return 'neutral';
    case 'suspended':
      return 'coral';
  }
}

export function getRoleLabel(role: UserRole): string {
  switch (role) {
    case 'explorer':
      return 'Explorador';
    case 'owner':
      return 'Dueño';
    case 'admin':
      return 'Administrador';
  }
}

export function getEventLabel(eventType: AnalyticsEventType): string {
  switch (eventType) {
    case 'view_menu':
      return 'Vistas de menú';
    case 'click_navigation':
      return 'Clics en ruta';
    case 'save':
      return 'Guardados';
    case 'view_pin':
      return 'Vistas en mapa';
  }
}

export function getAuditDecisionLabel(decision: RestaurantAuditDecision): string {
  switch (decision) {
    case 'approved':
      return 'Aprobado';
    case 'changes_requested':
      return 'Cambios solicitados';
    case 'rejected':
      return 'Rechazado';
  }
}

export function canManageRestaurants(role: UserRole | null | undefined): boolean {
  return role === 'owner' || role === 'admin';
}

function parseTimeToMinutes(value: string): number | null {
  const parts = value.trim().split(':');
  if (parts.length < 2) return null;
  const hours = Number.parseInt(parts[0], 10);
  const minutes = Number.parseInt(parts[1], 10);
  if (
    !Number.isFinite(hours) ||
    !Number.isFinite(minutes) ||
    hours < 0 ||
    hours > 23 ||
    minutes < 0 ||
    minutes > 59
  ) {
    return null;
  }
  return hours * 60 + minutes;
}

export function isBusinessOpenNow(hours: BusinessHour[], now?: Date): boolean {
  const current = now ?? new Date();
  const today = current.getDay();
  const entry = hours.find((item) => item.dayOfWeek === today);
  if (!entry || entry.isClosed) {
    return false;
  }

  const openMinutes = parseTimeToMinutes(entry.openTime);
  const closeMinutes = parseTimeToMinutes(entry.closeTime);
  if (openMinutes === null || closeMinutes === null) {
    return false;
  }

  const nowMinutes = current.getHours() * 60 + current.getMinutes();
  if (closeMinutes >= openMinutes) {
    return nowMinutes >= openMinutes && nowMinutes <= closeMinutes;
  }
  // Overnight shift (e.g., 18:00 - 02:00)
  return nowMinutes >= openMinutes || nowMinutes <= closeMinutes;
}

export function getTodayHoursLabel(hours: BusinessHour[], now?: Date): string {
  const current = now ?? new Date();
  const today = current.getDay();
  const entry = hours.find((item) => item.dayOfWeek === today);
  if (!entry) {
    return 'Horario no registrado';
  }
  if (entry.isClosed) {
    return 'Cerrado hoy';
  }
  return `${entry.openTime} – ${entry.closeTime}`;
}

export function getInitials(fullName: string): string {
  const tokens = fullName
    .trim()
    .split(/\s+/)
    .filter((segment) => segment.length > 0);
  if (tokens.length === 0) {
    return 'K';
  }
  if (tokens.length === 1) {
    return tokens[0].slice(0, 2).toUpperCase();
  }
  return `${tokens[0][0]}${tokens[1][0]}`.toUpperCase();
}

export function createDefaultWeekHours(): BusinessHour[] {
  return DAY_ORDER.map((dayOfWeek) => ({
    dayOfWeek,
    openTime: '09:00',
    closeTime: '22:00',
    isClosed: dayOfWeek === 0,
  }));
}

export interface ModalState<T = null> {
  isOpen: boolean;
  payload: T | null;
  open: (next?: T) => void;
  close: () => void;
}

export function useModalState<T = null>(initial?: T): ModalState<T> {
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [payload, setPayload] = useState<T | null>(initial ?? null);

  const open = useCallback((next?: T) => {
    if (next !== undefined) {
      setPayload(next);
    }
    setIsOpen(true);
  }, []);

  const close = useCallback(() => {
    setIsOpen(false);
  }, []);

  return {
    isOpen,
    payload,
    open,
    close,
  };
}
