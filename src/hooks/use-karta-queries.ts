'use client';

import {
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import type {
  ActionResult,
  AnalyticsSummary,
  AuditDecisionInput,
  AuditLogEntry,
  AuthSession,
  BusinessHour,
  CreateCategoryInput,
  CreateDishInput,
  CreateRestaurantInput,
  Cuisine,
  DataSourceMode,
  DeleteResult,
  DietaryTag,
  Dish,
  FavoriteDish,
  FavoritePlace,
  LoginInput,
  MenuCategory,
  NearbyQueryInput,
  NearbyResponse,
  RegisterInput,
  Restaurant,
  RestaurantAuditDecision,
  RestaurantAuditNotice,
  RestaurantLocation,
  RestaurantMenu,
  ReviewRestaurant,
  ToggleResult,
  TrackAnalyticsInput,
  UpdateCategoryInput,
  UpdateDishInput,
  UpdateRestaurantInput,
  UpsertHoursInput,
  UpsertLocationInput,
  UserRole,
} from '@/types/karta';
import {
  getCurrentUserAction,
  getDbStatusAction,
  getRecentAuditLogsAction,
  loginAction,
  logoutAction,
  registerAction,
  switchDemoRoleAction,
} from '@/actions/auth.actions';
import {
  getCuisinesAction,
  getDietaryTagsAction,
  getNearbyRestaurantsAction,
  getRestaurantDetailAction,
  getRestaurantMenuAction,
} from '@/actions/catalog.actions';
import {
  createCategoryAction,
  createDishAction,
  createRestaurantAction,
  deleteCategoryAction,
  deleteDishAction,
  deleteRestaurantAction,
  getAdminPendingReviewAction,
  getMyAuditNoticesAction,
  getMyRestaurantsAction,
  getOwnedMenuAction,
  submitAuditDecisionAction,
  submitRestaurantAction,
  toggleDishAvailabilityAction,
  updateCategoryAction,
  updateDishAction,
  updateRestaurantAction,
  upsertHoursAction,
  upsertLocationAction,
} from '@/actions/owner.actions';
import {
  getFavoriteDishesAction,
  getFavoritePlacesAction,
  getRestaurantAnalyticsAction,
  toggleFavoriteDishAction,
  toggleFavoritePlaceAction,
  trackAnalyticsEventAction,
} from '@/actions/interaction.actions';

export function unwrapAction<T>(result: ActionResult<T>): T {
  if (!result.ok) {
    throw new Error(result.message);
  }
  return result.data;
}

export const kartaKeys = {
  dbStatus: ['dbStatus'] as const,
  currentUser: ['currentUser'] as const,
  auditLogs: (limit = 25) => ['auditLogs', limit] as const,
  auditLogsPrefix: ['auditLogs'] as const,
  cuisines: ['cuisines'] as const,
  dietaryTags: ['dietaryTags'] as const,
  nearby: (query: NearbyQueryInput) => ['nearby', query] as const,
  nearbyPrefix: ['nearby'] as const,
  restaurant: (id: string) => ['restaurant', id] as const,
  restaurantPrefix: ['restaurant'] as const,
  menu: (id: string) => ['menu', id] as const,
  menuPrefix: ['menu'] as const,
  ownedMenu: (id: string) => ['ownedMenu', id] as const,
  ownedMenuPrefix: ['ownedMenu'] as const,
  favoritePlaces: ['favoritePlaces'] as const,
  favoriteDishes: ['favoriteDishes'] as const,
  myRestaurants: ['myRestaurants'] as const,
  myAuditNotices: ['myAuditNotices'] as const,
  analytics: (id: string) => ['analytics', id] as const,
  analyticsPrefix: ['analytics'] as const,
  adminReview: ['adminReview'] as const,
};

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

export function useDbStatusQuery() {
  return useQuery<{ dataSource: DataSourceMode; connected: boolean }, Error>({
    queryKey: kartaKeys.dbStatus,
    queryFn: async () => unwrapAction(await getDbStatusAction()),
    staleTime: 15_000,
    refetchInterval: 30_000,
  });
}

export function useCurrentUserQuery() {
  return useQuery<AuthSession | null, Error>({
    queryKey: kartaKeys.currentUser,
    queryFn: async () => unwrapAction(await getCurrentUserAction()),
  });
}

export function useRecentAuditLogsQuery(limit = 10, enabled = true) {
  return useQuery<AuditLogEntry[], Error>({
    queryKey: kartaKeys.auditLogs(limit),
    queryFn: async () => unwrapAction(await getRecentAuditLogsAction(limit)),
    enabled,
  });
}

export function useCuisinesQuery() {
  return useQuery<Cuisine[], Error>({
    queryKey: kartaKeys.cuisines,
    queryFn: async () => unwrapAction(await getCuisinesAction()),
    staleTime: 120_000,
  });
}

export function useDietaryTagsQuery() {
  return useQuery<DietaryTag[], Error>({
    queryKey: kartaKeys.dietaryTags,
    queryFn: async () => unwrapAction(await getDietaryTagsAction()),
    staleTime: 120_000,
  });
}

export function useNearbyRestaurantsQuery(query: NearbyQueryInput) {
  return useQuery<NearbyResponse, Error>({
    queryKey: kartaKeys.nearby(query),
    queryFn: async () => unwrapAction(await getNearbyRestaurantsAction(query)),
  });
}

export function useRestaurantDetailQuery(id: string) {
  return useQuery<Restaurant, Error>({
    queryKey: kartaKeys.restaurant(id),
    queryFn: async () => unwrapAction(await getRestaurantDetailAction(id)),
    enabled: id.trim().length > 0,
  });
}

export function useRestaurantMenuQuery(id: string) {
  return useQuery<RestaurantMenu, Error>({
    queryKey: kartaKeys.menu(id),
    queryFn: async () => unwrapAction(await getRestaurantMenuAction(id)),
    enabled: id.trim().length > 0,
  });
}

export function useOwnedMenuQuery(id: string, enabled = true) {
  return useQuery<RestaurantMenu, Error>({
    queryKey: kartaKeys.ownedMenu(id),
    queryFn: async () => unwrapAction(await getOwnedMenuAction(id)),
    enabled: enabled && id.trim().length > 0,
  });
}

export function useFavoritePlacesQuery(enabled: boolean) {
  return useQuery<FavoritePlace[], Error>({
    queryKey: kartaKeys.favoritePlaces,
    queryFn: async () => unwrapAction(await getFavoritePlacesAction()),
    enabled,
  });
}

export function useFavoriteDishesQuery(enabled: boolean) {
  return useQuery<FavoriteDish[], Error>({
    queryKey: kartaKeys.favoriteDishes,
    queryFn: async () => unwrapAction(await getFavoriteDishesAction()),
    enabled,
  });
}

export function useMyRestaurantsQuery(enabled: boolean) {
  return useQuery<Restaurant[], Error>({
    queryKey: kartaKeys.myRestaurants,
    queryFn: async () => unwrapAction(await getMyRestaurantsAction()),
    enabled,
  });
}

export function useMyAuditNoticesQuery(enabled: boolean) {
  return useQuery<RestaurantAuditNotice[], Error>({
    queryKey: kartaKeys.myAuditNotices,
    queryFn: async () => unwrapAction(await getMyAuditNoticesAction()),
    enabled,
  });
}

export function useRestaurantAnalyticsQuery(id: string, enabled: boolean) {
  return useQuery<AnalyticsSummary, Error>({
    queryKey: kartaKeys.analytics(id),
    queryFn: async () => unwrapAction(await getRestaurantAnalyticsAction(id)),
    enabled: enabled && id.trim().length > 0,
  });
}

export function useAdminPendingReviewQuery(enabled: boolean) {
  return useQuery<ReviewRestaurant[], Error>({
    queryKey: kartaKeys.adminReview,
    queryFn: async () => unwrapAction(await getAdminPendingReviewAction()),
    enabled,
  });
}

// ---------------------------------------------------------------------------
// Auth & Role Switching Mutations
// ---------------------------------------------------------------------------

export function useLoginMutation() {
  const queryClient = useQueryClient();
  return useMutation<AuthSession, Error, LoginInput>({
    mutationFn: async (input) => unwrapAction(await loginAction(input)),
    onSuccess: (session) => {
      queryClient.setQueryData(kartaKeys.currentUser, session);
      void queryClient.invalidateQueries({ queryKey: kartaKeys.favoritePlaces });
      void queryClient.invalidateQueries({ queryKey: kartaKeys.favoriteDishes });
      void queryClient.invalidateQueries({ queryKey: kartaKeys.myRestaurants });
      void queryClient.invalidateQueries({ queryKey: kartaKeys.myAuditNotices });
      void queryClient.invalidateQueries({ queryKey: kartaKeys.adminReview });
      void queryClient.invalidateQueries({ queryKey: kartaKeys.auditLogsPrefix });
    },
  });
}

export function useRegisterMutation() {
  const queryClient = useQueryClient();
  return useMutation<AuthSession, Error, RegisterInput>({
    mutationFn: async (input) => unwrapAction(await registerAction(input)),
    onSuccess: (session) => {
      queryClient.setQueryData(kartaKeys.currentUser, session);
      void queryClient.invalidateQueries({ queryKey: kartaKeys.favoritePlaces });
      void queryClient.invalidateQueries({ queryKey: kartaKeys.favoriteDishes });
      void queryClient.invalidateQueries({ queryKey: kartaKeys.myRestaurants });
      void queryClient.invalidateQueries({ queryKey: kartaKeys.myAuditNotices });
      void queryClient.invalidateQueries({ queryKey: kartaKeys.adminReview });
      void queryClient.invalidateQueries({ queryKey: kartaKeys.auditLogsPrefix });
    },
  });
}

export function useLogoutMutation() {
  const queryClient = useQueryClient();
  return useMutation<{ ok: true }, Error, void>({
    mutationFn: async () => unwrapAction(await logoutAction()),
    onSuccess: () => {
      queryClient.setQueryData(kartaKeys.currentUser, null);
      queryClient.removeQueries({ queryKey: kartaKeys.favoritePlaces });
      queryClient.removeQueries({ queryKey: kartaKeys.favoriteDishes });
      queryClient.removeQueries({ queryKey: kartaKeys.myRestaurants });
      queryClient.removeQueries({ queryKey: kartaKeys.myAuditNotices });
      queryClient.removeQueries({ queryKey: kartaKeys.adminReview });
      void queryClient.invalidateQueries({ queryKey: kartaKeys.auditLogsPrefix });
    },
  });
}

export function useSwitchDemoRoleMutation() {
  const queryClient = useQueryClient();
  return useMutation<AuthSession, Error, UserRole>({
    mutationFn: async (role) => unwrapAction(await switchDemoRoleAction(role)),
    onSuccess: (session) => {
      queryClient.setQueryData(kartaKeys.currentUser, session);
      void queryClient.invalidateQueries({ queryKey: kartaKeys.favoritePlaces });
      void queryClient.invalidateQueries({ queryKey: kartaKeys.favoriteDishes });
      void queryClient.invalidateQueries({ queryKey: kartaKeys.myRestaurants });
      void queryClient.invalidateQueries({ queryKey: kartaKeys.myAuditNotices });
      void queryClient.invalidateQueries({ queryKey: kartaKeys.ownedMenuPrefix });
      void queryClient.invalidateQueries({ queryKey: kartaKeys.analyticsPrefix });
      void queryClient.invalidateQueries({ queryKey: kartaKeys.adminReview });
      void queryClient.invalidateQueries({ queryKey: kartaKeys.auditLogsPrefix });
    },
  });
}

// ---------------------------------------------------------------------------
// Favorites & Analytics Mutations (with Optimistic Updates)
// ---------------------------------------------------------------------------

export interface ToggleFavoritePlaceVariables {
  restaurantId: string;
  preview?: FavoritePlace['restaurant'];
}

interface FavoritePlacesRollbackContext {
  previous: FavoritePlace[] | undefined;
}

export function useToggleFavoritePlaceMutation() {
  const queryClient = useQueryClient();
  return useMutation<
    ToggleResult,
    Error,
    ToggleFavoritePlaceVariables,
    FavoritePlacesRollbackContext
  >({
    mutationFn: async ({ restaurantId }) =>
      unwrapAction(await toggleFavoritePlaceAction(restaurantId)),
    onMutate: async ({ restaurantId, preview }) => {
      await queryClient.cancelQueries({ queryKey: kartaKeys.favoritePlaces });
      const previous = queryClient.getQueryData<FavoritePlace[]>(
        kartaKeys.favoritePlaces,
      );

      if (previous !== undefined) {
        const exists = previous.some(
          (item) => item.restaurant.id === restaurantId,
        );
        if (exists) {
          queryClient.setQueryData<FavoritePlace[]>(
            kartaKeys.favoritePlaces,
            previous.filter((item) => item.restaurant.id !== restaurantId),
          );
        } else if (preview) {
          queryClient.setQueryData<FavoritePlace[]>(kartaKeys.favoritePlaces, [
            { savedAt: new Date().toISOString(), restaurant: preview },
            ...previous,
          ]);
        }
      }

      return { previous };
    },
    onError: (_error, _variables, context) => {
      if (context?.previous !== undefined) {
        queryClient.setQueryData(kartaKeys.favoritePlaces, context.previous);
      }
    },
    onSettled: (_data, _error, { restaurantId }) => {
      void queryClient.invalidateQueries({ queryKey: kartaKeys.favoritePlaces });
      void queryClient.invalidateQueries({
        queryKey: kartaKeys.analytics(restaurantId),
      });
    },
  });
}

export interface ToggleFavoriteDishVariables {
  dishId: string;
  preview?: FavoriteDish['dish'];
}

interface FavoriteDishesRollbackContext {
  previous: FavoriteDish[] | undefined;
}

export function useToggleFavoriteDishMutation() {
  const queryClient = useQueryClient();
  return useMutation<
    ToggleResult,
    Error,
    ToggleFavoriteDishVariables,
    FavoriteDishesRollbackContext
  >({
    mutationFn: async ({ dishId }) =>
      unwrapAction(await toggleFavoriteDishAction(dishId)),
    onMutate: async ({ dishId, preview }) => {
      await queryClient.cancelQueries({ queryKey: kartaKeys.favoriteDishes });
      const previous = queryClient.getQueryData<FavoriteDish[]>(
        kartaKeys.favoriteDishes,
      );

      if (previous !== undefined) {
        const exists = previous.some((item) => item.dish.id === dishId);
        if (exists) {
          queryClient.setQueryData<FavoriteDish[]>(
            kartaKeys.favoriteDishes,
            previous.filter((item) => item.dish.id !== dishId),
          );
        } else if (preview) {
          queryClient.setQueryData<FavoriteDish[]>(kartaKeys.favoriteDishes, [
            { savedAt: new Date().toISOString(), dish: preview },
            ...previous,
          ]);
        }
      }

      return { previous };
    },
    onError: (_error, _variables, context) => {
      if (context?.previous !== undefined) {
        queryClient.setQueryData(kartaKeys.favoriteDishes, context.previous);
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: kartaKeys.favoriteDishes });
    },
  });
}

export function useTrackAnalyticsEventMutation() {
  const queryClient = useQueryClient();
  return useMutation<{ ok: true }, Error, TrackAnalyticsInput>({
    mutationFn: async (input) =>
      unwrapAction(await trackAnalyticsEventAction(input)),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({
        queryKey: kartaKeys.analytics(variables.restaurantId),
      });
    },
  });
}

// ---------------------------------------------------------------------------
// Owner Restaurant & Menu Mutations
// ---------------------------------------------------------------------------

export function useCreateRestaurantMutation() {
  const queryClient = useQueryClient();
  return useMutation<Restaurant, Error, CreateRestaurantInput>({
    mutationFn: async (input) =>
      unwrapAction(await createRestaurantAction(input)),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: kartaKeys.myRestaurants });
      void queryClient.invalidateQueries({ queryKey: kartaKeys.nearbyPrefix });
      void queryClient.invalidateQueries({ queryKey: kartaKeys.adminReview });
      void queryClient.invalidateQueries({ queryKey: kartaKeys.auditLogsPrefix });
    },
  });
}

export function useUpdateRestaurantMutation() {
  const queryClient = useQueryClient();
  return useMutation<Restaurant, Error, UpdateRestaurantInput>({
    mutationFn: async (input) =>
      unwrapAction(await updateRestaurantAction(input)),
    onSuccess: (updated) => {
      void queryClient.invalidateQueries({ queryKey: kartaKeys.myRestaurants });
      void queryClient.invalidateQueries({ queryKey: kartaKeys.nearbyPrefix });
      void queryClient.invalidateQueries({
        queryKey: kartaKeys.restaurant(updated.id),
      });
      void queryClient.invalidateQueries({ queryKey: kartaKeys.adminReview });
      void queryClient.invalidateQueries({ queryKey: kartaKeys.auditLogsPrefix });
    },
  });
}

export function useDeleteRestaurantMutation() {
  const queryClient = useQueryClient();
  return useMutation<DeleteResult, Error, string>({
    mutationFn: async (restaurantId) =>
      unwrapAction(await deleteRestaurantAction(restaurantId)),
    onSuccess: (_result, restaurantId) => {
      void queryClient.invalidateQueries({ queryKey: kartaKeys.myRestaurants });
      void queryClient.invalidateQueries({ queryKey: kartaKeys.nearbyPrefix });
      queryClient.removeQueries({
        queryKey: kartaKeys.restaurant(restaurantId),
      });
      void queryClient.invalidateQueries({ queryKey: kartaKeys.adminReview });
      void queryClient.invalidateQueries({ queryKey: kartaKeys.auditLogsPrefix });
    },
  });
}

export function useUpsertLocationMutation() {
  const queryClient = useQueryClient();
  return useMutation<RestaurantLocation, Error, UpsertLocationInput>({
    mutationFn: async (input) =>
      unwrapAction(await upsertLocationAction(input)),
    onSuccess: (_location, variables) => {
      void queryClient.invalidateQueries({ queryKey: kartaKeys.myRestaurants });
      void queryClient.invalidateQueries({ queryKey: kartaKeys.nearbyPrefix });
      void queryClient.invalidateQueries({
        queryKey: kartaKeys.restaurant(variables.restaurantId),
      });
      void queryClient.invalidateQueries({ queryKey: kartaKeys.adminReview });
      void queryClient.invalidateQueries({ queryKey: kartaKeys.auditLogsPrefix });
    },
  });
}

export function useUpsertHoursMutation() {
  const queryClient = useQueryClient();
  return useMutation<BusinessHour[], Error, UpsertHoursInput>({
    mutationFn: async (input) => unwrapAction(await upsertHoursAction(input)),
    onSuccess: (_hours, variables) => {
      void queryClient.invalidateQueries({ queryKey: kartaKeys.myRestaurants });
      void queryClient.invalidateQueries({ queryKey: kartaKeys.nearbyPrefix });
      void queryClient.invalidateQueries({
        queryKey: kartaKeys.restaurant(variables.restaurantId),
      });
      void queryClient.invalidateQueries({ queryKey: kartaKeys.adminReview });
      void queryClient.invalidateQueries({ queryKey: kartaKeys.auditLogsPrefix });
    },
  });
}

export function useSubmitRestaurantMutation() {
  const queryClient = useQueryClient();
  return useMutation<Restaurant, Error, string>({
    mutationFn: async (restaurantId) =>
      unwrapAction(await submitRestaurantAction(restaurantId)),
    onSuccess: (updated) => {
      void queryClient.invalidateQueries({ queryKey: kartaKeys.myRestaurants });
      void queryClient.invalidateQueries({ queryKey: kartaKeys.nearbyPrefix });
      void queryClient.invalidateQueries({
        queryKey: kartaKeys.restaurant(updated.id),
      });
      void queryClient.invalidateQueries({ queryKey: kartaKeys.adminReview });
      void queryClient.invalidateQueries({ queryKey: kartaKeys.auditLogsPrefix });
    },
  });
}

export function useCreateCategoryMutation() {
  const queryClient = useQueryClient();
  return useMutation<MenuCategory, Error, CreateCategoryInput>({
    mutationFn: async (input) =>
      unwrapAction(await createCategoryAction(input)),
    onSuccess: (_category, variables) => {
      void queryClient.invalidateQueries({
        queryKey: kartaKeys.ownedMenu(variables.restaurantId),
      });
      void queryClient.invalidateQueries({
        queryKey: kartaKeys.menu(variables.restaurantId),
      });
      void queryClient.invalidateQueries({ queryKey: kartaKeys.auditLogsPrefix });
    },
  });
}

export function useUpdateCategoryMutation(restaurantId: string) {
  const queryClient = useQueryClient();
  return useMutation<MenuCategory, Error, UpdateCategoryInput>({
    mutationFn: async (input) =>
      unwrapAction(await updateCategoryAction(input)),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: kartaKeys.ownedMenu(restaurantId),
      });
      void queryClient.invalidateQueries({
        queryKey: kartaKeys.menu(restaurantId),
      });
      void queryClient.invalidateQueries({ queryKey: kartaKeys.auditLogsPrefix });
    },
  });
}

export function useDeleteCategoryMutation(restaurantId: string) {
  const queryClient = useQueryClient();
  return useMutation<DeleteResult, Error, number>({
    mutationFn: async (categoryId) =>
      unwrapAction(await deleteCategoryAction(categoryId)),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: kartaKeys.ownedMenu(restaurantId),
      });
      void queryClient.invalidateQueries({
        queryKey: kartaKeys.menu(restaurantId),
      });
      void queryClient.invalidateQueries({ queryKey: kartaKeys.nearbyPrefix });
      void queryClient.invalidateQueries({ queryKey: kartaKeys.auditLogsPrefix });
    },
  });
}

export function useCreateDishMutation(restaurantId: string) {
  const queryClient = useQueryClient();
  return useMutation<Dish, Error, CreateDishInput>({
    mutationFn: async (input) => unwrapAction(await createDishAction(input)),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: kartaKeys.ownedMenu(restaurantId),
      });
      void queryClient.invalidateQueries({
        queryKey: kartaKeys.menu(restaurantId),
      });
      void queryClient.invalidateQueries({ queryKey: kartaKeys.nearbyPrefix });
      void queryClient.invalidateQueries({ queryKey: kartaKeys.auditLogsPrefix });
    },
  });
}

export function useUpdateDishMutation(restaurantId: string) {
  const queryClient = useQueryClient();
  return useMutation<Dish, Error, UpdateDishInput>({
    mutationFn: async (input) => unwrapAction(await updateDishAction(input)),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: kartaKeys.ownedMenu(restaurantId),
      });
      void queryClient.invalidateQueries({
        queryKey: kartaKeys.menu(restaurantId),
      });
      void queryClient.invalidateQueries({ queryKey: kartaKeys.nearbyPrefix });
      void queryClient.invalidateQueries({ queryKey: kartaKeys.auditLogsPrefix });
    },
  });
}

export function useDeleteDishMutation(restaurantId: string) {
  const queryClient = useQueryClient();
  return useMutation<DeleteResult, Error, string>({
    mutationFn: async (dishId) => unwrapAction(await deleteDishAction(dishId)),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: kartaKeys.ownedMenu(restaurantId),
      });
      void queryClient.invalidateQueries({
        queryKey: kartaKeys.menu(restaurantId),
      });
      void queryClient.invalidateQueries({ queryKey: kartaKeys.nearbyPrefix });
      void queryClient.invalidateQueries({ queryKey: kartaKeys.auditLogsPrefix });
    },
  });
}

export interface ToggleDishAvailabilityVariables {
  dishId: string;
  isAvailable: boolean;
}

interface OwnedMenuRollbackContext {
  previous: RestaurantMenu | undefined;
}

export function useToggleDishAvailabilityMutation(restaurantId: string) {
  const queryClient = useQueryClient();
  return useMutation<
    Dish,
    Error,
    ToggleDishAvailabilityVariables,
    OwnedMenuRollbackContext
  >({
    mutationFn: async ({ dishId, isAvailable }) =>
      unwrapAction(await toggleDishAvailabilityAction(dishId, isAvailable)),
    onMutate: async ({ dishId, isAvailable }) => {
      const ownedKey = kartaKeys.ownedMenu(restaurantId);
      await queryClient.cancelQueries({ queryKey: ownedKey });
      const previous = queryClient.getQueryData<RestaurantMenu>(ownedKey);

      if (previous) {
        const nextMenu: RestaurantMenu = {
          ...previous,
          categories: previous.categories.map((category) => ({
            ...category,
            dishes: category.dishes.map((dish) =>
              dish.id === dishId ? { ...dish, isAvailable } : dish,
            ),
          })),
        };
        queryClient.setQueryData<RestaurantMenu>(ownedKey, nextMenu);
      }

      return { previous };
    },
    onError: (_error, _variables, context) => {
      if (context?.previous !== undefined) {
        queryClient.setQueryData(
          kartaKeys.ownedMenu(restaurantId),
          context.previous,
        );
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({
        queryKey: kartaKeys.ownedMenu(restaurantId),
      });
      void queryClient.invalidateQueries({
        queryKey: kartaKeys.menu(restaurantId),
      });
      void queryClient.invalidateQueries({ queryKey: kartaKeys.nearbyPrefix });
      void queryClient.invalidateQueries({ queryKey: kartaKeys.auditLogsPrefix });
    },
  });
}

export function useSubmitAuditDecisionMutation() {
  const queryClient = useQueryClient();
  return useMutation<{ decision: RestaurantAuditDecision }, Error, AuditDecisionInput>({
    mutationFn: async (input) =>
      unwrapAction(await submitAuditDecisionAction(input)),
    onSuccess: (_result, variables) => {
      void queryClient.invalidateQueries({ queryKey: kartaKeys.adminReview });
      void queryClient.invalidateQueries({ queryKey: kartaKeys.myRestaurants });
      void queryClient.invalidateQueries({ queryKey: kartaKeys.myAuditNotices });
      void queryClient.invalidateQueries({ queryKey: kartaKeys.nearbyPrefix });
      void queryClient.invalidateQueries({
        queryKey: kartaKeys.restaurant(variables.restaurantId),
      });
      void queryClient.invalidateQueries({ queryKey: kartaKeys.auditLogsPrefix });
    },
  });
}
