'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import { Switch, Text } from '@radix-ui/themes';
import { ImageIcon } from 'lucide-react';
import type { Dish } from '@/types/karta';
import {
  KartaBadge,
  KartaWizardModal,
  type KartaWizardStep,
} from '@/components/ui';
import {
  useCreateDishMutation,
  useDietaryTagsQuery,
  useUpdateDishMutation,
} from '@/hooks/use-karta-queries';

export interface OwnerDishWizardProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  restaurantId: string;
  categoryId: number | null;
  dish: Dish | null;
}

const DISH_STEPS: readonly KartaWizardStep[] = [
  {
    id: 'details',
    title: 'Platillo y precio',
    subtitle: 'Nombre, descripción y precio en MXN.',
  },
  {
    id: 'media',
    title: 'Imagen, dieta y disponibilidad',
    subtitle: 'Foto, etiquetas dietéticas y estado de venta.',
  },
] as const;

const UNSPLASH_DISH_PRESETS: readonly { label: string; url: string }[] = [
  {
    label: 'Tacos',
    url: 'https://images.unsplash.com/photo-1551504734-5ee1c4a1479b?auto=format&fit=crop&w=800&q=80',
  },
  {
    label: 'Mariscos',
    url: 'https://images.unsplash.com/photo-1559737558-2f5a35f4523b?auto=format&fit=crop&w=800&q=80',
  },
  {
    label: 'Ensalada',
    url: 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=800&q=80',
  },
  {
    label: 'Café / Postre',
    url: 'https://images.unsplash.com/photo-1509042239860-f550ce710b93?auto=format&fit=crop&w=800&q=80',
  },
] as const;

export function OwnerDishWizard({
  open,
  onOpenChange,
  restaurantId,
  categoryId,
  dish,
}: OwnerDishWizardProps) {
  const isEditing = dish !== null;
  const { data: dietaryTags = [] } = useDietaryTagsQuery();
  const createDishMutation = useCreateDishMutation(restaurantId);
  const updateDishMutation = useUpdateDishMutation(restaurantId);

  const [step, setStep] = useState<number>(0);
  const [name, setName] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [price, setPrice] = useState<string>('');
  const [imageUrl, setImageUrl] = useState<string>('');
  const [dietaryTagIds, setDietaryTagIds] = useState<number[]>([]);
  const [isAvailable, setIsAvailable] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setStep(0);
    setName(dish?.name ?? '');
    setDescription(dish?.description ?? '');
    setPrice(dish ? String(dish.price) : '');
    setImageUrl(dish?.imageUrl ?? '');
    setDietaryTagIds(dish ? dish.dietaryTags.map((tag) => tag.id) : []);
    setIsAvailable(dish ? dish.isAvailable : true);
    setErrorMessage(null);
  }, [open, dish]);

  const toggleDietaryTag = (tagId: number) => {
    setDietaryTagIds((prev) =>
      prev.includes(tagId)
        ? prev.filter((id) => id !== tagId)
        : [...prev, tagId],
    );
  };

  const parsedPrice = Number.parseFloat(price);
  const canAdvance =
    step === 0
      ? name.trim().length >= 2 &&
        Number.isFinite(parsedPrice) &&
        parsedPrice >= 0
      : true;

  const isSubmitting =
    createDishMutation.isPending || updateDishMutation.isPending;

  const handleSubmit = () => {
    setErrorMessage(null);
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      setErrorMessage('Ingresa un precio válido en MXN.');
      return;
    }

    if (isEditing && dish) {
      updateDishMutation.mutate(
        {
          dishId: dish.id,
          name: name.trim(),
          description: description.trim() || null,
          price: parsedPrice,
          currency: 'MXN',
          imageUrl: imageUrl.trim() || null,
          isAvailable,
          dietaryTagIds,
        },
        {
          onSuccess: () => onOpenChange(false),
          onError: (err) => setErrorMessage(err.message),
        },
      );
      return;
    }

    if (categoryId === null) {
      setErrorMessage('Selecciona una categoría válida.');
      return;
    }

    createDishMutation.mutate(
      {
        categoryId,
        name: name.trim(),
        description: description.trim() || undefined,
        price: parsedPrice,
        currency: 'MXN',
        imageUrl: imageUrl.trim() || null,
        isAvailable,
        dietaryTagIds,
      },
      {
        onSuccess: () => onOpenChange(false),
        onError: (err) => setErrorMessage(err.message),
      },
    );
  };

  const hasValidPreviewUrl =
    imageUrl.trim().startsWith('https://') ||
    imageUrl.trim().startsWith('http://') ||
    imageUrl.trim().startsWith('/');

  return (
    <KartaWizardModal
      open={open}
      onOpenChange={onOpenChange}
      title={isEditing ? 'Editar platillo' : 'Nuevo platillo'}
      steps={DISH_STEPS}
      currentStep={step}
      onStepChange={(next) => {
        setErrorMessage(null);
        setStep(next);
      }}
      canAdvance={canAdvance}
      isSubmitting={isSubmitting}
      submitLabel={isEditing ? 'Guardar cambios' : 'Agregar platillo'}
      onSubmit={handleSubmit}
    >
      <div className="space-y-4">
        {errorMessage ? (
          <div
            role="alert"
            className="rounded-xl border border-[#F96F62]/40 bg-[#F96F62]/12 px-3 py-2.5 text-[12px] text-[#FFA399]"
          >
            {errorMessage}
          </div>
        ) : null}

        {step === 0 ? (
          <div className="space-y-3.5">
            <div className="space-y-1.5">
              <label
                htmlFor="dish-name-input"
                className="block text-[12px] font-medium text-[#F1F2F4]"
              >
                Nombre del platillo *
              </label>
              <input
                id="dish-name-input"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej. Taco de pescado estilo Baja"
                className="h-10 w-full rounded-xl border border-white/[0.08] bg-[#141517] px-3 text-[13px] text-[#F1F2F4] placeholder:text-[#9499A1] outline-none focus:border-[#F96F62]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="dish-price-input"
                className="block text-[12px] font-medium text-[#F1F2F4]"
              >
                Precio (MXN) *
              </label>
              <input
                id="dish-price-input"
                type="number"
                min="0"
                step="0.5"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="145"
                className="h-10 w-full rounded-xl border border-white/[0.08] bg-[#141517] px-3 text-[13px] text-[#F1F2F4] placeholder:text-[#9499A1] outline-none focus:border-[#F96F62]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="dish-desc-input"
                className="block text-[12px] font-medium text-[#F1F2F4]"
              >
                Descripción
              </label>
              <textarea
                id="dish-desc-input"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Ingredientes principales, guarniciones o salsa..."
                className="w-full rounded-xl border border-white/[0.08] bg-[#141517] p-3 text-[13px] text-[#F1F2F4] placeholder:text-[#9499A1] outline-none focus:border-[#F96F62]"
              />
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="space-y-2">
              <label
                htmlFor="dish-image-input"
                className="block text-[12px] font-medium text-[#F1F2F4]"
              >
                URL de imagen
              </label>
              <input
                id="dish-image-input"
                type="url"
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="https://images.unsplash.com/..."
                className="h-10 w-full rounded-xl border border-white/[0.08] bg-[#141517] px-3 text-[13px] text-[#F1F2F4] placeholder:text-[#9499A1] outline-none focus:border-[#F96F62]"
              />

              <div className="flex flex-wrap gap-1.5">
                {UNSPLASH_DISH_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setImageUrl(preset.url)}
                    className="rounded-full border border-white/[0.08] bg-[#1E2023] px-2.5 py-1 text-[11px] font-medium text-[#F1F2F4] hover:border-[#F96F62] hover:text-[#F96F62] cursor-pointer"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <div className="relative h-32 w-full overflow-hidden rounded-[14px] border border-white/[0.08] bg-[#141517]">
                {hasValidPreviewUrl ? (
                  <Image
                    src={imageUrl.trim()}
                    alt={name || 'Vista previa del platillo'}
                    fill
                    sizes="(max-width: 540px) 100vw, 420px"
                    className="object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center gap-1 text-[#9499A1]">
                    <ImageIcon size={20} />
                    <span className="text-[11px]">
                      Vista previa de la foto del platillo
                    </span>
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <Text as="p" size="2" weight="medium" className="text-[#F1F2F4]">
                Etiquetas dietéticas
              </Text>
              <div className="flex flex-wrap gap-1.5">
                {dietaryTags.map((tag) => (
                  <KartaBadge
                    key={tag.id}
                    tone="coral"
                    size="sm"
                    active={dietaryTagIds.includes(tag.id)}
                    interactive
                    onClick={() => toggleDietaryTag(tag.id)}
                  >
                    {tag.name}
                  </KartaBadge>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-[14px] border border-white/[0.08] bg-[#1E2023] px-3.5 py-3">
              <div>
                <Text as="p" size="2" weight="bold" className="text-[#F1F2F4]">
                  Disponible en el menú
                </Text>
                <Text as="p" size="1" className="text-[#9499A1]">
                  Los clientes verán este platillo como activo hoy.
                </Text>
              </div>
              <Switch
                color="tomato"
                radius="full"
                checked={isAvailable}
                onCheckedChange={setIsAvailable}
                disabled={isSubmitting}
                style={{ cursor: 'pointer' }}
              />
            </div>
          </div>
        )}
      </div>
    </KartaWizardModal>
  );
}
