// ============================================================================
// Karta — Strict Shared Domain & Action Contract (MySQL SPIDER Architecture)
// Shared across Server Actions, Data Layer, Feature Hooks, and UI Components.
// Zero loose types: strict TypeScript unions, interfaces, and discriminated results.
// ============================================================================

// ----------------------------------------------------------------------------
// 1. Enums, Const Tuples & Literal Union Types
// ----------------------------------------------------------------------------

export const USER_ROLES = ['explorer', 'owner', 'admin'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export type RegisterRole = 'explorer' | 'owner';

export const RESTAURANT_STATUSES = [
  'draft',
  'pending_review',
  'active',
  'suspended',
] as const;
export type RestaurantStatus = (typeof RESTAURANT_STATUSES)[number];

export const ANALYTICS_EVENT_TYPES = [
  'view_menu',
  'click_navigation',
  'save',
  'view_pin',
] as const;
export type AnalyticsEventType = (typeof ANALYTICS_EVENT_TYPES)[number];

export const RESTAURANT_AUDIT_DECISIONS = [
  'approved',
  'changes_requested',
  'rejected',
] as const;
export type RestaurantAuditDecision =
  (typeof RESTAURANT_AUDIT_DECISIONS)[number];

export const RESTAURANT_AUDIT_MISSING_ITEMS = [
  'description',
  'contact',
  'cuisine',
  'location',
  'hours',
  'menu',
  'images',
  'other',
] as const;
export type RestaurantAuditMissingItem =
  (typeof RESTAURANT_AUDIT_MISSING_ITEMS)[number];

export const REGION_KEYS = [
  'TIJUANA',
  'ROSARITO',
  'ENSENADA',
  'OTROS',
] as const;
export type RegionKey = (typeof REGION_KEYS)[number];

export const AUDIT_ACTION_TYPES = [
  'INSERT',
  'UPDATE',
  'DELETE',
  'LOGIN',
  'REGISTER',
  'ROLE_SWITCH',
  'DDL_CONFIG',
] as const;
export type AuditActionType = (typeof AUDIT_ACTION_TYPES)[number];

export const SPIDER_NODE_NAMES = [
  'srv_users_auth',
  'srv_users_profile',
  'srv_loc_tijuana',
  'srv_loc_rosarito',
  'srv_events_discovery',
  'srv_events_conversion',
  'srv_catalog_replica',
] as const;
export type SpiderNodeName = (typeof SPIDER_NODE_NAMES)[number];

export type DataSourceMode = 'mysql-spider' | 'demo-memory';

// ----------------------------------------------------------------------------
// 2. Action Result, Error & Strict JSON Types
// ----------------------------------------------------------------------------

export type ActionErrorCode =
  | 'VALIDATION_ERROR'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'DATABASE_ERROR'
  | 'INTERNAL_ERROR';

export interface ActionFailure {
  ok: false;
  code: ActionErrorCode;
  message: string;
  fieldErrors?: Record<string, string>;
}

export interface ActionSuccess<T> {
  ok: true;
  data: T;
}

export type ActionResult<T> = ActionSuccess<T> | ActionFailure;

export type JsonPrimitive = string | number | boolean | null;
export type JsonValue = JsonPrimitive | JsonObject | JsonValue[];
export interface JsonObject {
  [key: string]: JsonValue;
}

// ----------------------------------------------------------------------------
// 3. Domain Entities (Prisma Parity + MySQL SPIDER Fragmentation Fields)
// ----------------------------------------------------------------------------

export interface UserAuthFragment {
  id: string;
  email: string;
  role: UserRole;
  createdAt: string;
  updatedAt: string;
}

export interface UserProfileFragment {
  id: string;
  fullName: string;
  preferredBudget: number | null;
  avatarInitials: string;
  updatedAt: string;
}

export interface User {
  id: string;
  fullName: string;
  email: string;
  role: UserRole;
  preferredBudget: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface UserUnified extends User {
  avatarInitials: string;
}

export interface AuthSession {
  user: User;
  dataSource: DataSourceMode;
}

export interface Cuisine {
  id: number;
  name: string;
  iconUrl: string | null;
}

export interface DietaryTag {
  id: number;
  name: string;
}

export interface BusinessHour {
  id?: number;
  dayOfWeek: number;
  openTime: string;
  closeTime: string;
  isClosed: boolean;
}

export interface RestaurantLocation {
  id?: number;
  restaurantId?: string;
  regionKey: RegionKey;
  addressLine: string;
  neighborhood: string | null;
  zipCode: string | null;
  city: string | null;
  state: string | null;
  latitude: number;
  longitude: number;
  spiderNode?: SpiderNodeName;
}

export type Location = RestaurantLocation;

export interface AnalyticsEvent {
  id: number;
  restaurantId: string;
  userId: string | null;
  eventType: AnalyticsEventType;
  createdAt: string;
}

export interface Restaurant {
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
  isOpen: boolean;
  createdAt: string;
  updatedAt: string;
  location: RestaurantLocation | null;
  businessHours: BusinessHour[];
  cuisines: Cuisine[];
}

export type ReviewRestaurant = Restaurant & {
  owner: {
    id: string;
    fullName: string;
    email: string;
  } | null;
};

export interface RestaurantPin {
  id: string;
  name: string;
  description: string | null;
  rating: number;
  reviewCount: number;
  coverImageUrl: string | null;
  minPrice: number | null;
  distanceMeters: number;
  isOpen: boolean;
  regionKey: RegionKey;
  spiderNode: SpiderNodeName;
  location: {
    addressLine: string;
    neighborhood: string | null;
    city: string | null;
    state: string | null;
    regionKey: RegionKey;
    latitude: number;
    longitude: number;
  };
  cuisines: Cuisine[];
  hoursToday: {
    openTime: string;
    closeTime: string;
    isClosed: boolean;
  } | null;
}

export interface NearbyResponse {
  count: number;
  radiusMeters: number;
  dataSource: DataSourceMode;
  pins: RestaurantPin[];
}

export interface Dish {
  id: string;
  categoryId: number;
  name: string;
  description: string | null;
  price: number;
  currency: string;
  imageUrl: string | null;
  isAvailable: boolean;
  createdAt?: string;
  dietaryTags: DietaryTag[];
}

export interface MenuCategory {
  id: number;
  restaurantId: string;
  name: string;
  displayOrder: number;
  dishes: Dish[];
}

export interface RestaurantMenu {
  restaurantId: string;
  restaurantName: string;
  categories: MenuCategory[];
}

export interface FavoritePlace {
  savedAt: string;
  restaurant: {
    id: string;
    name: string;
    rating: number;
    reviewCount: number;
    status: RestaurantStatus;
    coverImageUrl: string | null;
    location: {
      addressLine: string;
      neighborhood: string | null;
      city: string | null;
      regionKey: RegionKey;
      latitude: number;
      longitude: number;
    } | null;
    cuisines: Cuisine[];
  };
}

export interface FavoriteDish {
  savedAt: string;
  dish: {
    id: string;
    name: string;
    description: string | null;
    price: number;
    currency: string;
    imageUrl: string | null;
    isAvailable: boolean;
    dietaryTags: DietaryTag[];
    restaurant: {
      id: string;
      name: string;
    };
  };
}

export interface AnalyticsEventCount {
  eventType: AnalyticsEventType;
  count: number;
}

export interface AnalyticsSummary {
  restaurantId: string;
  total: number;
  byType: AnalyticsEventCount[];
}

export interface RestaurantAuditNotice {
  id: string;
  ownerId: string;
  restaurantId: string | null;
  restaurantName: string;
  decision: RestaurantAuditDecision;
  reason: string;
  missingItems: RestaurantAuditMissingItem[];
  createdAt: string;
}

export interface AuditLogEntry {
  id: number;
  actorId: string | null;
  actorRole: UserRole | 'guest';
  actionType: AuditActionType;
  tableName: string;
  recordId: string;
  summary: string;
  createdAt: string;
}

// ----------------------------------------------------------------------------
// 4. Input DTOs & Mutation Result Contracts
// ----------------------------------------------------------------------------

export interface LoginInput {
  email: string;
  password: string;
}

export interface RegisterInput {
  fullName: string;
  email: string;
  password: string;
  role: RegisterRole;
}

export interface NearbyQueryInput {
  lat: number;
  lng: number;
  radius?: number;
  regionKey?: RegionKey | 'ALL';
  cuisineIds?: number[];
  dietaryTagIds?: number[];
  maxPrice?: number | null;
  q?: string;
  openNow?: boolean;
  limit?: number;
}

export interface CreateRestaurantInput {
  name: string;
  description?: string;
  coverImageUrl?: string | null;
  phone?: string;
  email?: string;
  cuisineIds?: number[];
}

export interface UpdateRestaurantInput {
  id: string;
  name?: string;
  description?: string | null;
  coverImageUrl?: string | null;
  phone?: string | null;
  email?: string | null;
  cuisineIds?: number[];
}

export interface UpsertLocationInput {
  restaurantId: string;
  regionKey: RegionKey;
  addressLine: string;
  neighborhood?: string;
  zipCode?: string;
  city?: string;
  state?: string;
  latitude: number;
  longitude: number;
}

export interface BusinessHourInput {
  dayOfWeek: number;
  openTime: string;
  closeTime: string;
  isClosed: boolean;
}

export interface UpsertHoursInput {
  restaurantId: string;
  hours: BusinessHourInput[];
}

export interface CreateCategoryInput {
  restaurantId: string;
  name: string;
  displayOrder?: number;
}

export interface UpdateCategoryInput {
  categoryId: number;
  name: string;
  displayOrder?: number;
}

export interface CreateDishInput {
  categoryId: number;
  name: string;
  description?: string;
  price: number;
  currency?: string;
  imageUrl?: string | null;
  isAvailable?: boolean;
  dietaryTagIds?: number[];
}

export interface UpdateDishInput {
  dishId: string;
  name?: string;
  description?: string | null;
  price?: number;
  currency?: string;
  imageUrl?: string | null;
  isAvailable?: boolean;
  dietaryTagIds?: number[];
}

export interface TrackAnalyticsInput {
  restaurantId: string;
  eventType: AnalyticsEventType;
}

export interface AuditDecisionInput {
  restaurantId: string;
  decision: RestaurantAuditDecision;
  reason: string;
  missingItems?: RestaurantAuditMissingItem[];
}

export interface ToggleResult {
  saved: boolean;
  id: string;
}

export interface DeleteResult {
  ok: true;
  deletedId: string;
}
