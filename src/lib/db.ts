import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import mysql, {
  type Pool,
  type PoolConnection,
  type ResultSetHeader,
  type RowDataPacket,
} from 'mysql2/promise';
import type {
  AnalyticsEventCount,
  AnalyticsEventType,
  AnalyticsSummary,
  AuditActionType,
  AuditDecisionInput,
  AuditLogEntry,
  BusinessHour,
  CreateCategoryInput,
  CreateDishInput,
  CreateRestaurantInput,
  Cuisine,
  DataSourceMode,
  DietaryTag,
  Dish,
  FavoriteDish,
  FavoritePlace,
  MenuCategory,
  RegionKey,
  RegisterRole,
  Restaurant,
  RestaurantAuditDecision,
  RestaurantAuditMissingItem,
  RestaurantAuditNotice,
  RestaurantLocation,
  RestaurantMenu,
  RestaurantStatus,
  ReviewRestaurant,
  UpdateCategoryInput,
  UpdateDishInput,
  UpdateRestaurantInput,
  UpsertHoursInput,
  UpsertLocationInput,
  User,
  UserRole,
} from '@/types/karta';
import {
  getCurrentDayAndTime,
  isAnalyticsEventType,
  isAuditDecision,
  isAuditMissingItem,
  isOpenAt,
  isRegionKey,
  isUserRole,
  normalizeTimeHhMm,
  resolveSpiderLocationNode,
} from '@/lib/validation';

// ============================================================================
// 1. Strict MySQL RowDataPacket Interfaces
// ============================================================================

interface UserUnifiedRow extends RowDataPacket {
  id: string;
  full_name: string;
  email: string;
  password_hash: string;
  role: string;
  preferred_budget: string | number | null;
  avatar_initials: string;
  created_at: Date | string;
  updated_at: Date | string;
}

interface RestaurantRow extends RowDataPacket {
  id: string;
  owner_id: string | null;
  name: string;
  description: string | null;
  cover_image_url: string | null;
  phone: string | null;
  email: string | null;
  rating: string | number;
  review_count: number;
  status: string;
  created_at: Date | string;
  updated_at: Date | string;
}

interface LocationRow extends RowDataPacket {
  id: number;
  restaurant_id: string;
  region_key: string;
  address_line: string;
  neighborhood: string | null;
  zip_code: string | null;
  city: string | null;
  state: string | null;
  latitude: string | number;
  longitude: string | number;
}

interface BusinessHourRow extends RowDataPacket {
  id: number;
  restaurant_id: string;
  day_of_week: number;
  open_time: string;
  close_time: string;
  is_closed: number | boolean;
}

interface CategoryRow extends RowDataPacket {
  id: number;
  restaurant_id: string;
  name: string;
  display_order: number;
}

interface DishRow extends RowDataPacket {
  id: string;
  category_id: number;
  name: string;
  description: string | null;
  price: string | number;
  currency: string;
  image_url: string | null;
  is_available: number | boolean;
  created_at: Date | string;
}

interface CuisineRow extends RowDataPacket {
  id: number;
  name: string;
  icon_url: string | null;
}

interface RestaurantCuisineRow extends RowDataPacket {
  restaurant_id: string;
  cuisine_id: number;
  cuisine_name: string;
  icon_url: string | null;
}

interface DietaryTagRow extends RowDataPacket {
  id: number;
  name: string;
}

interface DishDietaryTagRow extends RowDataPacket {
  dish_id: string;
  tag_id: number;
  tag_name: string;
}

interface AnalyticsRow extends RowDataPacket {
  event_type: string;
  event_count: number | string;
}

interface AuditNoticeRow extends RowDataPacket {
  id: string;
  owner_id: string;
  restaurant_id: string | null;
  restaurant_name: string;
  decision: string;
  reason: string;
  missing_items: string | string[];
  created_at: Date | string;
}

interface AuditLogRow extends RowDataPacket {
  id: number;
  actor_id: string | null;
  actor_role: string;
  action_type: string;
  table_name: string;
  record_id: string;
  summary: string;
  created_at: Date | string;
}

interface FavoritePlaceRow extends RowDataPacket {
  restaurant_id: string;
  created_at: Date | string;
}

interface FavoriteDishRow extends RowDataPacket {
  dish_id: string;
  created_at: Date | string;
}

interface OwnerRestaurantMetaRow extends RowDataPacket {
  category_id: number;
  restaurant_id: string;
  owner_id: string | null;
}

interface DishOwnerMetaRow extends RowDataPacket {
  dish_id: string;
  category_id: number;
  restaurant_id: string;
  owner_id: string | null;
  dish_name: string;
}

interface SystemVariableRow extends RowDataPacket {
  Variable_name: string;
  Value: string;
}

// ============================================================================
// 2. Internal Store & Repository Types
// ============================================================================

export type CatalogReadSource = 'primary' | 'replica';

type ReplicatedCatalogTable =
  | 'cuisines'
  | 'dietary_tags'
  | 'restaurants'
  | 'business_hours'
  | 'menu_categories'
  | 'dishes'
  | 'restaurant_cuisines'
  | 'dish_dietary_tags';

export class ReplicaUnavailableError extends Error {
  readonly context: string;

  constructor(context: string, causeDetail?: string) {
    super(
      'El nodo réplica del catálogo (karta-replica) no está disponible temporalmente. Intenta de nuevo en unos momentos.',
    );
    this.name = 'ReplicaUnavailableError';
    this.context = context;
    if (causeDetail) {
      console.error(
        `[Karta DB][REPLICA UNAVAILABLE] Fallo en ${context}: ${causeDetail}`,
      );
    }
  }
}

function isReplicaPrimaryFallbackEnabled(): boolean {
  return process.env.KARTA_REPLICA_FALLBACK_MODE?.trim() === 'primary-fallback';
}

function catalogTable(
  table: ReplicatedCatalogTable,
  source: CatalogReadSource,
): string {
  return source === 'replica'
    ? `karta_coord.${table}_replica_spider`
    : `karta_coord.${table}`;
}

export interface UserWithPassword {
  user: User;
  passwordHash: string;
}

export interface AuditActorContext {
  actorId: string | null;
  actorRole: UserRole | 'guest';
}

export interface RecordAuditLogInput {
  actorId: string | null;
  actorRole: UserRole | 'guest';
  actionType: AuditActionType;
  tableName: string;
  recordId: string;
  summary: string;
}

export interface RestaurantForNearby {
  restaurant: Restaurant;
  minPrice: number | null;
  dishPrices: number[];
  dishDietaryTagIds: number[];
  dishNames: string[];
}

export interface CategoryOwnerMeta {
  categoryId: number;
  restaurantId: string;
  ownerId: string | null;
}

export interface DishOwnerMeta {
  dishId: string;
  categoryId: number;
  restaurantId: string;
  ownerId: string | null;
  dishName: string;
}

interface DemoUserAuthRecord {
  id: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  createdAt: string;
  updatedAt: string;
}

interface DemoUserProfileRecord {
  id: string;
  fullName: string;
  preferredBudget: number | null;
  avatarInitials: string;
  updatedAt: string;
}

interface DemoRestaurantRecord {
  id: string;
  ownerId: string | null;
  name: string;
  description: string | null;
  coverImageUrl: string | null;
  phone: string | null;
  email: string | null;
  rating: number;
  reviewCount: number;
  status: RestaurantStatus;
  createdAt: string;
  updatedAt: string;
  cuisineIds: number[];
}

interface DemoLocationRecord {
  id: number;
  restaurantId: string;
  regionKey: RegionKey;
  addressLine: string;
  neighborhood: string | null;
  zipCode: string | null;
  city: string | null;
  state: string | null;
  latitude: number;
  longitude: number;
}

interface DemoBusinessHourRecord {
  id: number;
  restaurantId: string;
  dayOfWeek: number;
  openTime: string;
  closeTime: string;
  isClosed: boolean;
}

interface DemoCategoryRecord {
  id: number;
  restaurantId: string;
  name: string;
  displayOrder: number;
}

interface DemoDishRecord {
  id: string;
  categoryId: number;
  name: string;
  description: string | null;
  price: number;
  currency: string;
  imageUrl: string | null;
  isAvailable: boolean;
  createdAt: string;
  dietaryTagIds: number[];
}

interface DemoFavoritePlaceRecord {
  userId: string;
  restaurantId: string;
  savedAt: string;
}

interface DemoFavoriteDishRecord {
  userId: string;
  dishId: string;
  savedAt: string;
}

interface DemoAnalyticsEventRecord {
  id: number;
  restaurantId: string;
  userId: string | null;
  eventType: AnalyticsEventType;
  createdAt: string;
}

interface KartaDemoStore {
  usersAuth: DemoUserAuthRecord[];
  usersProfile: DemoUserProfileRecord[];
  cuisines: Cuisine[];
  dietaryTags: DietaryTag[];
  restaurants: DemoRestaurantRecord[];
  locations: DemoLocationRecord[];
  businessHours: DemoBusinessHourRecord[];
  categories: DemoCategoryRecord[];
  dishes: DemoDishRecord[];
  favoritePlaces: DemoFavoritePlaceRecord[];
  favoriteDishes: DemoFavoriteDishRecord[];
  analyticsEvents: DemoAnalyticsEventRecord[];
  auditNotices: RestaurantAuditNotice[];
  auditLogs: AuditLogEntry[];
  nextLocationId: number;
  nextHourId: number;
  nextCategoryId: number;
  nextAnalyticsId: number;
  nextAuditLogId: number;
}

interface MysqlPoolState {
  coordPool: Pool | null;
  lastCheckedAt: number;
  isAvailable: boolean;
}

declare global {
  var __kartaDemoStore: KartaDemoStore | undefined;
  var __kartaMysqlState: MysqlPoolState | undefined;
}

// ============================================================================
// 3. Demo Store Seed (Baja California — Tijuana & Rosarito)
// ============================================================================

const SEED_USER_EXPLORER_ID = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const SEED_USER_OWNER_ID = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
const SEED_USER_ADMIN_ID = 'cccccccc-cccc-cccc-cccc-cccccccccccc';

function computeInitials(fullName: string): string {
  const words = fullName
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 0);
  if (words.length === 0) {
    return 'KU';
  }
  if (words.length === 1) {
    return words[0].slice(0, 2).toUpperCase();
  }
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

function createInitialDemoStore(): KartaDemoStore {
  const nowIso = new Date().toISOString();
  const demoPasswordHash = bcrypt.hashSync('karta1234', 8);

  const cuisines: Cuisine[] = [
    { id: 1, name: 'Tacos', iconUrl: 'utensils-taco' },
    { id: 2, name: 'Hamburguesas', iconUrl: 'utensils-burger' },
    { id: 3, name: 'Italiana', iconUrl: 'utensils-pizza' },
    { id: 4, name: 'Japonesa/Sushi', iconUrl: 'utensils-sushi' },
    { id: 5, name: 'Mexicana', iconUrl: 'utensils-chili' },
    { id: 6, name: 'Vegana', iconUrl: 'utensils-leaf' },
    { id: 7, name: 'Mariscos', iconUrl: 'utensils-fish' },
    { id: 8, name: 'Cafetería', iconUrl: 'utensils-coffee' },
  ];

  const dietaryTags: DietaryTag[] = [
    { id: 1, name: 'Vegetariano' },
    { id: 2, name: 'Vegano' },
    { id: 3, name: 'Sin Gluten' },
    { id: 4, name: 'Halal' },
    { id: 5, name: 'Keto' },
  ];

  const usersAuth: DemoUserAuthRecord[] = [
    {
      id: SEED_USER_EXPLORER_ID,
      email: 'ava@karta.app',
      passwordHash: demoPasswordHash,
      role: 'explorer',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: SEED_USER_OWNER_ID,
      email: 'owner@karta.app',
      passwordHash: demoPasswordHash,
      role: 'owner',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: SEED_USER_ADMIN_ID,
      email: 'admin@karta.app',
      passwordHash: demoPasswordHash,
      role: 'admin',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];

  const usersProfile: DemoUserProfileRecord[] = [
    {
      id: SEED_USER_EXPLORER_ID,
      fullName: 'Ava Morales',
      preferredBudget: 280,
      avatarInitials: 'AM',
      updatedAt: nowIso,
    },
    {
      id: SEED_USER_OWNER_ID,
      fullName: 'Dueño Demo',
      preferredBudget: 450,
      avatarInitials: 'DD',
      updatedAt: nowIso,
    },
    {
      id: SEED_USER_ADMIN_ID,
      fullName: 'Admin Karta',
      preferredBudget: null,
      avatarInitials: 'AK',
      updatedAt: nowIso,
    },
  ];

  const restaurants: DemoRestaurantRecord[] = [
    {
      id: '11111111-1111-1111-1111-111111111111',
      ownerId: SEED_USER_OWNER_ID,
      name: 'Tacos El Franc — Zona Río',
      description:
        'Clásicos tacos tijuanenses de carne asada al carbón, adobada en trompo y quesatacos veganos de setas en el corazón de Zona Río.',
      coverImageUrl:
        'https://images.unsplash.com/photo-1551504734-5ee1c4a1479b?auto=format&fit=crop&w=1200&q=80',
      phone: '6646817580',
      email: 'hola@tacoselfranc.mx',
      rating: 4.9,
      reviewCount: 340,
      status: 'active',
      createdAt: nowIso,
      updatedAt: nowIso,
      cuisineIds: [1, 5],
    },
    {
      id: '22222222-2222-2222-2222-222222222222',
      ownerId: SEED_USER_OWNER_ID,
      name: 'Cacho Green & Coffee',
      description:
        'Barra de café de especialidad y cocina basada en plantas con ingredientes orgánicos del Valle de Guadalupe en Colonia Cacho.',
      coverImageUrl:
        'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=1200&q=80',
      phone: '6646842210',
      email: 'hola@cachogreen.mx',
      rating: 4.7,
      reviewCount: 128,
      status: 'active',
      createdAt: nowIso,
      updatedAt: nowIso,
      cuisineIds: [6, 8],
    },
    {
      id: '33333333-3333-3333-3333-333333333333',
      ownerId: SEED_USER_OWNER_ID,
      name: 'Mariscos Puerto Nuevo — Popotla',
      description:
        'Langosta fresca estilo Puerto Nuevo, tacos de pescado estilo Baja y ceviches frente al Pacífico en la costa de Rosarito.',
      coverImageUrl:
        'https://images.unsplash.com/photo-1559339352-11d035aa65de?auto=format&fit=crop&w=1200&q=80',
      phone: '6616141290',
      email: 'reservas@puertonuevopopotla.mx',
      rating: 4.8,
      reviewCount: 215,
      status: 'active',
      createdAt: nowIso,
      updatedAt: nowIso,
      cuisineIds: [7, 5],
    },
    {
      id: '44444444-4444-4444-4444-444444444444',
      ownerId: SEED_USER_OWNER_ID,
      name: 'Pasta & Brasa Rosarito',
      description:
        'Cocina italiana artesanal al horno de leña con mariscos frescos de Baja California y vinos regionales en el centro de Rosarito.',
      coverImageUrl:
        'https://images.unsplash.com/photo-1574071318508-1cdbab80d002?auto=format&fit=crop&w=1200&q=80',
      phone: '6616124870',
      email: 'contacto@pastaybrasa.mx',
      rating: 4.6,
      reviewCount: 89,
      status: 'active',
      createdAt: nowIso,
      updatedAt: nowIso,
      cuisineIds: [3],
    },
    {
      id: '55555555-5555-5555-5555-555555555555',
      ownerId: SEED_USER_OWNER_ID,
      name: 'Baja Ramen House',
      description:
        'Caldos lentos de 16 horas estilo Kyushu con fideos artesanales, chashu braseado y opciones veganas en Blvd. Agua Caliente.',
      coverImageUrl:
        'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?auto=format&fit=crop&w=1200&q=80',
      phone: '6646864415',
      email: 'hola@bajaramen.mx',
      rating: 0,
      reviewCount: 0,
      status: 'pending_review',
      createdAt: nowIso,
      updatedAt: nowIso,
      cuisineIds: [4],
    },
  ];

  const locations: DemoLocationRecord[] = [
    {
      id: 1,
      restaurantId: '11111111-1111-1111-1111-111111111111',
      regionKey: 'TIJUANA',
      addressLine: 'Blvd. General Rodolfo Sánchez Taboada 9257',
      neighborhood: 'Zona Río',
      zipCode: '22010',
      city: 'Tijuana',
      state: 'Baja California',
      latitude: 32.5236,
      longitude: -117.0185,
    },
    {
      id: 2,
      restaurantId: '22222222-2222-2222-2222-222222222222',
      regionKey: 'TIJUANA',
      addressLine: 'Av. Brasil 8920',
      neighborhood: 'Col. Cacho',
      zipCode: '22040',
      city: 'Tijuana',
      state: 'Baja California',
      latitude: 32.5174,
      longitude: -117.0312,
    },
    {
      id: 3,
      restaurantId: '33333333-3333-3333-3333-333333333333',
      regionKey: 'ROSARITO',
      addressLine: 'Carr. Libre Tijuana-Ensenada Km 33',
      neighborhood: 'Popotla',
      zipCode: '22710',
      city: 'Playas de Rosarito',
      state: 'Baja California',
      latitude: 32.2889,
      longitude: -117.0321,
    },
    {
      id: 4,
      restaurantId: '44444444-4444-4444-4444-444444444444',
      regionKey: 'ROSARITO',
      addressLine: 'Blvd. Benito Juárez 2450',
      neighborhood: 'Centro',
      zipCode: '22700',
      city: 'Playas de Rosarito',
      state: 'Baja California',
      latitude: 32.3642,
      longitude: -117.0587,
    },
    {
      id: 5,
      restaurantId: '55555555-5555-5555-5555-555555555555',
      regionKey: 'TIJUANA',
      addressLine: 'Blvd. Agua Caliente 4558',
      neighborhood: 'Col. Aviación',
      zipCode: '22014',
      city: 'Tijuana',
      state: 'Baja California',
      latitude: 32.5149,
      longitude: -117.0112,
    },
  ];

  const businessHours: DemoBusinessHourRecord[] = [];
  let hourId = 1;
  const pushHours = (
    restaurantId: string,
    schedule: Array<{ day: number; open: string; close: string; closed: boolean }>,
  ): void => {
    for (const row of schedule) {
      businessHours.push({
        id: hourId++,
        restaurantId,
        dayOfWeek: row.day,
        openTime: row.open,
        closeTime: row.close,
        isClosed: row.closed,
      });
    }
  };

  pushHours('11111111-1111-1111-1111-111111111111', [
    { day: 0, open: '11:00', close: '23:30', closed: false },
    { day: 1, open: '11:00', close: '23:30', closed: false },
    { day: 2, open: '11:00', close: '23:30', closed: false },
    { day: 3, open: '11:00', close: '23:30', closed: false },
    { day: 4, open: '11:00', close: '23:30', closed: false },
    { day: 5, open: '11:00', close: '23:59', closed: false },
    { day: 6, open: '11:00', close: '23:59', closed: false },
  ]);

  pushHours('22222222-2222-2222-2222-222222222222', [
    { day: 0, open: '08:00', close: '19:00', closed: false },
    { day: 1, open: '07:30', close: '20:00', closed: false },
    { day: 2, open: '07:30', close: '20:00', closed: false },
    { day: 3, open: '07:30', close: '20:00', closed: false },
    { day: 4, open: '07:30', close: '20:00', closed: false },
    { day: 5, open: '07:30', close: '21:00', closed: false },
    { day: 6, open: '08:00', close: '21:00', closed: false },
  ]);

  pushHours('33333333-3333-3333-3333-333333333333', [
    { day: 0, open: '10:00', close: '21:00', closed: false },
    { day: 1, open: '10:00', close: '20:00', closed: false },
    { day: 2, open: '10:00', close: '20:00', closed: true },
    { day: 3, open: '10:00', close: '20:00', closed: false },
    { day: 4, open: '10:00', close: '21:00', closed: false },
    { day: 5, open: '10:00', close: '22:00', closed: false },
    { day: 6, open: '10:00', close: '22:00', closed: false },
  ]);

  pushHours('44444444-4444-4444-4444-444444444444', [
    { day: 0, open: '12:00', close: '22:00', closed: false },
    { day: 1, open: '12:00', close: '22:00', closed: false },
    { day: 2, open: '12:00', close: '22:00', closed: false },
    { day: 3, open: '12:00', close: '22:00', closed: false },
    { day: 4, open: '12:00', close: '22:30', closed: false },
    { day: 5, open: '12:00', close: '23:00', closed: false },
    { day: 6, open: '12:00', close: '23:00', closed: false },
  ]);

  pushHours('55555555-5555-5555-5555-555555555555', [
    { day: 0, open: '12:00', close: '21:30', closed: false },
    { day: 1, open: '12:00', close: '21:30', closed: true },
    { day: 2, open: '12:00', close: '22:00', closed: false },
    { day: 3, open: '12:00', close: '22:00', closed: false },
    { day: 4, open: '12:00', close: '22:00', closed: false },
    { day: 5, open: '12:00', close: '23:00', closed: false },
    { day: 6, open: '12:00', close: '23:00', closed: false },
  ]);

  const categories: DemoCategoryRecord[] = [
    {
      id: 101,
      restaurantId: '11111111-1111-1111-1111-111111111111',
      name: 'Tacos al Carbón y Trompo',
      displayOrder: 1,
    },
    {
      id: 102,
      restaurantId: '22222222-2222-2222-2222-222222222222',
      name: 'Bowls y Barra de Café',
      displayOrder: 1,
    },
    {
      id: 103,
      restaurantId: '33333333-3333-3333-3333-333333333333',
      name: 'Especialidades del Mar',
      displayOrder: 1,
    },
    {
      id: 104,
      restaurantId: '44444444-4444-4444-4444-444444444444',
      name: 'Horno de Leña y Pastas',
      displayOrder: 1,
    },
    {
      id: 105,
      restaurantId: '55555555-5555-5555-5555-555555555555',
      name: 'Ramen y Entradas',
      displayOrder: 1,
    },
  ];

  const dishes: DemoDishRecord[] = [
    {
      id: 'd1111111-1111-1111-1111-111111111101',
      categoryId: 101,
      name: 'Taco de Asada',
      description:
        'Tortilla recién hecha con diezmillo asado al mezquite, guacamole fresco, cilantro y cebolla.',
      price: 38,
      currency: 'MXN',
      imageUrl:
        'https://images.unsplash.com/photo-1599974579688-8dbdd335c77f?auto=format&fit=crop&w=800&q=80',
      isAvailable: true,
      createdAt: nowIso,
      dietaryTagIds: [],
    },
    {
      id: 'd1111111-1111-1111-1111-111111111102',
      categoryId: 101,
      name: 'Taco de Adobada',
      description:
        'Carne marinada en achiote y chiles secos cortada directo del trompo con salsa roja de aguacate.',
      price: 36,
      currency: 'MXN',
      imageUrl:
        'https://images.unsplash.com/photo-1565299585323-38d6b0865b47?auto=format&fit=crop&w=800&q=80',
      isAvailable: true,
      createdAt: nowIso,
      dietaryTagIds: [],
    },
    {
      id: 'd1111111-1111-1111-1111-111111111103',
      categoryId: 101,
      name: 'Quesataco Vegano de Setas',
      description:
        'Setas orgánicas salteadas al ajillo con costra de queso vegetal y salsa macha de cacahuate.',
      price: 42,
      currency: 'MXN',
      imageUrl:
        'https://images.unsplash.com/photo-1615870216519-2f9fa575fa5c?auto=format&fit=crop&w=800&q=80',
      isAvailable: true,
      createdAt: nowIso,
      dietaryTagIds: [1, 2],
    },
    {
      id: 'd2222222-2222-2222-2222-222222222201',
      categoryId: 102,
      name: 'Bowl Baja Quinoa',
      description:
        'Quinoa tricolor, aguacate de Ensenada, camote rostizado, garbanzo crujiente y aderezo tahini-limón.',
      price: 145,
      currency: 'MXN',
      imageUrl:
        'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=800&q=80',
      isAvailable: true,
      createdAt: nowIso,
      dietaryTagIds: [1, 2, 3],
    },
    {
      id: 'd2222222-2222-2222-2222-222222222202',
      categoryId: 102,
      name: 'Cold Brew de Olla',
      description:
        'Extracción en frío por 18 horas con notas de piloncillo, canela y cáscara de naranja.',
      price: 68,
      currency: 'MXN',
      imageUrl:
        'https://images.unsplash.com/photo-1461023058943-07fcbe16d735?auto=format&fit=crop&w=800&q=80',
      isAvailable: true,
      createdAt: nowIso,
      dietaryTagIds: [2],
    },
    {
      id: 'd3333333-3333-3333-3333-333333333301',
      categoryId: 103,
      name: 'Langosta Estilo Puerto Nuevo',
      description:
        'Langosta entera dorada en mantequilla clarificada servida con frijoles refritos, arroz rojo y tortillas de harina.',
      price: 420,
      currency: 'MXN',
      imageUrl:
        'https://images.unsplash.com/photo-1559737558-2f5a35f4523b?auto=format&fit=crop&w=800&q=80',
      isAvailable: true,
      createdAt: nowIso,
      dietaryTagIds: [3, 5],
    },
    {
      id: 'd3333333-3333-3333-3333-333333333302',
      categoryId: 103,
      name: 'Taco de Pescado Estilo Baja',
      description:
        'Filete de pescado capeado crujiente con col rallada, pico de gallo y crema de chipotle.',
      price: 55,
      currency: 'MXN',
      imageUrl:
        'https://images.unsplash.com/photo-1512838243191-e81e8f66f1fd?auto=format&fit=crop&w=800&q=80',
      isAvailable: true,
      createdAt: nowIso,
      dietaryTagIds: [],
    },
    {
      id: 'd3333333-3333-3333-3333-333333333303',
      categoryId: 103,
      name: 'Ceviche de Camarón',
      description:
        'Camarón azul curtido en limón persa con pepino, cebolla morada, chiltepín y láminas de aguacate.',
      price: 165,
      currency: 'MXN',
      imageUrl:
        'https://images.unsplash.com/photo-1535399831218-d5bd36d1a6b3?auto=format&fit=crop&w=800&q=80',
      isAvailable: true,
      createdAt: nowIso,
      dietaryTagIds: [3, 5],
    },
    {
      id: 'd4444444-4444-4444-4444-444444444401',
      categoryId: 104,
      name: 'Pizza Margarita a la Leña',
      description:
        'Masa madre fermentada 48 horas con salsa de tomate San Marzano, mozzarella fior di latte y albahaca fresca.',
      price: 195,
      currency: 'MXN',
      imageUrl:
        'https://images.unsplash.com/photo-1574071318508-1cdbab80d002?auto=format&fit=crop&w=800&q=80',
      isAvailable: true,
      createdAt: nowIso,
      dietaryTagIds: [1],
    },
    {
      id: 'd4444444-4444-4444-4444-444444444402',
      categoryId: 104,
      name: 'Pasta Alfredo con Camarón',
      description:
        'Fettuccine artesanal en salsa cremosa de parmesano reggiano con camarones salteados al vino blanco.',
      price: 235,
      currency: 'MXN',
      imageUrl:
        'https://images.unsplash.com/photo-1645112411341-6c4fd023714a?auto=format&fit=crop&w=800&q=80',
      isAvailable: true,
      createdAt: nowIso,
      dietaryTagIds: [],
    },
    {
      id: 'd5555555-5555-5555-5555-555555555501',
      categoryId: 105,
      name: 'Tonkotsu Ramen Baja',
      description:
        'Caldo cremoso de cerdo, fideos frescos, panceta braseada, huevo ajitama y aceite de ajo negro.',
      price: 185,
      currency: 'MXN',
      imageUrl:
        'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?auto=format&fit=crop&w=800&q=80',
      isAvailable: true,
      createdAt: nowIso,
      dietaryTagIds: [],
    },
    {
      id: 'd5555555-5555-5555-5555-555555555502',
      categoryId: 105,
      name: 'Gyozas de Verdura al Vapor',
      description:
        'Empanadillas japonesas rellenas de col, shiitake y jengibre con salsa ponzu de cítricos.',
      price: 110,
      currency: 'MXN',
      imageUrl:
        'https://images.unsplash.com/photo-1496116218417-1a781b1c416c?auto=format&fit=crop&w=800&q=80',
      isAvailable: true,
      createdAt: nowIso,
      dietaryTagIds: [1, 2],
    },
  ];

  const favoritePlaces: DemoFavoritePlaceRecord[] = [
    {
      userId: SEED_USER_EXPLORER_ID,
      restaurantId: '11111111-1111-1111-1111-111111111111',
      savedAt: nowIso,
    },
    {
      userId: SEED_USER_EXPLORER_ID,
      restaurantId: '33333333-3333-3333-3333-333333333333',
      savedAt: nowIso,
    },
  ];

  const favoriteDishes: DemoFavoriteDishRecord[] = [
    {
      userId: SEED_USER_EXPLORER_ID,
      dishId: 'd1111111-1111-1111-1111-111111111101',
      savedAt: nowIso,
    },
    {
      userId: SEED_USER_EXPLORER_ID,
      dishId: 'd3333333-3333-3333-3333-333333333301',
      savedAt: nowIso,
    },
  ];

  const analyticsEvents: DemoAnalyticsEventRecord[] = [
    { id: 1, restaurantId: '11111111-1111-1111-1111-111111111111', userId: SEED_USER_EXPLORER_ID, eventType: 'view_pin', createdAt: nowIso },
    { id: 2, restaurantId: '11111111-1111-1111-1111-111111111111', userId: null, eventType: 'view_pin', createdAt: nowIso },
    { id: 3, restaurantId: '11111111-1111-1111-1111-111111111111', userId: SEED_USER_EXPLORER_ID, eventType: 'view_menu', createdAt: nowIso },
    { id: 4, restaurantId: '11111111-1111-1111-1111-111111111111', userId: null, eventType: 'view_menu', createdAt: nowIso },
    { id: 5, restaurantId: '11111111-1111-1111-1111-111111111111', userId: SEED_USER_EXPLORER_ID, eventType: 'click_navigation', createdAt: nowIso },
    { id: 6, restaurantId: '11111111-1111-1111-1111-111111111111', userId: SEED_USER_EXPLORER_ID, eventType: 'save', createdAt: nowIso },
    { id: 7, restaurantId: '22222222-2222-2222-2222-222222222222', userId: SEED_USER_EXPLORER_ID, eventType: 'view_pin', createdAt: nowIso },
    { id: 8, restaurantId: '22222222-2222-2222-2222-222222222222', userId: null, eventType: 'view_menu', createdAt: nowIso },
    { id: 9, restaurantId: '22222222-2222-2222-2222-222222222222', userId: null, eventType: 'click_navigation', createdAt: nowIso },
    { id: 10, restaurantId: '33333333-3333-3333-3333-333333333333', userId: SEED_USER_EXPLORER_ID, eventType: 'view_pin', createdAt: nowIso },
    { id: 11, restaurantId: '33333333-3333-3333-3333-333333333333', userId: SEED_USER_EXPLORER_ID, eventType: 'view_menu', createdAt: nowIso },
    { id: 12, restaurantId: '33333333-3333-3333-3333-333333333333', userId: SEED_USER_EXPLORER_ID, eventType: 'save', createdAt: nowIso },
    { id: 13, restaurantId: '44444444-4444-4444-4444-444444444444', userId: null, eventType: 'view_pin', createdAt: nowIso },
    { id: 14, restaurantId: '44444444-4444-4444-4444-444444444444', userId: null, eventType: 'click_navigation', createdAt: nowIso },
  ];

  const auditNotices: RestaurantAuditNotice[] = [
    {
      id: '99999999-9999-9999-9999-999999999901',
      ownerId: SEED_USER_OWNER_ID,
      restaurantId: '11111111-1111-1111-1111-111111111111',
      restaurantName: 'Tacos El Franc — Zona Río',
      decision: 'approved',
      reason: 'Perfil verificado con menú completo, horarios y ubicación en shard srv_loc_tijuana.',
      missingItems: [],
      createdAt: nowIso,
    },
  ];

  const auditLogs: AuditLogEntry[] = [
    {
      id: 1,
      actorId: SEED_USER_ADMIN_ID,
      actorRole: 'admin',
      actionType: 'DDL_CONFIG',
      tableName: 'karta_coord.*',
      recordId: '1',
      summary: '[DDL] Inicialización de arquitectura SPIDER (2 verticales + 4 horizontales + 1 réplica)',
      createdAt: nowIso,
    },
    {
      id: 2,
      actorId: SEED_USER_ADMIN_ID,
      actorRole: 'admin',
      actionType: 'INSERT',
      tableName: 'restaurant_audit_notices',
      recordId: '99999999-9999-9999-9999-999999999901',
      summary: 'Dictamen approved para Tacos El Franc — Zona Río',
      createdAt: nowIso,
    },
  ];

  return {
    usersAuth,
    usersProfile,
    cuisines,
    dietaryTags,
    restaurants,
    locations,
    businessHours,
    categories,
    dishes,
    favoritePlaces,
    favoriteDishes,
    analyticsEvents,
    auditNotices,
    auditLogs,
    nextLocationId: 6,
    nextHourId: hourId,
    nextCategoryId: 106,
    nextAnalyticsId: 15,
    nextAuditLogId: 3,
  };
}

function getDemoStore(): KartaDemoStore {
  if (!globalThis.__kartaDemoStore) {
    globalThis.__kartaDemoStore = createInitialDemoStore();
  }
  return globalThis.__kartaDemoStore;
}

// ============================================================================
// 4. MySQL SPIDER Pool Management & Automatic Health Check
// ============================================================================

const HEALTH_CACHE_TTL_MS = 30_000;

function getMysqlState(): MysqlPoolState {
  if (!globalThis.__kartaMysqlState) {
    globalThis.__kartaMysqlState = {
      coordPool: null,
      lastCheckedAt: 0,
      isAvailable: false,
    };
  }
  return globalThis.__kartaMysqlState;
}

function createMysqlPoolFromUrl(connectionUri: string): Pool {
  return mysql.createPool({
    uri: connectionUri,
    charset: 'utf8mb4',
    connectTimeout: 2000,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
  });
}

function getCoordPool(): Pool | null {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    return null;
  }
  const state = getMysqlState();
  if (!state.coordPool) {
    state.coordPool = createMysqlPoolFromUrl(databaseUrl);
  }
  return state.coordPool;
}

async function ensureSpiderSameServerLink(pool: Pool): Promise<void> {
  try {
    const [rows] = await pool.query<SystemVariableRow[]>(
      `SHOW VARIABLES LIKE 'spider_same_server_link'`,
    );
    const current = rows[0]?.Value?.toUpperCase();
    if (current && current !== 'ON' && current !== '1') {
      await pool.query('SET GLOBAL spider_same_server_link = 1');
    }
  } catch {
    // Ignore when connected with a non-privileged RBAC user or multi-host SPIDER
  }
}

async function isMysqlActive(): Promise<boolean> {
  const pool = getCoordPool();
  if (!pool) {
    return false;
  }
  const state = getMysqlState();
  const now = Date.now();
  if (now - state.lastCheckedAt < HEALTH_CACHE_TTL_MS) {
    return state.isAvailable;
  }
  try {
    await pool.query('SELECT 1');
    await ensureSpiderSameServerLink(pool);
    state.isAvailable = true;
    state.lastCheckedAt = now;
    return true;
  } catch (err) {
    console.error(
      '[Karta DB] Health check failed, falling back to demo-memory:',
      err instanceof Error ? err.message : String(err),
    );
    state.isAvailable = false;
    state.lastCheckedAt = now;
    return false;
  }
}

function markMysqlOffline(context?: string, err?: Error | string): void {
  if (context) {
    const detail = err instanceof Error ? err.message : err;
    console.error(
      `[Karta DB] Query failed in ${context}, falling back to demo-memory${detail ? `: ${detail}` : ''}`,
    );
  }
  const state = getMysqlState();
  state.isAvailable = false;
  state.lastCheckedAt = Date.now();
}

export async function getDataSourceMode(): Promise<DataSourceMode> {
  const active = await isMysqlActive();
  return active ? 'mysql-spider' : 'demo-memory';
}

async function withActorConnection<T>(
  actor: AuditActorContext,
  work: (conn: PoolConnection) => Promise<T>,
): Promise<T> {
  const pool = getCoordPool();
  if (!pool) {
    throw new Error('Coord pool unavailable');
  }
  const conn = await pool.getConnection();
  try {
    await conn.query('SET @karta_actor_id = ?, @karta_actor_role = ?', [
      actor.actorId,
      actor.actorRole,
    ]);
    return await work(conn);
  } finally {
    conn.release();
  }
}

// ============================================================================
// 5. Row Mappers & Demo Entity Builders
// ============================================================================

function toIsoString(value: Date | string): string {
  if (value instanceof Date) {
    return value.toISOString();
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return new Date().toISOString();
  }
  return parsed.toISOString();
}

function toNumber(value: string | number): number {
  return typeof value === 'number' ? value : Number(value);
}

function toBoolean(value: number | boolean): boolean {
  return typeof value === 'boolean' ? value : value !== 0;
}

function toRegionKey(value: string): RegionKey {
  return isRegionKey(value) ? value : 'OTROS';
}

function toRestaurantStatus(value: string): RestaurantStatus {
  if (
    value === 'draft' ||
    value === 'pending_review' ||
    value === 'active' ||
    value === 'suspended'
  ) {
    return value;
  }
  return 'draft';
}

function toAuditActionType(value: string): AuditActionType {
  if (
    value === 'INSERT' ||
    value === 'UPDATE' ||
    value === 'DELETE' ||
    value === 'LOGIN' ||
    value === 'REGISTER' ||
    value === 'ROLE_SWITCH' ||
    value === 'DDL_CONFIG'
  ) {
    return value;
  }
  return 'UPDATE';
}

function parseMissingItems(
  raw: string | string[],
): RestaurantAuditMissingItem[] {
  const list: string[] = [];
  if (Array.isArray(raw)) {
    for (const entry of raw) {
      if (typeof entry === 'string') {
        list.push(entry);
      }
    }
  } else if (typeof raw === 'string' && raw.trim().length > 0) {
    try {
      const parsed: string[] | null = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        for (const entry of parsed) {
          if (typeof entry === 'string') {
            list.push(entry);
          }
        }
      }
    } catch {
      return [];
    }
  }

  const valid: RestaurantAuditMissingItem[] = [];
  for (const item of list) {
    if (isAuditMissingItem(item) && !valid.includes(item)) {
      valid.push(item);
    }
  }
  return valid;
}

function mapUserRow(row: UserUnifiedRow): UserWithPassword {
  const role: UserRole = isUserRole(row.role) ? row.role : 'explorer';
  return {
    user: {
      id: row.id,
      fullName: row.full_name,
      email: row.email,
      role,
      preferredBudget:
        row.preferred_budget === null ? null : toNumber(row.preferred_budget),
      createdAt: toIsoString(row.created_at),
      updatedAt: toIsoString(row.updated_at),
    },
    passwordHash: row.password_hash,
  };
}

function mapLocationRow(row: LocationRow): RestaurantLocation {
  const regionKey = toRegionKey(row.region_key);
  return {
    id: row.id,
    restaurantId: row.restaurant_id,
    regionKey,
    addressLine: row.address_line,
    neighborhood: row.neighborhood,
    zipCode: row.zip_code,
    city: row.city,
    state: row.state,
    latitude: toNumber(row.latitude),
    longitude: toNumber(row.longitude),
    spiderNode: resolveSpiderLocationNode(regionKey),
  };
}

function mapBusinessHourRow(row: BusinessHourRow): BusinessHour {
  return {
    id: row.id,
    dayOfWeek: row.day_of_week,
    openTime: normalizeTimeHhMm(row.open_time),
    closeTime: normalizeTimeHhMm(row.close_time),
    isClosed: toBoolean(row.is_closed),
  };
}

function buildDemoUser(
  store: KartaDemoStore,
  auth: DemoUserAuthRecord,
): UserWithPassword {
  const profile = store.usersProfile.find((item) => item.id === auth.id);
  const fullName = profile?.fullName ?? auth.email.split('@')[0];
  const updatedAt =
    profile && profile.updatedAt > auth.updatedAt
      ? profile.updatedAt
      : auth.updatedAt;
  return {
    user: {
      id: auth.id,
      fullName,
      email: auth.email,
      role: auth.role,
      preferredBudget: profile?.preferredBudget ?? null,
      createdAt: auth.createdAt,
      updatedAt,
    },
    passwordHash: auth.passwordHash,
  };
}

function buildDemoRestaurant(
  store: KartaDemoStore,
  record: DemoRestaurantRecord,
): Restaurant {
  const loc = store.locations.find((item) => item.restaurantId === record.id);
  const hours: BusinessHour[] = store.businessHours
    .filter((item) => item.restaurantId === record.id)
    .sort((a, b) => a.dayOfWeek - b.dayOfWeek)
    .map((item) => ({
      id: item.id,
      dayOfWeek: item.dayOfWeek,
      openTime: item.openTime,
      closeTime: item.closeTime,
      isClosed: item.isClosed,
    }));

  const cuisines: Cuisine[] = store.cuisines.filter((c) =>
    record.cuisineIds.includes(c.id),
  );

  const { dayOfWeek, timeHhMm } = getCurrentDayAndTime();
  const isOpen = isOpenAt(hours, dayOfWeek, timeHhMm);

  return {
    id: record.id,
    ownerId: record.ownerId,
    name: record.name,
    description: record.description,
    coverImageUrl: record.coverImageUrl,
    phone: record.phone,
    email: record.email,
    rating: record.rating,
    reviewCount: record.reviewCount,
    status: record.status,
    isOpen,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    location: loc
      ? {
          id: loc.id,
          restaurantId: loc.restaurantId,
          regionKey: loc.regionKey,
          addressLine: loc.addressLine,
          neighborhood: loc.neighborhood,
          zipCode: loc.zipCode,
          city: loc.city,
          state: loc.state,
          latitude: loc.latitude,
          longitude: loc.longitude,
          spiderNode: resolveSpiderLocationNode(loc.regionKey),
        }
      : null,
    businessHours: hours,
    cuisines,
  };
}

function buildDemoDish(store: KartaDemoStore, record: DemoDishRecord): Dish {
  const tags = store.dietaryTags.filter((tag) =>
    record.dietaryTagIds.includes(tag.id),
  );
  return {
    id: record.id,
    categoryId: record.categoryId,
    name: record.name,
    description: record.description,
    price: record.price,
    currency: record.currency,
    imageUrl: record.imageUrl,
    isAvailable: record.isAvailable,
    createdAt: record.createdAt,
    dietaryTags: tags,
  };
}

async function hydrateMysqlRestaurants(
  pool: Pool,
  rows: RestaurantRow[],
  regionFilter?: RegionKey | null,
  readSource: CatalogReadSource = 'primary',
): Promise<Restaurant[]> {
  if (rows.length === 0) {
    return [];
  }
  const ids = rows.map((row) => row.id);
  const placeholders = ids.map(() => '?').join(',');

  const [locationRows] = regionFilter
    ? await pool.query<LocationRow[]>(
        `SELECT id, restaurant_id, region_key, address_line, neighborhood, zip_code, city, state, latitude, longitude
         FROM karta_coord.locations
         WHERE region_key = ? AND restaurant_id IN (${placeholders})`,
        [regionFilter, ...ids],
      )
    : await pool.query<LocationRow[]>(
        `SELECT id, restaurant_id, region_key, address_line, neighborhood, zip_code, city, state, latitude, longitude
         FROM karta_coord.locations
         WHERE restaurant_id IN (${placeholders})`,
        ids,
      );

  const hoursTable = catalogTable('business_hours', readSource);
  const restCuisinesTable = catalogTable('restaurant_cuisines', readSource);
  const cuisinesTable = catalogTable('cuisines', readSource);

  const [hourRows] = await pool.query<BusinessHourRow[]>(
    `SELECT id, restaurant_id, day_of_week, open_time, close_time, is_closed
     FROM ${hoursTable}
     WHERE restaurant_id IN (${placeholders})
     ORDER BY day_of_week ASC`,
    ids,
  );

  const [cuisineRows] = await pool.query<RestaurantCuisineRow[]>(
    `SELECT rc.restaurant_id, c.id AS cuisine_id, c.name AS cuisine_name, c.icon_url
     FROM ${restCuisinesTable} rc
     INNER JOIN ${cuisinesTable} c ON c.id = rc.cuisine_id
     WHERE rc.restaurant_id IN (${placeholders})
     ORDER BY c.name ASC`,
    ids,
  );

  const locMap = new Map<string, RestaurantLocation>();
  for (const loc of locationRows) {
    locMap.set(loc.restaurant_id, mapLocationRow(loc));
  }

  const hoursMap = new Map<string, BusinessHour[]>();
  for (const h of hourRows) {
    const existing = hoursMap.get(h.restaurant_id) ?? [];
    existing.push(mapBusinessHourRow(h));
    hoursMap.set(h.restaurant_id, existing);
  }

  const cuisinesMap = new Map<string, Cuisine[]>();
  for (const rc of cuisineRows) {
    const existing = cuisinesMap.get(rc.restaurant_id) ?? [];
    existing.push({
      id: rc.cuisine_id,
      name: rc.cuisine_name,
      iconUrl: rc.icon_url,
    });
    cuisinesMap.set(rc.restaurant_id, existing);
  }

  const { dayOfWeek, timeHhMm } = getCurrentDayAndTime();

  return rows.map((row) => {
    const hours = hoursMap.get(row.id) ?? [];
    return {
      id: row.id,
      ownerId: row.owner_id,
      name: row.name,
      description: row.description,
      coverImageUrl: row.cover_image_url,
      phone: row.phone,
      email: row.email,
      rating: toNumber(row.rating),
      reviewCount: row.review_count,
      status: toRestaurantStatus(row.status),
      isOpen: isOpenAt(hours, dayOfWeek, timeHhMm),
      createdAt: toIsoString(row.created_at),
      updatedAt: toIsoString(row.updated_at),
      location: locMap.get(row.id) ?? null,
      businessHours: hours,
      cuisines: cuisinesMap.get(row.id) ?? [],
    };
  });
}

// ============================================================================
// 6. Audit Log Operations
// ============================================================================

export async function recordAuditLog(
  input: RecordAuditLogInput,
): Promise<void> {
  if (await isMysqlActive()) {
    const pool = getCoordPool();
    if (pool) {
      try {
        await pool.execute<ResultSetHeader>(
          `INSERT INTO audit_logs (actor_id, actor_role, action_type, table_name, record_id, summary)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [
            input.actorId,
            input.actorRole,
            input.actionType,
            input.tableName,
            input.recordId,
            input.summary.slice(0, 255),
          ],
        );
        return;
      } catch {
        markMysqlOffline();
      }
    }
  }

  const store = getDemoStore();
  store.auditLogs.unshift({
    id: store.nextAuditLogId++,
    actorId: input.actorId,
    actorRole: input.actorRole,
    actionType: input.actionType,
    tableName: input.tableName,
    recordId: input.recordId,
    summary: input.summary.slice(0, 255),
    createdAt: new Date().toISOString(),
  });
  if (store.auditLogs.length > 200) {
    store.auditLogs.length = 200;
  }
}

export async function getRecentAuditLogs(
  limit: number,
): Promise<AuditLogEntry[]> {
  const safeLimit = Math.min(Math.max(Math.trunc(limit), 1), 100);
  if (await isMysqlActive()) {
    const pool = getCoordPool();
    if (pool) {
      try {
        const [rows] = await pool.query<AuditLogRow[]>(
          `SELECT id, actor_id, actor_role, action_type, table_name, record_id, summary, created_at
           FROM audit_logs
           ORDER BY id DESC
           LIMIT ?`,
          [safeLimit],
        );
        return rows.map((row) => ({
          id: row.id,
          actorId: row.actor_id,
          actorRole: isUserRole(row.actor_role) ? row.actor_role : 'guest',
          actionType: toAuditActionType(row.action_type),
          tableName: row.table_name,
          recordId: row.record_id,
          summary: row.summary,
          createdAt: toIsoString(row.created_at),
        }));
      } catch {
        markMysqlOffline();
      }
    }
  }

  const store = getDemoStore();
  return store.auditLogs.slice(0, safeLimit);
}

// ============================================================================
// 7. Auth & Vertical Fragmentation Operations
// ============================================================================

export async function findUserById(
  userId: string,
): Promise<UserWithPassword | null> {
  if (await isMysqlActive()) {
    const pool = getCoordPool();
    if (pool) {
      try {
        const [rows] = await pool.query<UserUnifiedRow[]>(
          `SELECT id, full_name, email, password_hash, role, preferred_budget, avatar_initials, created_at, updated_at
           FROM v_users_unified
           WHERE id = ?
           LIMIT 1`,
          [userId],
        );
        const first = rows[0];
        return first ? mapUserRow(first) : null;
      } catch (err) {
        markMysqlOffline(
          'findUserById',
          err instanceof Error ? err : String(err),
        );
      }
    }
  }

  const store = getDemoStore();
  const auth = store.usersAuth.find((item) => item.id === userId);
  return auth ? buildDemoUser(store, auth) : null;
}

export async function findUserByEmail(
  email: string,
): Promise<UserWithPassword | null> {
  const normalizedEmail = email.trim().toLowerCase();
  if (await isMysqlActive()) {
    const pool = getCoordPool();
    if (pool) {
      try {
        const [rows] = await pool.query<UserUnifiedRow[]>(
          `SELECT id, full_name, email, password_hash, role, preferred_budget, avatar_initials, created_at, updated_at
           FROM v_users_unified
           WHERE LOWER(email) = ?
           LIMIT 1`,
          [normalizedEmail],
        );
        const first = rows[0];
        return first ? mapUserRow(first) : null;
      } catch (err) {
        markMysqlOffline(
          'findUserByEmail',
          err instanceof Error ? err : String(err),
        );
      }
    }
  }

  const store = getDemoStore();
  const auth = store.usersAuth.find(
    (item) => item.email.toLowerCase() === normalizedEmail,
  );
  return auth ? buildDemoUser(store, auth) : null;
}

export async function findSeedUserByRole(
  role: UserRole,
): Promise<UserWithPassword | null> {
  const preferredEmail =
    role === 'explorer'
      ? 'ava@karta.app'
      : role === 'owner'
        ? 'owner@karta.app'
        : 'admin@karta.app';

  const byEmail = await findUserByEmail(preferredEmail);
  if (byEmail && byEmail.user.role === role) {
    return byEmail;
  }

  if (await isMysqlActive()) {
    const pool = getCoordPool();
    if (pool) {
      try {
        const [rows] = await pool.query<UserUnifiedRow[]>(
          `SELECT id, full_name, email, password_hash, role, preferred_budget, avatar_initials, created_at, updated_at
           FROM v_users_unified
           WHERE role = ?
           ORDER BY created_at ASC
           LIMIT 1`,
          [role],
        );
        const first = rows[0];
        return first ? mapUserRow(first) : null;
      } catch (err) {
        markMysqlOffline(
          'findSeedUserByRole',
          err instanceof Error ? err : String(err),
        );
      }
    }
  }

  const store = getDemoStore();
  const auth = store.usersAuth.find((item) => item.role === role);
  return auth ? buildDemoUser(store, auth) : null;
}

export async function createUserAccount(input: {
  fullName: string;
  email: string;
  passwordHash: string;
  role: RegisterRole;
}): Promise<User> {
  const id = crypto.randomUUID();
  const normalizedEmail = input.email.trim().toLowerCase();
  const fullName = input.fullName.trim();
  const initials = computeInitials(fullName);

  if (await isMysqlActive()) {
    try {
      const created = await withActorConnection(
        { actorId: id, actorRole: input.role },
        async (conn) => {
          await conn.beginTransaction();
          try {
            await conn.execute<ResultSetHeader>(
              `INSERT INTO karta_coord.users_auth_spider (id, email, password_hash, role)
               VALUES (?, ?, ?, ?)`,
              [id, normalizedEmail, input.passwordHash, input.role],
            );
            await conn.execute<ResultSetHeader>(
              `INSERT INTO karta_coord.users_profile_spider (id, full_name, preferred_budget, avatar_initials)
               VALUES (?, ?, NULL, ?)`,
              [id, fullName, initials],
            );
            await conn.commit();
          } catch (txErr) {
            await conn.rollback();
            throw txErr;
          }
          const [rows] = await conn.query<UserUnifiedRow[]>(
            `SELECT id, full_name, email, password_hash, role, preferred_budget, avatar_initials, created_at, updated_at
             FROM karta_coord.v_users_unified
             WHERE id = ?
             LIMIT 1`,
            [id],
          );
          const first = rows[0];
          if (!first) {
            throw new Error('Failed to load newly registered user');
          }
          return mapUserRow(first).user;
        },
      );
      return created;
    } catch (err) {
      markMysqlOffline(
        'createUserAccount',
        err instanceof Error ? err : String(err),
      );
    }
  }

  const store = getDemoStore();
  const nowIso = new Date().toISOString();
  const authRecord: DemoUserAuthRecord = {
    id,
    email: normalizedEmail,
    passwordHash: input.passwordHash,
    role: input.role,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  const profileRecord: DemoUserProfileRecord = {
    id,
    fullName,
    preferredBudget: null,
    avatarInitials: initials,
    updatedAt: nowIso,
  };
  store.usersAuth.push(authRecord);
  store.usersProfile.push(profileRecord);

  return buildDemoUser(store, authRecord).user;
}

// ============================================================================
// 8. Public Catalog & Read Replica Operations
// ============================================================================

export async function listCuisines(): Promise<Cuisine[]> {
  if (await isMysqlActive()) {
    const coordPool = getCoordPool();
    if (coordPool) {
      try {
        const [rows] = await coordPool.query<CuisineRow[]>(
          `SELECT id, name, icon_url FROM karta_coord.cuisines_replica_spider ORDER BY name ASC`,
        );
        return rows.map((row) => ({
          id: row.id,
          name: row.name,
          iconUrl: row.icon_url,
        }));
      } catch (err) {
        const detail = err instanceof Error ? err.message : String(err);
        if (!isReplicaPrimaryFallbackEnabled()) {
          throw new ReplicaUnavailableError('listCuisines', detail);
        }
        console.warn(
          `[Karta DB][REPLICA DEGRADED] listCuisines -> primary: ${detail}`,
        );
        try {
          const [rows] = await coordPool.query<CuisineRow[]>(
            `SELECT id, name, icon_url FROM karta_coord.cuisines ORDER BY name ASC`,
          );
          return rows.map((row) => ({
            id: row.id,
            name: row.name,
            iconUrl: row.icon_url,
          }));
        } catch (primaryErr) {
          markMysqlOffline(
            'listCuisines(primary)',
            primaryErr instanceof Error ? primaryErr : String(primaryErr),
          );
        }
      }
    }
  }

  const store = getDemoStore();
  return [...store.cuisines].sort((a, b) => a.name.localeCompare(b.name));
}

export async function listDietaryTags(): Promise<DietaryTag[]> {
  if (await isMysqlActive()) {
    const coordPool = getCoordPool();
    if (coordPool) {
      try {
        const [rows] = await coordPool.query<DietaryTagRow[]>(
          `SELECT id, name FROM karta_coord.dietary_tags_replica_spider ORDER BY name ASC`,
        );
        return rows.map((row) => ({
          id: row.id,
          name: row.name,
        }));
      } catch (err) {
        const detail = err instanceof Error ? err.message : String(err);
        if (!isReplicaPrimaryFallbackEnabled()) {
          throw new ReplicaUnavailableError('listDietaryTags', detail);
        }
        console.warn(
          `[Karta DB][REPLICA DEGRADED] listDietaryTags -> primary: ${detail}`,
        );
        try {
          const [rows] = await coordPool.query<DietaryTagRow[]>(
            `SELECT id, name FROM karta_coord.dietary_tags ORDER BY name ASC`,
          );
          return rows.map((row) => ({
            id: row.id,
            name: row.name,
          }));
        } catch (primaryErr) {
          markMysqlOffline(
            'listDietaryTags(primary)',
            primaryErr instanceof Error ? primaryErr : String(primaryErr),
          );
        }
      }
    }
  }

  const store = getDemoStore();
  return [...store.dietaryTags].sort((a, b) => a.name.localeCompare(b.name));
}

async function queryActiveRestaurantsForNearby(
  coordPool: Pool,
  regionFilter: RegionKey | null | undefined,
  readSource: CatalogReadSource,
): Promise<RestaurantForNearby[]> {
  const restTable = catalogTable('restaurants', readSource);
  const catTable = catalogTable('menu_categories', readSource);
  const dishTable = catalogTable('dishes', readSource);
  const ddtTable = catalogTable('dish_dietary_tags', readSource);
  const tagsTable = catalogTable('dietary_tags', readSource);

  const [restRows] = await coordPool.query<RestaurantRow[]>(
    `SELECT id, owner_id, name, description, cover_image_url, phone, email, rating, review_count, status, created_at, updated_at
     FROM ${restTable}
     WHERE status = 'active'`,
  );
  const restaurants = await hydrateMysqlRestaurants(
    coordPool,
    restRows,
    regionFilter,
    readSource,
  );
  if (restaurants.length === 0) {
    return [];
  }

  const ids = restaurants.map((r) => r.id);
  const placeholders = ids.map(() => '?').join(',');

  const [catRows] = await coordPool.query<CategoryRow[]>(
    `SELECT id, restaurant_id, name, display_order
     FROM ${catTable}
     WHERE restaurant_id IN (${placeholders})`,
    ids,
  );
  const catToRest = new Map<number, string>();
  for (const cat of catRows) {
    catToRest.set(cat.id, cat.restaurant_id);
  }

  const pricesMap = new Map<string, number[]>();
  const tagsMap = new Map<string, Set<number>>();
  const dishNamesMap = new Map<string, string[]>();

  if (catRows.length > 0) {
    const catIds = catRows.map((c) => c.id);
    const catPlaceholders = catIds.map(() => '?').join(',');
    const [dishRows] = await coordPool.query<DishRow[]>(
      `SELECT id, category_id, name, description, price, currency, image_url, is_available, created_at
       FROM ${dishTable}
       WHERE category_id IN (${catPlaceholders}) AND is_available = 1`,
      catIds,
    );

    const dishToRest = new Map<string, string>();
    for (const dish of dishRows) {
      const restId = catToRest.get(dish.category_id);
      if (!restId) {
        continue;
      }
      dishToRest.set(dish.id, restId);
      const prices = pricesMap.get(restId) ?? [];
      prices.push(toNumber(dish.price));
      pricesMap.set(restId, prices);

      const names = dishNamesMap.get(restId) ?? [];
      names.push(dish.name);
      dishNamesMap.set(restId, names);
    }

    if (dishRows.length > 0) {
      const dishIds = dishRows.map((d) => d.id);
      const dishPlaceholders = dishIds.map(() => '?').join(',');
      const [tagRows] = await coordPool.query<DishDietaryTagRow[]>(
        `SELECT ddt.dish_id, t.id AS tag_id, t.name AS tag_name
         FROM ${ddtTable} ddt
         INNER JOIN ${tagsTable} t ON t.id = ddt.tag_id
         WHERE ddt.dish_id IN (${dishPlaceholders})`,
        dishIds,
      );
      for (const row of tagRows) {
        const restId = dishToRest.get(row.dish_id);
        if (!restId) {
          continue;
        }
        const tagSet = tagsMap.get(restId) ?? new Set<number>();
        tagSet.add(row.tag_id);
        tagsMap.set(restId, tagSet);
      }
    }
  }

  return restaurants.map((restaurant) => {
    const dishPrices = pricesMap.get(restaurant.id) ?? [];
    const minPrice = dishPrices.length > 0 ? Math.min(...dishPrices) : null;
    return {
      restaurant,
      minPrice,
      dishPrices,
      dishDietaryTagIds: Array.from(tagsMap.get(restaurant.id) ?? []),
      dishNames: dishNamesMap.get(restaurant.id) ?? [],
    };
  });
}

export async function listActiveRestaurantsForNearby(
  regionFilter?: RegionKey | null,
): Promise<RestaurantForNearby[]> {
  if (await isMysqlActive()) {
    const coordPool = getCoordPool();
    if (coordPool) {
      try {
        return await queryActiveRestaurantsForNearby(
          coordPool,
          regionFilter,
          'replica',
        );
      } catch (err) {
        const detail = err instanceof Error ? err.message : String(err);
        if (!isReplicaPrimaryFallbackEnabled()) {
          throw new ReplicaUnavailableError(
            'listActiveRestaurantsForNearby',
            detail,
          );
        }
        console.warn(
          `[Karta DB][REPLICA DEGRADED] listActiveRestaurantsForNearby -> primary: ${detail}`,
        );
        try {
          return await queryActiveRestaurantsForNearby(
            coordPool,
            regionFilter,
            'primary',
          );
        } catch (primaryErr) {
          markMysqlOffline(
            'listActiveRestaurantsForNearby(primary)',
            primaryErr instanceof Error ? primaryErr : String(primaryErr),
          );
        }
      }
    }
  }

  const store = getDemoStore();
  return store.restaurants
    .filter((item) => item.status === 'active')
    .map((record) => {
      const restaurant = buildDemoRestaurant(store, record);
      const catIds = store.categories
        .filter((c) => c.restaurantId === record.id)
        .map((c) => c.id);
      const availableDishes = store.dishes.filter(
        (d) => catIds.includes(d.categoryId) && d.isAvailable,
      );
      const dishPrices = availableDishes.map((d) => d.price);
      const tagSet = new Set<number>();
      for (const dish of availableDishes) {
        for (const tagId of dish.dietaryTagIds) {
          tagSet.add(tagId);
        }
      }
      return {
        restaurant,
        minPrice: dishPrices.length > 0 ? Math.min(...dishPrices) : null,
        dishPrices,
        dishDietaryTagIds: Array.from(tagSet),
        dishNames: availableDishes.map((d) => d.name),
      };
    });
}

export async function findRestaurantById(
  restaurantId: string,
  readSource: CatalogReadSource = 'primary',
): Promise<Restaurant | null> {
  if (await isMysqlActive()) {
    const pool = getCoordPool();
    if (pool) {
      const restTable = catalogTable('restaurants', readSource);
      try {
        const [rows] = await pool.query<RestaurantRow[]>(
          `SELECT id, owner_id, name, description, cover_image_url, phone, email, rating, review_count, status, created_at, updated_at
           FROM ${restTable}
           WHERE id = ?
           LIMIT 1`,
          [restaurantId],
        );
        const hydrated = await hydrateMysqlRestaurants(
          pool,
          rows,
          null,
          readSource,
        );
        return hydrated[0] ?? null;
      } catch (err) {
        const detail = err instanceof Error ? err.message : String(err);
        if (readSource === 'replica') {
          if (!isReplicaPrimaryFallbackEnabled()) {
            throw new ReplicaUnavailableError('findRestaurantById', detail);
          }
          console.warn(
            `[Karta DB][REPLICA DEGRADED] findRestaurantById -> primary: ${detail}`,
          );
          return findRestaurantById(restaurantId, 'primary');
        }
        markMysqlOffline(
          'findRestaurantById',
          err instanceof Error ? err : String(err),
        );
      }
    }
  }

  const store = getDemoStore();
  const record = store.restaurants.find((item) => item.id === restaurantId);
  return record ? buildDemoRestaurant(store, record) : null;
}

export async function getRestaurantMenu(
  restaurantId: string,
  includeUnavailable: boolean,
  readSource: CatalogReadSource = 'primary',
): Promise<RestaurantMenu | null> {
  if (await isMysqlActive()) {
    const pool = getCoordPool();
    if (pool) {
      const restTable = catalogTable('restaurants', readSource);
      const catTable = catalogTable('menu_categories', readSource);
      const dishTable = catalogTable('dishes', readSource);
      const ddtTable = catalogTable('dish_dietary_tags', readSource);
      const tagsTable = catalogTable('dietary_tags', readSource);
      try {
        const [restRows] = await pool.query<RestaurantRow[]>(
          `SELECT id, owner_id, name, description, cover_image_url, phone, email, rating, review_count, status, created_at, updated_at
           FROM ${restTable}
           WHERE id = ?
           LIMIT 1`,
          [restaurantId],
        );
        const restaurant = restRows[0];
        if (!restaurant) {
          return null;
        }

        const [catRows] = await pool.query<CategoryRow[]>(
          `SELECT id, restaurant_id, name, display_order
           FROM ${catTable}
           WHERE restaurant_id = ?
           ORDER BY display_order ASC, id ASC`,
          [restaurantId],
        );

        if (catRows.length === 0) {
          return {
            restaurantId: restaurant.id,
            restaurantName: restaurant.name,
            categories: [],
          };
        }

        const catIds = catRows.map((c) => c.id);
        const catPlaceholders = catIds.map(() => '?').join(',');
        const availabilityClause = includeUnavailable
          ? ''
          : 'AND is_available = 1';

        const [dishRows] = await pool.query<DishRow[]>(
          `SELECT id, category_id, name, description, price, currency, image_url, is_available, created_at
           FROM ${dishTable}
           WHERE category_id IN (${catPlaceholders}) ${availabilityClause}
           ORDER BY created_at ASC, name ASC`,
          catIds,
        );

        const tagsByDish = new Map<string, DietaryTag[]>();
        if (dishRows.length > 0) {
          const dishIds = dishRows.map((d) => d.id);
          const dishPlaceholders = dishIds.map(() => '?').join(',');
          const [tagRows] = await pool.query<DishDietaryTagRow[]>(
            `SELECT ddt.dish_id, t.id AS tag_id, t.name AS tag_name
             FROM ${ddtTable} ddt
             INNER JOIN ${tagsTable} t ON t.id = ddt.tag_id
             WHERE ddt.dish_id IN (${dishPlaceholders})
             ORDER BY t.name ASC`,
            dishIds,
          );
          for (const row of tagRows) {
            const list = tagsByDish.get(row.dish_id) ?? [];
            list.push({ id: row.tag_id, name: row.tag_name });
            tagsByDish.set(row.dish_id, list);
          }
        }

        const dishesByCat = new Map<number, Dish[]>();
        for (const row of dishRows) {
          const list = dishesByCat.get(row.category_id) ?? [];
          list.push({
            id: row.id,
            categoryId: row.category_id,
            name: row.name,
            description: row.description,
            price: toNumber(row.price),
            currency: row.currency,
            imageUrl: row.image_url,
            isAvailable: toBoolean(row.is_available),
            createdAt: toIsoString(row.created_at),
            dietaryTags: tagsByDish.get(row.id) ?? [],
          });
          dishesByCat.set(row.category_id, list);
        }

        const categories: MenuCategory[] = catRows.map((cat) => ({
          id: cat.id,
          restaurantId: cat.restaurant_id,
          name: cat.name,
          displayOrder: cat.display_order,
          dishes: dishesByCat.get(cat.id) ?? [],
        }));

        return {
          restaurantId: restaurant.id,
          restaurantName: restaurant.name,
          categories,
        };
      } catch (err) {
        const detail = err instanceof Error ? err.message : String(err);
        if (readSource === 'replica') {
          if (!isReplicaPrimaryFallbackEnabled()) {
            throw new ReplicaUnavailableError('getRestaurantMenu', detail);
          }
          console.warn(
            `[Karta DB][REPLICA DEGRADED] getRestaurantMenu -> primary: ${detail}`,
          );
          return getRestaurantMenu(restaurantId, includeUnavailable, 'primary');
        }
        markMysqlOffline(
          'getRestaurantMenu',
          err instanceof Error ? err : String(err),
        );
      }
    }
  }

  const store = getDemoStore();
  const restaurant = store.restaurants.find((item) => item.id === restaurantId);
  if (!restaurant) {
    return null;
  }

  const categories: MenuCategory[] = store.categories
    .filter((cat) => cat.restaurantId === restaurantId)
    .sort((a, b) => a.displayOrder - b.displayOrder || a.id - b.id)
    .map((cat) => {
      const catDishes = store.dishes
        .filter(
          (dish) =>
            dish.categoryId === cat.id &&
            (includeUnavailable || dish.isAvailable),
        )
        .map((dish) => buildDemoDish(store, dish));
      return {
        id: cat.id,
        restaurantId: cat.restaurantId,
        name: cat.name,
        displayOrder: cat.displayOrder,
        dishes: catDishes,
      };
    });

  return {
    restaurantId: restaurant.id,
    restaurantName: restaurant.name,
    categories,
  };
}

// ============================================================================
// 9. Owner & Admin Operations
// ============================================================================

export async function listRestaurantsByOwner(
  ownerId: string,
  includeAllForAdmin: boolean,
): Promise<Restaurant[]> {
  if (await isMysqlActive()) {
    const pool = getCoordPool();
    if (pool) {
      try {
        const [rows] = includeAllForAdmin
          ? await pool.query<RestaurantRow[]>(
              `SELECT id, owner_id, name, description, cover_image_url, phone, email, rating, review_count, status, created_at, updated_at
               FROM restaurants
               ORDER BY updated_at DESC`,
            )
          : await pool.query<RestaurantRow[]>(
              `SELECT id, owner_id, name, description, cover_image_url, phone, email, rating, review_count, status, created_at, updated_at
               FROM restaurants
               WHERE owner_id = ?
               ORDER BY updated_at DESC`,
              [ownerId],
            );
        return await hydrateMysqlRestaurants(pool, rows);
      } catch {
        markMysqlOffline();
      }
    }
  }

  const store = getDemoStore();
  const filtered = includeAllForAdmin
    ? store.restaurants
    : store.restaurants.filter((item) => item.ownerId === ownerId);
  return filtered
    .map((item) => buildDemoRestaurant(store, item))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function listAuditNoticesByOwner(
  ownerId: string,
): Promise<RestaurantAuditNotice[]> {
  if (await isMysqlActive()) {
    const pool = getCoordPool();
    if (pool) {
      try {
        const [rows] = await pool.query<AuditNoticeRow[]>(
          `SELECT id, owner_id, restaurant_id, restaurant_name, decision, reason, missing_items, created_at
           FROM restaurant_audit_notices
           WHERE owner_id = ?
           ORDER BY created_at DESC`,
          [ownerId],
        );
        return rows.map((row) => ({
          id: row.id,
          ownerId: row.owner_id,
          restaurantId: row.restaurant_id,
          restaurantName: row.restaurant_name,
          decision: isAuditDecision(row.decision) ? row.decision : 'approved',
          reason: row.reason,
          missingItems: parseMissingItems(row.missing_items),
          createdAt: toIsoString(row.created_at),
        }));
      } catch {
        markMysqlOffline();
      }
    }
  }

  const store = getDemoStore();
  return store.auditNotices
    .filter((notice) => notice.ownerId === ownerId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function createRestaurant(
  ownerId: string,
  input: CreateRestaurantInput,
  actor: AuditActorContext,
): Promise<Restaurant> {
  const id = crypto.randomUUID();
  const cuisineIds = input.cuisineIds ?? [];

  if (await isMysqlActive()) {
    try {
      await withActorConnection(actor, async (conn) => {
        await conn.execute<ResultSetHeader>(
          `INSERT INTO restaurants (id, owner_id, name, description, cover_image_url, phone, email, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'draft')`,
          [
            id,
            ownerId,
            input.name,
            input.description ?? null,
            input.coverImageUrl ?? null,
            input.phone ?? null,
            input.email ?? null,
          ],
        );
        for (const cuisineId of cuisineIds) {
          await conn.execute<ResultSetHeader>(
            `INSERT IGNORE INTO restaurant_cuisines (restaurant_id, cuisine_id) VALUES (?, ?)`,
            [id, cuisineId],
          );
        }
      });
      const created = await findRestaurantById(id);
      if (created) {
        return created;
      }
    } catch {
      markMysqlOffline();
    }
  }

  const store = getDemoStore();
  const nowIso = new Date().toISOString();
  const record: DemoRestaurantRecord = {
    id,
    ownerId,
    name: input.name,
    description: input.description ?? null,
    coverImageUrl: input.coverImageUrl ?? null,
    phone: input.phone ?? null,
    email: input.email ?? null,
    rating: 0,
    reviewCount: 0,
    status: 'draft',
    createdAt: nowIso,
    updatedAt: nowIso,
    cuisineIds: [...cuisineIds],
  };
  store.restaurants.push(record);
  await recordAuditLog({
    actorId: actor.actorId,
    actorRole: actor.actorRole,
    actionType: 'INSERT',
    tableName: 'restaurants',
    recordId: id,
    summary: `Registro de restaurante: ${record.name} (status=draft)`,
  });
  return buildDemoRestaurant(store, record);
}

export async function updateRestaurant(
  input: UpdateRestaurantInput,
  actor: AuditActorContext,
): Promise<Restaurant | null> {
  if (await isMysqlActive()) {
    try {
      const updated = await withActorConnection(actor, async (conn) => {
        const setClauses: string[] = [];
        const params: Array<string | number | null> = [];

        if (input.name !== undefined) {
          setClauses.push('name = ?');
          params.push(input.name);
        }
        if (input.description !== undefined) {
          setClauses.push('description = ?');
          params.push(input.description);
        }
        if (input.coverImageUrl !== undefined) {
          setClauses.push('cover_image_url = ?');
          params.push(input.coverImageUrl);
        }
        if (input.phone !== undefined) {
          setClauses.push('phone = ?');
          params.push(input.phone);
        }
        if (input.email !== undefined) {
          setClauses.push('email = ?');
          params.push(input.email);
        }

        if (setClauses.length > 0) {
          params.push(input.id);
          await conn.execute<ResultSetHeader>(
            `UPDATE restaurants SET ${setClauses.join(', ')} WHERE id = ?`,
            params,
          );
        }

        if (input.cuisineIds !== undefined) {
          await conn.execute<ResultSetHeader>(
            `DELETE FROM restaurant_cuisines WHERE restaurant_id = ?`,
            [input.id],
          );
          for (const cuisineId of input.cuisineIds) {
            await conn.execute<ResultSetHeader>(
              `INSERT IGNORE INTO restaurant_cuisines (restaurant_id, cuisine_id) VALUES (?, ?)`,
              [input.id, cuisineId],
            );
          }
        }
        return true;
      });
      if (updated) {
        return await findRestaurantById(input.id);
      }
    } catch {
      markMysqlOffline();
    }
  }

  const store = getDemoStore();
  const record = store.restaurants.find((item) => item.id === input.id);
  if (!record) {
    return null;
  }

  if (input.name !== undefined) {
    record.name = input.name;
  }
  if (input.description !== undefined) {
    record.description = input.description;
  }
  if (input.coverImageUrl !== undefined) {
    record.coverImageUrl = input.coverImageUrl;
  }
  if (input.phone !== undefined) {
    record.phone = input.phone;
  }
  if (input.email !== undefined) {
    record.email = input.email;
  }
  if (input.cuisineIds !== undefined) {
    record.cuisineIds = [...input.cuisineIds];
  }
  record.updatedAt = new Date().toISOString();

  await recordAuditLog({
    actorId: actor.actorId,
    actorRole: actor.actorRole,
    actionType: 'UPDATE',
    tableName: 'restaurants',
    recordId: record.id,
    summary: `Actualización de restaurante: ${record.name}`,
  });

  return buildDemoRestaurant(store, record);
}

export async function deleteRestaurant(
  restaurantId: string,
  actor: AuditActorContext,
): Promise<boolean> {
  if (await isMysqlActive()) {
    try {
      const deleted = await withActorConnection(actor, async (conn) => {
        await conn.execute<ResultSetHeader>(
          `DELETE FROM locations WHERE restaurant_id = ?`,
          [restaurantId],
        );
        await conn.execute<ResultSetHeader>(
          `DELETE FROM analytics_events WHERE restaurant_id = ?`,
          [restaurantId],
        );
        const [result] = await conn.execute<ResultSetHeader>(
          `DELETE FROM restaurants WHERE id = ?`,
          [restaurantId],
        );
        return result.affectedRows > 0;
      });
      return deleted;
    } catch {
      markMysqlOffline();
    }
  }

  const store = getDemoStore();
  const index = store.restaurants.findIndex((item) => item.id === restaurantId);
  if (index === -1) {
    return false;
  }
  const [removed] = store.restaurants.splice(index, 1);

  const removedCategoryIds = new Set(
    store.categories
      .filter((cat) => cat.restaurantId === restaurantId)
      .map((cat) => cat.id),
  );
  const removedDishIds = new Set(
    store.dishes
      .filter((dish) => removedCategoryIds.has(dish.categoryId))
      .map((dish) => dish.id),
  );

  store.locations = store.locations.filter(
    (loc) => loc.restaurantId !== restaurantId,
  );
  store.businessHours = store.businessHours.filter(
    (h) => h.restaurantId !== restaurantId,
  );
  store.categories = store.categories.filter(
    (cat) => cat.restaurantId !== restaurantId,
  );
  store.dishes = store.dishes.filter(
    (dish) => !removedCategoryIds.has(dish.categoryId),
  );
  store.favoritePlaces = store.favoritePlaces.filter(
    (fav) => fav.restaurantId !== restaurantId,
  );
  store.favoriteDishes = store.favoriteDishes.filter(
    (fav) => !removedDishIds.has(fav.dishId),
  );
  store.analyticsEvents = store.analyticsEvents.filter(
    (ev) => ev.restaurantId !== restaurantId,
  );

  for (const notice of store.auditNotices) {
    if (notice.restaurantId === restaurantId) {
      notice.restaurantId = null;
    }
  }

  await recordAuditLog({
    actorId: actor.actorId,
    actorRole: actor.actorRole,
    actionType: 'DELETE',
    tableName: 'restaurants',
    recordId: restaurantId,
    summary: `Eliminación de restaurante: ${removed.name}`,
  });

  return true;
}

export async function upsertLocation(
  input: UpsertLocationInput,
  actor: AuditActorContext,
): Promise<RestaurantLocation> {
  if (await isMysqlActive()) {
    try {
      const saved = await withActorConnection(actor, async (conn) => {
        await conn.beginTransaction();
        try {
          await conn.execute<ResultSetHeader>(
            `DELETE FROM karta_coord.locations WHERE restaurant_id = ?`,
            [input.restaurantId],
          );
          await conn.execute<ResultSetHeader>(
            `INSERT INTO karta_coord.locations
               (restaurant_id, region_key, address_line, neighborhood, zip_code, city, state, latitude, longitude)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              input.restaurantId,
              input.regionKey,
              input.addressLine,
              input.neighborhood ?? null,
              input.zipCode ?? null,
              input.city ?? null,
              input.state ?? null,
              input.latitude,
              input.longitude,
            ],
          );
          await conn.commit();
        } catch (txErr) {
          await conn.rollback();
          throw txErr;
        }
        const [rows] = await conn.query<LocationRow[]>(
          `SELECT id, restaurant_id, region_key, address_line, neighborhood, zip_code, city, state, latitude, longitude
           FROM karta_coord.locations
           WHERE restaurant_id = ? AND region_key = ?
           LIMIT 1`,
          [input.restaurantId, input.regionKey],
        );
        const row = rows[0];
        if (!row) {
          throw new Error('Location row not found after insert');
        }
        return mapLocationRow(row);
      });
      return saved;
    } catch {
      markMysqlOffline();
    }
  }

  const store = getDemoStore();
  const existingIndex = store.locations.findIndex(
    (loc) => loc.restaurantId === input.restaurantId,
  );
  const locationId =
    existingIndex >= 0
      ? store.locations[existingIndex].id
      : store.nextLocationId++;

  const record: DemoLocationRecord = {
    id: locationId,
    restaurantId: input.restaurantId,
    regionKey: input.regionKey,
    addressLine: input.addressLine,
    neighborhood: input.neighborhood ?? null,
    zipCode: input.zipCode ?? null,
    city: input.city ?? null,
    state: input.state ?? null,
    latitude: input.latitude,
    longitude: input.longitude,
  };

  if (existingIndex >= 0) {
    store.locations[existingIndex] = record;
  } else {
    store.locations.push(record);
  }

  const spiderNode = resolveSpiderLocationNode(record.regionKey);
  await recordAuditLog({
    actorId: actor.actorId,
    actorRole: actor.actorRole,
    actionType: 'UPDATE',
    tableName: 'locations',
    recordId: input.restaurantId,
    summary: `Ubicación actualizada en ${record.regionKey} (${spiderNode})`,
  });

  return {
    id: record.id,
    restaurantId: record.restaurantId,
    regionKey: record.regionKey,
    addressLine: record.addressLine,
    neighborhood: record.neighborhood,
    zipCode: record.zipCode,
    city: record.city,
    state: record.state,
    latitude: record.latitude,
    longitude: record.longitude,
    spiderNode,
  };
}

export async function upsertHours(
  input: UpsertHoursInput,
  actor: AuditActorContext,
): Promise<BusinessHour[]> {
  if (await isMysqlActive()) {
    try {
      const saved = await withActorConnection(actor, async (conn) => {
        await conn.execute<ResultSetHeader>(
          `DELETE FROM business_hours WHERE restaurant_id = ?`,
          [input.restaurantId],
        );
        for (const hour of input.hours) {
          await conn.execute<ResultSetHeader>(
            `INSERT INTO business_hours (restaurant_id, day_of_week, open_time, close_time, is_closed)
             VALUES (?, ?, ?, ?, ?)`,
            [
              input.restaurantId,
              hour.dayOfWeek,
              `${hour.openTime}:00`,
              `${hour.closeTime}:00`,
              hour.isClosed ? 1 : 0,
            ],
          );
        }
        const [rows] = await conn.query<BusinessHourRow[]>(
          `SELECT id, restaurant_id, day_of_week, open_time, close_time, is_closed
           FROM business_hours
           WHERE restaurant_id = ?
           ORDER BY day_of_week ASC`,
          [input.restaurantId],
        );
        return rows.map(mapBusinessHourRow);
      });
      return saved;
    } catch {
      markMysqlOffline();
    }
  }

  const store = getDemoStore();
  store.businessHours = store.businessHours.filter(
    (item) => item.restaurantId !== input.restaurantId,
  );

  const created: BusinessHour[] = [];
  for (const hour of input.hours) {
    const rec: DemoBusinessHourRecord = {
      id: store.nextHourId++,
      restaurantId: input.restaurantId,
      dayOfWeek: hour.dayOfWeek,
      openTime: hour.openTime,
      closeTime: hour.closeTime,
      isClosed: hour.isClosed,
    };
    store.businessHours.push(rec);
    created.push({
      id: rec.id,
      dayOfWeek: rec.dayOfWeek,
      openTime: rec.openTime,
      closeTime: rec.closeTime,
      isClosed: rec.isClosed,
    });
  }

  await recordAuditLog({
    actorId: actor.actorId,
    actorRole: actor.actorRole,
    actionType: 'UPDATE',
    tableName: 'business_hours',
    recordId: input.restaurantId,
    summary: `Horarios actualizados (${created.length} días configurados)`,
  });

  return created.sort((a, b) => a.dayOfWeek - b.dayOfWeek);
}

export async function setRestaurantStatus(
  restaurantId: string,
  status: RestaurantStatus,
  actor: AuditActorContext,
): Promise<Restaurant | null> {
  if (await isMysqlActive()) {
    try {
      await withActorConnection(actor, async (conn) => {
        await conn.execute<ResultSetHeader>(
          `UPDATE restaurants SET status = ? WHERE id = ?`,
          [status, restaurantId],
        );
      });
      return await findRestaurantById(restaurantId);
    } catch {
      markMysqlOffline();
    }
  }

  const store = getDemoStore();
  const record = store.restaurants.find((item) => item.id === restaurantId);
  if (!record) {
    return null;
  }
  const previousStatus = record.status;
  record.status = status;
  record.updatedAt = new Date().toISOString();

  await recordAuditLog({
    actorId: actor.actorId,
    actorRole: actor.actorRole,
    actionType: 'UPDATE',
    tableName: 'restaurants',
    recordId: record.id,
    summary: `Actualización de restaurante ${record.name}: ${previousStatus} -> ${status}`,
  });

  return buildDemoRestaurant(store, record);
}

export async function findCategoryOwnerMeta(
  categoryId: number,
): Promise<CategoryOwnerMeta | null> {
  if (await isMysqlActive()) {
    const pool = getCoordPool();
    if (pool) {
      try {
        const [rows] = await pool.query<OwnerRestaurantMetaRow[]>(
          `SELECT mc.id AS category_id, mc.restaurant_id, r.owner_id
           FROM menu_categories mc
           INNER JOIN restaurants r ON r.id = mc.restaurant_id
           WHERE mc.id = ?
           LIMIT 1`,
          [categoryId],
        );
        const first = rows[0];
        if (!first) {
          return null;
        }
        return {
          categoryId: first.category_id,
          restaurantId: first.restaurant_id,
          ownerId: first.owner_id,
        };
      } catch {
        markMysqlOffline();
      }
    }
  }

  const store = getDemoStore();
  const cat = store.categories.find((c) => c.id === categoryId);
  if (!cat) {
    return null;
  }
  const rest = store.restaurants.find((r) => r.id === cat.restaurantId);
  return {
    categoryId: cat.id,
    restaurantId: cat.restaurantId,
    ownerId: rest?.ownerId ?? null,
  };
}

export async function createCategory(
  input: CreateCategoryInput,
  actor: AuditActorContext,
): Promise<MenuCategory> {
  const displayOrder = input.displayOrder ?? 0;

  if (await isMysqlActive()) {
    try {
      const created = await withActorConnection(actor, async (conn) => {
        const [result] = await conn.execute<ResultSetHeader>(
          `INSERT INTO menu_categories (restaurant_id, name, display_order)
           VALUES (?, ?, ?)`,
          [input.restaurantId, input.name, displayOrder],
        );
        return {
          id: result.insertId,
          restaurantId: input.restaurantId,
          name: input.name,
          displayOrder,
          dishes: [],
        };
      });
      return created;
    } catch (err) {
      markMysqlOffline(
        'createCategory',
        err instanceof Error ? err : String(err),
      );
    }
  }

  const store = getDemoStore();
  const record: DemoCategoryRecord = {
    id: store.nextCategoryId++,
    restaurantId: input.restaurantId,
    name: input.name,
    displayOrder,
  };
  store.categories.push(record);

  await recordAuditLog({
    actorId: actor.actorId,
    actorRole: actor.actorRole,
    actionType: 'INSERT',
    tableName: 'menu_categories',
    recordId: String(record.id),
    summary: `Nueva categoría de menú: ${record.name}`,
  });

  return {
    id: record.id,
    restaurantId: record.restaurantId,
    name: record.name,
    displayOrder: record.displayOrder,
    dishes: [],
  };
}

export async function updateCategory(
  input: UpdateCategoryInput,
  actor: AuditActorContext,
): Promise<MenuCategory | null> {
  if (await isMysqlActive()) {
    try {
      const updated = await withActorConnection(actor, async (conn) => {
        if (input.displayOrder !== undefined) {
          await conn.execute<ResultSetHeader>(
            `UPDATE menu_categories SET name = ?, display_order = ? WHERE id = ?`,
            [input.name, input.displayOrder, input.categoryId],
          );
        } else {
          await conn.execute<ResultSetHeader>(
            `UPDATE menu_categories SET name = ? WHERE id = ?`,
            [input.name, input.categoryId],
          );
        }
        const [rows] = await conn.query<CategoryRow[]>(
          `SELECT id, restaurant_id, name, display_order
           FROM menu_categories
           WHERE id = ?
           LIMIT 1`,
          [input.categoryId],
        );
        return rows[0] ?? null;
      });
      if (!updated) {
        return null;
      }
      const menu = await getRestaurantMenu(updated.restaurant_id, true);
      const found = menu?.categories.find((c) => c.id === updated.id);
      return (
        found ?? {
          id: updated.id,
          restaurantId: updated.restaurant_id,
          name: updated.name,
          displayOrder: updated.display_order,
          dishes: [],
        }
      );
    } catch {
      markMysqlOffline();
    }
  }

  const store = getDemoStore();
  const cat = store.categories.find((c) => c.id === input.categoryId);
  if (!cat) {
    return null;
  }
  cat.name = input.name;
  if (input.displayOrder !== undefined) {
    cat.displayOrder = input.displayOrder;
  }

  await recordAuditLog({
    actorId: actor.actorId,
    actorRole: actor.actorRole,
    actionType: 'UPDATE',
    tableName: 'menu_categories',
    recordId: String(cat.id),
    summary: `Actualización de categoría: ${cat.name}`,
  });

  const dishes = store.dishes
    .filter((d) => d.categoryId === cat.id)
    .map((d) => buildDemoDish(store, d));

  return {
    id: cat.id,
    restaurantId: cat.restaurantId,
    name: cat.name,
    displayOrder: cat.displayOrder,
    dishes,
  };
}

export async function deleteCategory(
  categoryId: number,
  actor: AuditActorContext,
): Promise<boolean> {
  if (await isMysqlActive()) {
    try {
      return await withActorConnection(actor, async (conn) => {
        const [result] = await conn.execute<ResultSetHeader>(
          `DELETE FROM menu_categories WHERE id = ?`,
          [categoryId],
        );
        return result.affectedRows > 0;
      });
    } catch {
      markMysqlOffline();
    }
  }

  const store = getDemoStore();
  const index = store.categories.findIndex((c) => c.id === categoryId);
  if (index === -1) {
    return false;
  }
  const [removed] = store.categories.splice(index, 1);
  const removedDishIds = new Set(
    store.dishes
      .filter((d) => d.categoryId === categoryId)
      .map((d) => d.id),
  );
  store.dishes = store.dishes.filter((d) => d.categoryId !== categoryId);
  store.favoriteDishes = store.favoriteDishes.filter(
    (fav) => !removedDishIds.has(fav.dishId),
  );

  await recordAuditLog({
    actorId: actor.actorId,
    actorRole: actor.actorRole,
    actionType: 'DELETE',
    tableName: 'menu_categories',
    recordId: String(categoryId),
    summary: `Eliminación de categoría: ${removed.name}`,
  });

  return true;
}

export async function findDishOwnerMeta(
  dishId: string,
): Promise<DishOwnerMeta | null> {
  if (await isMysqlActive()) {
    const pool = getCoordPool();
    if (pool) {
      try {
        const [rows] = await pool.query<DishOwnerMetaRow[]>(
          `SELECT d.id AS dish_id, d.category_id, mc.restaurant_id, r.owner_id, d.name AS dish_name
           FROM dishes d
           INNER JOIN menu_categories mc ON mc.id = d.category_id
           INNER JOIN restaurants r ON r.id = mc.restaurant_id
           WHERE d.id = ?
           LIMIT 1`,
          [dishId],
        );
        const first = rows[0];
        if (!first) {
          return null;
        }
        return {
          dishId: first.dish_id,
          categoryId: first.category_id,
          restaurantId: first.restaurant_id,
          ownerId: first.owner_id,
          dishName: first.dish_name,
        };
      } catch {
        markMysqlOffline();
      }
    }
  }

  const store = getDemoStore();
  const dish = store.dishes.find((d) => d.id === dishId);
  if (!dish) {
    return null;
  }
  const cat = store.categories.find((c) => c.id === dish.categoryId);
  if (!cat) {
    return null;
  }
  const rest = store.restaurants.find((r) => r.id === cat.restaurantId);
  return {
    dishId: dish.id,
    categoryId: dish.categoryId,
    restaurantId: cat.restaurantId,
    ownerId: rest?.ownerId ?? null,
    dishName: dish.name,
  };
}

async function fetchMysqlDishById(pool: Pool, dishId: string): Promise<Dish | null> {
  const [dishRows] = await pool.query<DishRow[]>(
    `SELECT id, category_id, name, description, price, currency, image_url, is_available, created_at
     FROM dishes
     WHERE id = ?
     LIMIT 1`,
    [dishId],
  );
  const row = dishRows[0];
  if (!row) {
    return null;
  }
  const [tagRows] = await pool.query<DishDietaryTagRow[]>(
    `SELECT ddt.dish_id, t.id AS tag_id, t.name AS tag_name
     FROM dish_dietary_tags ddt
     INNER JOIN dietary_tags t ON t.id = ddt.tag_id
     WHERE ddt.dish_id = ?
     ORDER BY t.name ASC`,
    [dishId],
  );
  return {
    id: row.id,
    categoryId: row.category_id,
    name: row.name,
    description: row.description,
    price: toNumber(row.price),
    currency: row.currency,
    imageUrl: row.image_url,
    isAvailable: toBoolean(row.is_available),
    createdAt: toIsoString(row.created_at),
    dietaryTags: tagRows.map((t) => ({ id: t.tag_id, name: t.tag_name })),
  };
}

export async function createDish(
  input: CreateDishInput,
  actor: AuditActorContext,
): Promise<Dish> {
  const id = crypto.randomUUID();
  const currency = input.currency ?? 'MXN';
  const isAvailable = input.isAvailable ?? true;
  const dietaryTagIds = input.dietaryTagIds ?? [];

  if (await isMysqlActive()) {
    try {
      await withActorConnection(actor, async (conn) => {
        await conn.execute<ResultSetHeader>(
          `INSERT INTO dishes (id, category_id, name, description, price, currency, image_url, is_available)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            id,
            input.categoryId,
            input.name,
            input.description ?? null,
            input.price,
            currency,
            input.imageUrl ?? null,
            isAvailable ? 1 : 0,
          ],
        );
        for (const tagId of dietaryTagIds) {
          await conn.execute<ResultSetHeader>(
            `INSERT IGNORE INTO dish_dietary_tags (dish_id, tag_id) VALUES (?, ?)`,
            [id, tagId],
          );
        }
      });
      const pool = getCoordPool();
      if (pool) {
        const created = await fetchMysqlDishById(pool, id);
        if (created) {
          return created;
        }
      }
    } catch {
      markMysqlOffline();
    }
  }

  const store = getDemoStore();
  const nowIso = new Date().toISOString();
  const record: DemoDishRecord = {
    id,
    categoryId: input.categoryId,
    name: input.name,
    description: input.description ?? null,
    price: input.price,
    currency,
    imageUrl: input.imageUrl ?? null,
    isAvailable,
    createdAt: nowIso,
    dietaryTagIds: [...dietaryTagIds],
  };
  store.dishes.push(record);

  await recordAuditLog({
    actorId: actor.actorId,
    actorRole: actor.actorRole,
    actionType: 'INSERT',
    tableName: 'dishes',
    recordId: id,
    summary: `Alta de platillo: ${record.name} ($${record.price} ${record.currency})`,
  });

  return buildDemoDish(store, record);
}

export async function updateDish(
  input: UpdateDishInput,
  actor: AuditActorContext,
): Promise<Dish | null> {
  if (await isMysqlActive()) {
    try {
      await withActorConnection(actor, async (conn) => {
        const setClauses: string[] = [];
        const params: Array<string | number | null> = [];

        if (input.name !== undefined) {
          setClauses.push('name = ?');
          params.push(input.name);
        }
        if (input.description !== undefined) {
          setClauses.push('description = ?');
          params.push(input.description);
        }
        if (input.price !== undefined) {
          setClauses.push('price = ?');
          params.push(input.price);
        }
        if (input.currency !== undefined) {
          setClauses.push('currency = ?');
          params.push(input.currency);
        }
        if (input.imageUrl !== undefined) {
          setClauses.push('image_url = ?');
          params.push(input.imageUrl);
        }
        if (input.isAvailable !== undefined) {
          setClauses.push('is_available = ?');
          params.push(input.isAvailable ? 1 : 0);
        }

        if (setClauses.length > 0) {
          params.push(input.dishId);
          await conn.execute<ResultSetHeader>(
            `UPDATE dishes SET ${setClauses.join(', ')} WHERE id = ?`,
            params,
          );
        }

        if (input.dietaryTagIds !== undefined) {
          await conn.execute<ResultSetHeader>(
            `DELETE FROM dish_dietary_tags WHERE dish_id = ?`,
            [input.dishId],
          );
          for (const tagId of input.dietaryTagIds) {
            await conn.execute<ResultSetHeader>(
              `INSERT IGNORE INTO dish_dietary_tags (dish_id, tag_id) VALUES (?, ?)`,
              [input.dishId, tagId],
            );
          }
        }
      });
      const pool = getCoordPool();
      if (pool) {
        return await fetchMysqlDishById(pool, input.dishId);
      }
    } catch {
      markMysqlOffline();
    }
  }

  const store = getDemoStore();
  const dish = store.dishes.find((d) => d.id === input.dishId);
  if (!dish) {
    return null;
  }

  const oldPrice = dish.price;
  if (input.name !== undefined) {
    dish.name = input.name;
  }
  if (input.description !== undefined) {
    dish.description = input.description;
  }
  if (input.price !== undefined) {
    dish.price = input.price;
  }
  if (input.currency !== undefined) {
    dish.currency = input.currency;
  }
  if (input.imageUrl !== undefined) {
    dish.imageUrl = input.imageUrl;
  }
  if (input.isAvailable !== undefined) {
    dish.isAvailable = input.isAvailable;
  }
  if (input.dietaryTagIds !== undefined) {
    dish.dietaryTagIds = [...input.dietaryTagIds];
  }

  await recordAuditLog({
    actorId: actor.actorId,
    actorRole: actor.actorRole,
    actionType: 'UPDATE',
    tableName: 'dishes',
    recordId: dish.id,
    summary: `Edición de platillo: ${dish.name} ($${oldPrice} -> $${dish.price})`,
  });

  return buildDemoDish(store, dish);
}

export async function deleteDish(
  dishId: string,
  actor: AuditActorContext,
): Promise<boolean> {
  if (await isMysqlActive()) {
    try {
      return await withActorConnection(actor, async (conn) => {
        const [result] = await conn.execute<ResultSetHeader>(
          `DELETE FROM dishes WHERE id = ?`,
          [dishId],
        );
        return result.affectedRows > 0;
      });
    } catch {
      markMysqlOffline();
    }
  }

  const store = getDemoStore();
  const index = store.dishes.findIndex((d) => d.id === dishId);
  if (index === -1) {
    return false;
  }
  const [removed] = store.dishes.splice(index, 1);
  store.favoriteDishes = store.favoriteDishes.filter(
    (fav) => fav.dishId !== dishId,
  );

  await recordAuditLog({
    actorId: actor.actorId,
    actorRole: actor.actorRole,
    actionType: 'DELETE',
    tableName: 'dishes',
    recordId: dishId,
    summary: `Eliminación de platillo: ${removed.name}`,
  });

  return true;
}

export async function listPendingReviewRestaurants(): Promise<
  ReviewRestaurant[]
> {
  if (await isMysqlActive()) {
    const pool = getCoordPool();
    if (pool) {
      try {
        const [rows] = await pool.query<RestaurantRow[]>(
          `SELECT id, owner_id, name, description, cover_image_url, phone, email, rating, review_count, status, created_at, updated_at
           FROM restaurants
           WHERE status = 'pending_review'
           ORDER BY updated_at ASC`,
        );
        const restaurants = await hydrateMysqlRestaurants(pool, rows);
        const ownerIds = Array.from(
          new Set(
            restaurants
              .map((r) => r.ownerId)
              .filter((id): id is string => id !== null),
          ),
        );

        const ownerMap = new Map<
          string,
          { id: string; fullName: string; email: string }
        >();
        if (ownerIds.length > 0) {
          const placeholders = ownerIds.map(() => '?').join(',');
          const [ownerRows] = await pool.query<UserUnifiedRow[]>(
            `SELECT id, full_name, email, password_hash, role, preferred_budget, avatar_initials, created_at, updated_at
             FROM v_users_unified
             WHERE id IN (${placeholders})`,
            ownerIds,
          );
          for (const owner of ownerRows) {
            ownerMap.set(owner.id, {
              id: owner.id,
              fullName: owner.full_name,
              email: owner.email,
            });
          }
        }

        return restaurants.map((restaurant) => ({
          ...restaurant,
          owner: restaurant.ownerId
            ? (ownerMap.get(restaurant.ownerId) ?? null)
            : null,
        }));
      } catch {
        markMysqlOffline();
      }
    }
  }

  const store = getDemoStore();
  return store.restaurants
    .filter((item) => item.status === 'pending_review')
    .sort((a, b) => a.updatedAt.localeCompare(b.updatedAt))
    .map((record) => {
      const restaurant = buildDemoRestaurant(store, record);
      const auth = record.ownerId
        ? store.usersAuth.find((u) => u.id === record.ownerId)
        : undefined;
      const profile = record.ownerId
        ? store.usersProfile.find((p) => p.id === record.ownerId)
        : undefined;

      return {
        ...restaurant,
        owner: auth
          ? {
              id: auth.id,
              fullName: profile?.fullName ?? auth.email,
              email: auth.email,
            }
          : null,
      };
    });
}

export async function applyAuditDecision(
  input: AuditDecisionInput,
  actor: AuditActorContext,
): Promise<{ decision: RestaurantAuditDecision } | null> {
  const nextStatus: RestaurantStatus =
    input.decision === 'approved'
      ? 'active'
      : input.decision === 'changes_requested'
        ? 'draft'
        : 'suspended';

  const noticeId = crypto.randomUUID();
  const missingItems = input.missingItems ?? [];

  if (await isMysqlActive()) {
    try {
      const applied = await withActorConnection(actor, async (conn) => {
        const [restRows] = await conn.query<RestaurantRow[]>(
          `SELECT id, owner_id, name, description, cover_image_url, phone, email, rating, review_count, status, created_at, updated_at
           FROM restaurants
           WHERE id = ?
           LIMIT 1`,
          [input.restaurantId],
        );
        const restaurant = restRows[0];
        if (!restaurant) {
          return null;
        }

        await conn.execute<ResultSetHeader>(
          `UPDATE restaurants SET status = ? WHERE id = ?`,
          [nextStatus, restaurant.id],
        );

        if (restaurant.owner_id) {
          await conn.execute<ResultSetHeader>(
            `INSERT INTO restaurant_audit_notices
               (id, owner_id, restaurant_id, restaurant_name, decision, reason, missing_items)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [
              noticeId,
              restaurant.owner_id,
              restaurant.id,
              restaurant.name,
              input.decision,
              input.reason,
              JSON.stringify(missingItems),
            ],
          );
        }
        return { decision: input.decision };
      });
      return applied;
    } catch {
      markMysqlOffline();
    }
  }

  const store = getDemoStore();
  const restaurant = store.restaurants.find(
    (item) => item.id === input.restaurantId,
  );
  if (!restaurant) {
    return null;
  }

  const previousStatus = restaurant.status;
  restaurant.status = nextStatus;
  restaurant.updatedAt = new Date().toISOString();

  if (restaurant.ownerId) {
    store.auditNotices.unshift({
      id: noticeId,
      ownerId: restaurant.ownerId,
      restaurantId: restaurant.id,
      restaurantName: restaurant.name,
      decision: input.decision,
      reason: input.reason,
      missingItems,
      createdAt: new Date().toISOString(),
    });
  }

  await recordAuditLog({
    actorId: actor.actorId,
    actorRole: actor.actorRole,
    actionType: 'UPDATE',
    tableName: 'restaurants',
    recordId: restaurant.id,
    summary: `Dictamen ${input.decision} para ${restaurant.name} (${previousStatus} -> ${nextStatus})`,
  });

  return { decision: input.decision };
}

// ============================================================================
// 10. Favorites & Horizontal Analytics Events (SPIDER) Operations
// ============================================================================

export async function listFavoritePlaces(
  userId: string,
): Promise<FavoritePlace[]> {
  if (await isMysqlActive()) {
    const pool = getCoordPool();
    if (pool) {
      try {
        const [favRows] = await pool.query<FavoritePlaceRow[]>(
          `SELECT restaurant_id, created_at
           FROM user_favorites_places
           WHERE user_id = ?
           ORDER BY created_at DESC`,
          [userId],
        );
        if (favRows.length === 0) {
          return [];
        }
        const ids = favRows.map((f) => f.restaurant_id);
        const placeholders = ids.map(() => '?').join(',');
        const [restRows] = await pool.query<RestaurantRow[]>(
          `SELECT id, owner_id, name, description, cover_image_url, phone, email, rating, review_count, status, created_at, updated_at
           FROM restaurants
           WHERE id IN (${placeholders})`,
          ids,
        );
        const hydrated = await hydrateMysqlRestaurants(pool, restRows);
        const restMap = new Map<string, Restaurant>();
        for (const rest of hydrated) {
          restMap.set(rest.id, rest);
        }

        const results: FavoritePlace[] = [];
        for (const fav of favRows) {
          const rest = restMap.get(fav.restaurant_id);
          if (!rest) {
            continue;
          }
          results.push({
            savedAt: toIsoString(fav.created_at),
            restaurant: {
              id: rest.id,
              name: rest.name,
              rating: rest.rating,
              reviewCount: rest.reviewCount,
              status: rest.status,
              coverImageUrl: rest.coverImageUrl,
              location: rest.location
                ? {
                    addressLine: rest.location.addressLine,
                    neighborhood: rest.location.neighborhood,
                    city: rest.location.city,
                    regionKey: rest.location.regionKey,
                    latitude: rest.location.latitude,
                    longitude: rest.location.longitude,
                  }
                : null,
              cuisines: rest.cuisines,
            },
          });
        }
        return results;
      } catch {
        markMysqlOffline();
      }
    }
  }

  const store = getDemoStore();
  const userFavs = store.favoritePlaces
    .filter((item) => item.userId === userId)
    .sort((a, b) => b.savedAt.localeCompare(a.savedAt));

  const results: FavoritePlace[] = [];
  for (const fav of userFavs) {
    const rec = store.restaurants.find((r) => r.id === fav.restaurantId);
    if (!rec) {
      continue;
    }
    const rest = buildDemoRestaurant(store, rec);
    results.push({
      savedAt: fav.savedAt,
      restaurant: {
        id: rest.id,
        name: rest.name,
        rating: rest.rating,
        reviewCount: rest.reviewCount,
        status: rest.status,
        coverImageUrl: rest.coverImageUrl,
        location: rest.location
          ? {
              addressLine: rest.location.addressLine,
              neighborhood: rest.location.neighborhood,
              city: rest.location.city,
              regionKey: rest.location.regionKey,
              latitude: rest.location.latitude,
              longitude: rest.location.longitude,
            }
          : null,
        cuisines: rest.cuisines,
      },
    });
  }
  return results;
}

export async function toggleFavoritePlace(
  userId: string,
  restaurantId: string,
): Promise<{ saved: boolean } | null> {
  if (await isMysqlActive()) {
    const pool = getCoordPool();
    if (pool) {
      try {
        const [restRows] = await pool.query<RestaurantRow[]>(
          `SELECT id, owner_id, name, description, cover_image_url, phone, email, rating, review_count, status, created_at, updated_at
           FROM restaurants
           WHERE id = ?
           LIMIT 1`,
          [restaurantId],
        );
        if (restRows.length === 0) {
          return null;
        }
        const [existing] = await pool.query<FavoritePlaceRow[]>(
          `SELECT restaurant_id, created_at
           FROM user_favorites_places
           WHERE user_id = ? AND restaurant_id = ?
           LIMIT 1`,
          [userId, restaurantId],
        );
        if (existing.length > 0) {
          await pool.execute<ResultSetHeader>(
            `DELETE FROM user_favorites_places WHERE user_id = ? AND restaurant_id = ?`,
            [userId, restaurantId],
          );
          return { saved: false };
        }
        await pool.execute<ResultSetHeader>(
          `INSERT INTO user_favorites_places (user_id, restaurant_id) VALUES (?, ?)`,
          [userId, restaurantId],
        );
        return { saved: true };
      } catch {
        markMysqlOffline();
      }
    }
  }

  const store = getDemoStore();
  const restaurantExists = store.restaurants.some((r) => r.id === restaurantId);
  if (!restaurantExists) {
    return null;
  }

  const existingIndex = store.favoritePlaces.findIndex(
    (item) => item.userId === userId && item.restaurantId === restaurantId,
  );
  if (existingIndex >= 0) {
    store.favoritePlaces.splice(existingIndex, 1);
    return { saved: false };
  }

  store.favoritePlaces.push({
    userId,
    restaurantId,
    savedAt: new Date().toISOString(),
  });
  return { saved: true };
}

export async function listFavoriteDishes(
  userId: string,
): Promise<FavoriteDish[]> {
  if (await isMysqlActive()) {
    const pool = getCoordPool();
    if (pool) {
      try {
        const [favRows] = await pool.query<FavoriteDishRow[]>(
          `SELECT dish_id, created_at
           FROM user_favorites_dishes
           WHERE user_id = ?
           ORDER BY created_at DESC`,
          [userId],
        );
        if (favRows.length === 0) {
          return [];
        }
        const dishIds = favRows.map((f) => f.dish_id);
        const placeholders = dishIds.map(() => '?').join(',');

        interface DishWithRestRow extends DishRow {
          restaurant_id: string;
          restaurant_name: string;
        }
        const [dishRows] = await pool.query<DishWithRestRow[]>(
          `SELECT d.id, d.category_id, d.name, d.description, d.price, d.currency, d.image_url, d.is_available, d.created_at,
                  r.id AS restaurant_id, r.name AS restaurant_name
           FROM dishes d
           INNER JOIN menu_categories mc ON mc.id = d.category_id
           INNER JOIN restaurants r ON r.id = mc.restaurant_id
           WHERE d.id IN (${placeholders})`,
          dishIds,
        );

        const [tagRows] = await pool.query<DishDietaryTagRow[]>(
          `SELECT ddt.dish_id, t.id AS tag_id, t.name AS tag_name
           FROM dish_dietary_tags ddt
           INNER JOIN dietary_tags t ON t.id = ddt.tag_id
           WHERE ddt.dish_id IN (${placeholders})`,
          dishIds,
        );

        const tagsByDish = new Map<string, DietaryTag[]>();
        for (const tag of tagRows) {
          const list = tagsByDish.get(tag.dish_id) ?? [];
          list.push({ id: tag.tag_id, name: tag.tag_name });
          tagsByDish.set(tag.dish_id, list);
        }

        const dishMap = new Map<string, DishWithRestRow>();
        for (const row of dishRows) {
          dishMap.set(row.id, row);
        }

        const results: FavoriteDish[] = [];
        for (const fav of favRows) {
          const row = dishMap.get(fav.dish_id);
          if (!row) {
            continue;
          }
          results.push({
            savedAt: toIsoString(fav.created_at),
            dish: {
              id: row.id,
              name: row.name,
              description: row.description,
              price: toNumber(row.price),
              currency: row.currency,
              imageUrl: row.image_url,
              isAvailable: toBoolean(row.is_available),
              dietaryTags: tagsByDish.get(row.id) ?? [],
              restaurant: {
                id: row.restaurant_id,
                name: row.restaurant_name,
              },
            },
          });
        }
        return results;
      } catch {
        markMysqlOffline();
      }
    }
  }

  const store = getDemoStore();
  const userFavs = store.favoriteDishes
    .filter((item) => item.userId === userId)
    .sort((a, b) => b.savedAt.localeCompare(a.savedAt));

  const results: FavoriteDish[] = [];
  for (const fav of userFavs) {
    const dishRec = store.dishes.find((d) => d.id === fav.dishId);
    if (!dishRec) {
      continue;
    }
    const cat = store.categories.find((c) => c.id === dishRec.categoryId);
    const rest = cat
      ? store.restaurants.find((r) => r.id === cat.restaurantId)
      : undefined;
    if (!rest) {
      continue;
    }
    const dish = buildDemoDish(store, dishRec);
    results.push({
      savedAt: fav.savedAt,
      dish: {
        id: dish.id,
        name: dish.name,
        description: dish.description,
        price: dish.price,
        currency: dish.currency,
        imageUrl: dish.imageUrl,
        isAvailable: dish.isAvailable,
        dietaryTags: dish.dietaryTags,
        restaurant: {
          id: rest.id,
          name: rest.name,
        },
      },
    });
  }
  return results;
}

export async function toggleFavoriteDish(
  userId: string,
  dishId: string,
): Promise<{ saved: boolean } | null> {
  if (await isMysqlActive()) {
    const pool = getCoordPool();
    if (pool) {
      try {
        const [dishRows] = await pool.query<DishRow[]>(
          `SELECT id, category_id, name, description, price, currency, image_url, is_available, created_at
           FROM dishes
           WHERE id = ?
           LIMIT 1`,
          [dishId],
        );
        if (dishRows.length === 0) {
          return null;
        }
        const [existing] = await pool.query<FavoriteDishRow[]>(
          `SELECT dish_id, created_at
           FROM user_favorites_dishes
           WHERE user_id = ? AND dish_id = ?
           LIMIT 1`,
          [userId, dishId],
        );
        if (existing.length > 0) {
          await pool.execute<ResultSetHeader>(
            `DELETE FROM user_favorites_dishes WHERE user_id = ? AND dish_id = ?`,
            [userId, dishId],
          );
          return { saved: false };
        }
        await pool.execute<ResultSetHeader>(
          `INSERT INTO user_favorites_dishes (user_id, dish_id) VALUES (?, ?)`,
          [userId, dishId],
        );
        return { saved: true };
      } catch {
        markMysqlOffline();
      }
    }
  }

  const store = getDemoStore();
  const dishExists = store.dishes.some((d) => d.id === dishId);
  if (!dishExists) {
    return null;
  }

  const existingIndex = store.favoriteDishes.findIndex(
    (item) => item.userId === userId && item.dishId === dishId,
  );
  if (existingIndex >= 0) {
    store.favoriteDishes.splice(existingIndex, 1);
    return { saved: false };
  }

  store.favoriteDishes.push({
    userId,
    dishId,
    savedAt: new Date().toISOString(),
  });
  return { saved: true };
}

export async function insertAnalyticsEvent(input: {
  restaurantId: string;
  userId: string | null;
  eventType: AnalyticsEventType;
}): Promise<boolean> {
  if (await isMysqlActive()) {
    const pool = getCoordPool();
    if (pool) {
      try {
        const [restRows] = await pool.query<RestaurantRow[]>(
          `SELECT id, owner_id, name, description, cover_image_url, phone, email, rating, review_count, status, created_at, updated_at
           FROM restaurants
           WHERE id = ?
           LIMIT 1`,
          [input.restaurantId],
        );
        if (restRows.length === 0) {
          return false;
        }
        await pool.execute<ResultSetHeader>(
          `INSERT INTO analytics_events (restaurant_id, user_id, event_type)
           VALUES (?, ?, ?)`,
          [input.restaurantId, input.userId, input.eventType],
        );
        return true;
      } catch {
        markMysqlOffline();
      }
    }
  }

  const store = getDemoStore();
  const exists = store.restaurants.some((r) => r.id === input.restaurantId);
  if (!exists) {
    return false;
  }
  store.analyticsEvents.push({
    id: store.nextAnalyticsId++,
    restaurantId: input.restaurantId,
    userId: input.userId,
    eventType: input.eventType,
    createdAt: new Date().toISOString(),
  });
  return true;
}

export async function getRestaurantAnalyticsSummary(
  restaurantId: string,
): Promise<AnalyticsSummary> {
  const counts = new Map<AnalyticsEventType, number>([
    ['view_pin', 0],
    ['view_menu', 0],
    ['click_navigation', 0],
    ['save', 0],
  ]);

  if (await isMysqlActive()) {
    const pool = getCoordPool();
    if (pool) {
      try {
        const [rows] = await pool.query<AnalyticsRow[]>(
          `SELECT event_type, COUNT(*) AS event_count
           FROM analytics_events
           WHERE restaurant_id = ?
           GROUP BY event_type`,
          [restaurantId],
        );
        for (const row of rows) {
          if (isAnalyticsEventType(row.event_type)) {
            counts.set(row.event_type, toNumber(row.event_count));
          }
        }
        const byType: AnalyticsEventCount[] = Array.from(counts.entries()).map(
          ([eventType, count]) => ({ eventType, count }),
        );
        const total = byType.reduce((acc, item) => acc + item.count, 0);
        return { restaurantId, total, byType };
      } catch {
        markMysqlOffline();
      }
    }
  }

  const store = getDemoStore();
  for (const event of store.analyticsEvents) {
    if (event.restaurantId === restaurantId) {
      counts.set(event.eventType, (counts.get(event.eventType) ?? 0) + 1);
    }
  }

  const byType: AnalyticsEventCount[] = Array.from(counts.entries()).map(
    ([eventType, count]) => ({ eventType, count }),
  );
  const total = byType.reduce((acc, item) => acc + item.count, 0);

  return {
    restaurantId,
    total,
    byType,
  };
}
