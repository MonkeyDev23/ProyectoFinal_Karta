'use client';

import { useState, type FormEvent } from 'react';
import Image from 'next/image';
import { Button, Flex, Switch, Text } from '@radix-ui/themes';
import {
  Edit3,
  FolderPlus,
  Plus,
  Store,
  Trash2,
  UtensilsCrossed,
} from 'lucide-react';
import type { Dish, MenuCategory } from '@/types/karta';
import {
  KartaBadge,
  KartaCard,
  KartaEmptyState,
  KartaModal,
  KartaStackHeader,
} from '@/components/ui';
import {
  useCreateCategoryMutation,
  useCurrentUserQuery,
  useDeleteCategoryMutation,
  useDeleteDishMutation,
  useOwnedMenuQuery,
  useSwitchDemoRoleMutation,
  useToggleDishAvailabilityMutation,
} from '@/hooks/use-karta-queries';
import { canManageRestaurants, formatCurrencyMxn } from '@/lib/ui-helpers';
import { OwnerDishWizard } from '@/features/owner/OwnerDishWizard';

export interface OwnerMenuViewProps {
  restaurantId: string;
}

export function OwnerMenuView({ restaurantId }: OwnerMenuViewProps) {
  const { data: session, isLoading: loadingUser } = useCurrentUserQuery();
  const isOwner = canManageRestaurants(session?.user.role);

  const {
    data: menu,
    isLoading: loadingMenu,
    isError,
    error,
  } = useOwnedMenuQuery(restaurantId, isOwner);

  const switchRoleMutation = useSwitchDemoRoleMutation();
  const createCategoryMutation = useCreateCategoryMutation();
  const deleteCategoryMutation = useDeleteCategoryMutation(restaurantId);
  const deleteDishMutation = useDeleteDishMutation(restaurantId);
  const toggleAvailabilityMutation =
    useToggleDishAvailabilityMutation(restaurantId);

  const [newCategoryName, setNewCategoryName] = useState<string>('');
  const [feedbackError, setFeedbackError] = useState<string | null>(null);

  const [dishWizardOpen, setDishWizardOpen] = useState<boolean>(false);
  const [dishWizardCategoryId, setDishWizardCategoryId] = useState<
    number | null
  >(null);
  const [editingDish, setEditingDish] = useState<Dish | null>(null);

  const [deletingCategory, setDeletingCategory] =
    useState<MenuCategory | null>(null);
  const [deletingDish, setDeletingDish] = useState<Dish | null>(null);

  const handleCreateCategory = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = newCategoryName.trim();
    if (trimmed.length < 2) {
      setFeedbackError('Escribe un nombre de al menos 2 caracteres.');
      return;
    }
    setFeedbackError(null);
    createCategoryMutation.mutate(
      {
        restaurantId,
        name: trimmed,
        displayOrder: menu?.categories.length ?? 0,
      },
      {
        onSuccess: () => setNewCategoryName(''),
        onError: (err) => setFeedbackError(err.message),
      },
    );
  };

  const openCreateDish = (categoryId: number) => {
    setEditingDish(null);
    setDishWizardCategoryId(categoryId);
    setDishWizardOpen(true);
  };

  const openEditDish = (dish: Dish) => {
    setEditingDish(dish);
    setDishWizardCategoryId(dish.categoryId);
    setDishWizardOpen(true);
  };

  const confirmDeleteCategory = () => {
    if (!deletingCategory) return;
    setFeedbackError(null);
    deleteCategoryMutation.mutate(deletingCategory.id, {
      onSuccess: () => setDeletingCategory(null),
      onError: (err) => setFeedbackError(err.message),
    });
  };

  const confirmDeleteDish = () => {
    if (!deletingDish) return;
    setFeedbackError(null);
    deleteDishMutation.mutate(deletingDish.id, {
      onSuccess: () => setDeletingDish(null),
      onError: (err) => setFeedbackError(err.message),
    });
  };

  return (
    <div className="flex min-h-full flex-col">
      <KartaStackHeader
        title={menu?.restaurantName ?? 'Gestor de menú'}
        subtitle="Categorías y platillos"
        backHref="/owner"
      />

      <div className="flex-1 space-y-4 p-4 pb-6">
        {loadingUser ? (
          <div className="space-y-3">
            <div className="h-14 animate-pulse rounded-2xl bg-[#1E2023]" />
            <div className="h-32 animate-pulse rounded-2xl bg-[#1E2023]" />
          </div>
        ) : !isOwner ? (
          <KartaEmptyState
            icon={<Store size={22} />}
            title="Permisos de propietario requeridos"
            description="Cambia a modo Dueño para gestionar categorías y disponibilidad de platillos."
            action={
              <Button
                type="button"
                variant="solid"
                color="tomato"
                size="2"
                radius="large"
                loading={switchRoleMutation.isPending}
                onClick={() => switchRoleMutation.mutate('owner')}
                style={{
                  backgroundColor: '#F96F62',
                  color: '#FFFFFF',
                  cursor: 'pointer',
                }}
              >
                Cambiar a modo Dueño
              </Button>
            }
          />
        ) : (
          <>
            {feedbackError ? (
              <div
                role="alert"
                className="rounded-xl border border-[#F96F62]/40 bg-[#F96F62]/12 px-3 py-2.5 text-[12px] text-[#FFA399]"
              >
                {feedbackError}
              </div>
            ) : null}

            {/* Inline New Category Form */}
            <KartaCard padding="sm">
              <form
                onSubmit={handleCreateCategory}
                className="flex items-center gap-2"
              >
                <div className="relative flex-1">
                  <FolderPlus
                    size={15}
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#9499A1]"
                  />
                  <input
                    type="text"
                    value={newCategoryName}
                    onChange={(e) => setNewCategoryName(e.target.value)}
                    placeholder="Nueva categoría (ej. Tacos, Bebidas)..."
                    aria-label="Nombre de nueva categoría"
                    className="h-10 w-full rounded-xl border border-white/[0.08] bg-[#141517] pl-9 pr-3 text-[13px] text-[#F1F2F4] placeholder:text-[#9499A1] outline-none focus:border-[#F96F62]"
                  />
                </div>

                <Button
                  type="submit"
                  variant="solid"
                  color="tomato"
                  size="2"
                  radius="large"
                  loading={createCategoryMutation.isPending}
                  style={{
                    backgroundColor: '#F96F62',
                    color: '#FFFFFF',
                    cursor: 'pointer',
                  }}
                >
                  <Plus size={14} />
                  <span>Crear</span>
                </Button>
              </form>
            </KartaCard>

            {isError ? (
              <KartaEmptyState
                compact
                icon={<UtensilsCrossed size={20} />}
                title="No se pudo cargar el menú"
                description={error.message}
              />
            ) : loadingMenu ? (
              <div className="space-y-3">
                <div className="h-36 animate-pulse rounded-2xl bg-[#1E2023]" />
                <div className="h-36 animate-pulse rounded-2xl bg-[#1E2023]" />
              </div>
            ) : !menu || menu.categories.length === 0 ? (
              <KartaEmptyState
                icon={<UtensilsCrossed size={22} />}
                title="Tu menú aún está vacío"
                description="Crea tu primera categoría arriba para empezar a agregar platillos con precio y etiquetas."
              />
            ) : (
              <div className="space-y-4">
                {menu.categories.map((category) => (
                  <KartaCard
                    key={category.id}
                    padding="md"
                    className="space-y-3"
                  >
                    {/* Category Header */}
                    <Flex align="center" justify="between" gap="2">
                      <div className="min-w-0">
                        <Text
                          as="p"
                          size="3"
                          weight="bold"
                          className="truncate text-[#F1F2F4]"
                        >
                          {category.name}
                        </Text>
                        <Text as="p" size="1" className="text-[#9499A1]">
                          {category.dishes.length}{' '}
                          {category.dishes.length === 1
                            ? 'platillo'
                            : 'platillos'}
                        </Text>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <Button
                          type="button"
                          variant="soft"
                          color="tomato"
                          size="1"
                          radius="full"
                          onClick={() => openCreateDish(category.id)}
                          style={{
                            backgroundColor: 'rgba(249, 111, 98, 0.16)',
                            color: '#F96F62',
                            cursor: 'pointer',
                          }}
                        >
                          <Plus size={12} />
                          <span>Platillo</span>
                        </Button>

                        <button
                          type="button"
                          onClick={() => setDeletingCategory(category)}
                          aria-label={`Eliminar categoría ${category.name}`}
                          className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-white/[0.08] bg-[#141517] text-[#9499A1] transition-colors hover:border-[#F96F62]/50 hover:text-[#F96F62]"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </Flex>

                    {/* Dishes in Category */}
                    {category.dishes.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-white/[0.10] bg-[#141517] px-3 py-4 text-center">
                        <Text size="1" className="text-[#9499A1]">
                          Sin platillos aún. Usa &ldquo;+ Platillo&rdquo; para
                          agregar uno.
                        </Text>
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {category.dishes.map((dish) => (
                          <div
                            key={dish.id}
                            className="rounded-[14px] border border-white/[0.08] bg-[#141517] p-3"
                          >
                            <div className="flex items-start gap-3">
                              <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-[10px] bg-[#141517]">
                                {dish.imageUrl ? (
                                  <Image
                                    src={dish.imageUrl}
                                    alt={dish.name}
                                    fill
                                    sizes="64px"
                                    className="object-cover"
                                  />
                                ) : (
                                  <div className="flex h-full w-full items-center justify-center text-[#9499A1]">
                                    <UtensilsCrossed size={16} />
                                  </div>
                                )}
                              </div>

                              <div className="min-w-0 flex-1">
                                <Flex align="start" justify="between" gap="2">
                                  <div className="min-w-0 flex-1">
                                    <Text
                                      as="p"
                                      size="2"
                                      weight="bold"
                                      className="truncate text-[#F1F2F4]"
                                    >
                                      {dish.name}
                                    </Text>
                                    <Text
                                      as="p"
                                      size="2"
                                      weight="bold"
                                      className="text-[#F96F62]"
                                    >
                                      {formatCurrencyMxn(dish.price)}
                                    </Text>
                                  </div>

                                  <div className="flex shrink-0 items-center gap-1.5">
                                    <span className="text-[10px] font-medium text-[#9499A1]">
                                      {dish.isAvailable ? 'Activo' : 'Agotado'}
                                    </span>
                                    <Switch
                                      color="tomato"
                                      radius="full"
                                      size="1"
                                      aria-label={`Disponibilidad de ${dish.name}`}
                                      checked={dish.isAvailable}
                                      onCheckedChange={(checked) =>
                                        toggleAvailabilityMutation.mutate({
                                          dishId: dish.id,
                                          isAvailable: checked,
                                        })
                                      }
                                      style={{ cursor: 'pointer' }}
                                    />
                                  </div>
                                </Flex>

                                {dish.dietaryTags.length > 0 ? (
                                  <div className="mt-1.5 flex flex-wrap gap-1">
                                    {dish.dietaryTags.map((tag) => (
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

                                <div className="mt-2.5 flex items-center justify-end gap-1.5 border-t border-white/[0.08] pt-2">
                                  <button
                                    type="button"
                                    onClick={() => openEditDish(dish)}
                                    className="inline-flex items-center gap-1 rounded-lg border border-white/[0.08] bg-[#1E2023] px-2.5 py-1 text-[11px] font-semibold text-[#F1F2F4] hover:border-white/[0.16] cursor-pointer"
                                  >
                                    <Edit3 size={11} />
                                    <span>Editar</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setDeletingDish(dish)}
                                    className="inline-flex items-center gap-1 rounded-lg border border-white/[0.08] bg-[#1E2023] px-2.5 py-1 text-[11px] font-semibold text-[#9499A1] hover:border-[#F96F62]/50 hover:text-[#F96F62] cursor-pointer"
                                  >
                                    <Trash2 size={11} />
                                    <span>Eliminar</span>
                                  </button>
                                </div>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </KartaCard>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      <OwnerDishWizard
        open={dishWizardOpen}
        onOpenChange={setDishWizardOpen}
        restaurantId={restaurantId}
        categoryId={dishWizardCategoryId}
        dish={editingDish}
      />

      <KartaModal
        open={deletingCategory !== null}
        onOpenChange={(open) => {
          if (!open) setDeletingCategory(null);
        }}
        title="Eliminar categoría"
        description="Se eliminarán también todos los platillos dentro de esta categoría."
        maxWidth="sm"
        footer={
          <>
            <Button
              type="button"
              variant="soft"
              color="gray"
              size="2"
              radius="large"
              onClick={() => setDeletingCategory(null)}
              disabled={deleteCategoryMutation.isPending}
              style={{
                backgroundColor: '#1E2023',
                color: '#F1F2F4',
                cursor: 'pointer',
              }}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant="solid"
              color="tomato"
              size="2"
              radius="large"
              loading={deleteCategoryMutation.isPending}
              onClick={confirmDeleteCategory}
              style={{
                backgroundColor: '#F96F62',
                color: '#FFFFFF',
                cursor: 'pointer',
              }}
            >
              Eliminar categoría
            </Button>
          </>
        }
      >
        <Text as="p" size="2" className="text-[#F1F2F4]">
          ¿Seguro que deseas eliminar{' '}
          <strong className="text-[#F96F62]">{deletingCategory?.name}</strong>?
        </Text>
      </KartaModal>

      <KartaModal
        open={deletingDish !== null}
        onOpenChange={(open) => {
          if (!open) setDeletingDish(null);
        }}
        title="Eliminar platillo"
        description="Esta acción retirará el platillo del menú permanentemente."
        maxWidth="sm"
        footer={
          <>
            <Button
              type="button"
              variant="soft"
              color="gray"
              size="2"
              radius="large"
              onClick={() => setDeletingDish(null)}
              disabled={deleteDishMutation.isPending}
              style={{
                backgroundColor: '#1E2023',
                color: '#F1F2F4',
                cursor: 'pointer',
              }}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant="solid"
              color="tomato"
              size="2"
              radius="large"
              loading={deleteDishMutation.isPending}
              onClick={confirmDeleteDish}
              style={{
                backgroundColor: '#F96F62',
                color: '#FFFFFF',
                cursor: 'pointer',
              }}
            >
              Eliminar platillo
            </Button>
          </>
        }
      >
        <Text as="p" size="2" className="text-[#F1F2F4]">
          ¿Seguro que deseas eliminar{' '}
          <strong className="text-[#F96F62]">{deletingDish?.name}</strong>?
        </Text>
      </KartaModal>
    </div>
  );
}
