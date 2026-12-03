'use client';

import { useEffect, useState } from 'react';
import { Flex, Switch, Text } from '@radix-ui/themes';
import { MapPin, Server } from 'lucide-react';
import {
  REGION_KEYS,
  type BusinessHour,
  type RegionKey,
  type Restaurant,
} from '@/types/karta';
import {
  KartaBadge,
  KartaBusinessHoursEditor,
  KartaWizardModal,
  type KartaWizardStep,
} from '@/components/ui';
import {
  useCreateRestaurantMutation,
  useCuisinesQuery,
  useSubmitRestaurantMutation,
  useUpdateRestaurantMutation,
  useUpsertHoursMutation,
  useUpsertLocationMutation,
} from '@/hooks/use-karta-queries';
import { createDefaultWeekHours, REGION_LABELS } from '@/lib/ui-helpers';

export interface OwnerRestaurantWizardProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  restaurant: Restaurant | null;
}

const WIZARD_STEPS: readonly KartaWizardStep[] = [
  {
    id: 'basic',
    title: 'Datos básicos',
    subtitle: 'Nombre, contacto, portada y cocinas de tu local.',
  },
  {
    id: 'location',
    title: 'Ubicación SPIDER',
    subtitle: 'La región determina el nodo físico de Baja California.',
  },
  {
    id: 'hours',
    title: 'Horarios',
    subtitle: 'Define los días y horarios de atención.',
  },
  {
    id: 'summary',
    title: 'Resumen',
    subtitle: 'Verifica el nodo asignado antes de guardar.',
  },
] as const;

interface LocationPreset {
  label: string;
  regionKey: RegionKey;
  addressLine: string;
  neighborhood: string;
  zipCode: string;
  city: string;
  state: string;
  latitude: string;
  longitude: string;
}

const LOCATION_PRESETS: readonly LocationPreset[] = [
  {
    label: 'Zona Río Tijuana',
    regionKey: 'TIJUANA',
    addressLine: 'Paseo de los Héroes 9550',
    neighborhood: 'Zona Urbana Río Tijuana',
    zipCode: '22010',
    city: 'Tijuana',
    state: 'Baja California',
    latitude: '32.5262',
    longitude: '-117.0189',
  },
  {
    label: 'Playas de Rosarito',
    regionKey: 'ROSARITO',
    addressLine: 'Blvd. Benito Juárez 1240',
    neighborhood: 'Zona Centro',
    zipCode: '22700',
    city: 'Playas de Rosarito',
    state: 'Baja California',
    latitude: '32.3412',
    longitude: '-117.0568',
  },
] as const;

function buildHoursFromRestaurant(restaurant: Restaurant | null): BusinessHour[] {
  const defaults = createDefaultWeekHours();
  if (!restaurant || restaurant.businessHours.length === 0) {
    return defaults;
  }
  return defaults.map((fallback) => {
    const existing = restaurant.businessHours.find(
      (item) => item.dayOfWeek === fallback.dayOfWeek,
    );
    return existing ? { ...existing } : fallback;
  });
}

function resolveNodePreview(regionKey: RegionKey): {
  nodeName: string;
  description: string;
} {
  if (regionKey === 'TIJUANA') {
    return {
      nodeName: 'srv_loc_tijuana',
      description: 'Nodo 1 — Fragmento horizontal Norte (Tijuana)',
    };
  }
  return {
    nodeName: 'srv_loc_rosarito',
    description: 'Nodo 2 — Fragmento horizontal Costa/Sur (Rosarito / Ensenada)',
  };
}

export function OwnerRestaurantWizard({
  open,
  onOpenChange,
  restaurant,
}: OwnerRestaurantWizardProps) {
  const isEditing = restaurant !== null;
  const { data: cuisines = [] } = useCuisinesQuery();

  const createMutation = useCreateRestaurantMutation();
  const updateMutation = useUpdateRestaurantMutation();
  const upsertLocationMutation = useUpsertLocationMutation();
  const upsertHoursMutation = useUpsertHoursMutation();
  const submitMutation = useSubmitRestaurantMutation();

  const [step, setStep] = useState<number>(0);
  const [name, setName] = useState<string>(restaurant?.name ?? '');
  const [description, setDescription] = useState<string>(
    restaurant?.description ?? '',
  );
  const [phone, setPhone] = useState<string>(restaurant?.phone ?? '');
  const [email, setEmail] = useState<string>(restaurant?.email ?? '');
  const [coverImageUrl, setCoverImageUrl] = useState<string>(
    restaurant?.coverImageUrl ?? '',
  );
  const [cuisineIds, setCuisineIds] = useState<number[]>(
    restaurant ? restaurant.cuisines.map((c) => c.id) : [],
  );

  const [regionKey, setRegionKey] = useState<RegionKey>(
    restaurant?.location?.regionKey ?? 'TIJUANA',
  );
  const [addressLine, setAddressLine] = useState<string>(
    restaurant?.location?.addressLine ?? '',
  );
  const [neighborhood, setNeighborhood] = useState<string>(
    restaurant?.location?.neighborhood ?? '',
  );
  const [zipCode, setZipCode] = useState<string>(
    restaurant?.location?.zipCode ?? '',
  );
  const [city, setCity] = useState<string>(
    restaurant?.location?.city ?? 'Tijuana',
  );
  const [stateName, setStateName] = useState<string>(
    restaurant?.location?.state ?? 'Baja California',
  );
  const [latitude, setLatitude] = useState<string>(
    restaurant?.location ? String(restaurant.location.latitude) : '32.5174',
  );
  const [longitude, setLongitude] = useState<string>(
    restaurant?.location ? String(restaurant.location.longitude) : '-117.0250',
  );

  const [hours, setHours] = useState<BusinessHour[]>(() =>
    buildHoursFromRestaurant(restaurant),
  );
  const [submitForReview, setSubmitForReview] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setStep(0);
    setName(restaurant?.name ?? '');
    setDescription(restaurant?.description ?? '');
    setPhone(restaurant?.phone ?? '');
    setEmail(restaurant?.email ?? '');
    setCoverImageUrl(restaurant?.coverImageUrl ?? '');
    setCuisineIds(restaurant ? restaurant.cuisines.map((c) => c.id) : []);
    setRegionKey(restaurant?.location?.regionKey ?? 'TIJUANA');
    setAddressLine(restaurant?.location?.addressLine ?? '');
    setNeighborhood(restaurant?.location?.neighborhood ?? '');
    setZipCode(restaurant?.location?.zipCode ?? '');
    setCity(restaurant?.location?.city ?? 'Tijuana');
    setStateName(restaurant?.location?.state ?? 'Baja California');
    setLatitude(
      restaurant?.location ? String(restaurant.location.latitude) : '32.5174',
    );
    setLongitude(
      restaurant?.location ? String(restaurant.location.longitude) : '-117.0250',
    );
    setHours(buildHoursFromRestaurant(restaurant));
    setSubmitForReview(false);
    setErrorMessage(null);
  }, [open, restaurant]);

  const handleOpenChange = (nextOpen: boolean) => {
    onOpenChange(nextOpen);
  };

  const toggleCuisine = (id: number) => {
    setCuisineIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const applyPreset = (preset: LocationPreset) => {
    setRegionKey(preset.regionKey);
    setAddressLine(preset.addressLine);
    setNeighborhood(preset.neighborhood);
    setZipCode(preset.zipCode);
    setCity(preset.city);
    setStateName(preset.state);
    setLatitude(preset.latitude);
    setLongitude(preset.longitude);
  };

  const handleHourChange = (dayOfWeek: number, patch: Partial<BusinessHour>) => {
    setHours((prev) =>
      prev.map((item) =>
        item.dayOfWeek === dayOfWeek ? { ...item, ...patch } : item,
      ),
    );
  };

  const parsedLat = Number.parseFloat(latitude);
  const parsedLng = Number.parseFloat(longitude);

  const canAdvance = (() => {
    if (step === 0) {
      return name.trim().length >= 2;
    }
    if (step === 1) {
      return (
        addressLine.trim().length >= 4 &&
        Number.isFinite(parsedLat) &&
        parsedLat >= -90 &&
        parsedLat <= 90 &&
        Number.isFinite(parsedLng) &&
        parsedLng >= -180 &&
        parsedLng <= 180
      );
    }
    return true;
  })();

  const handleSubmit = async () => {
    setErrorMessage(null);
    setIsSaving(true);
    let currentActionLabel = 'guardar los datos básicos del restaurante';

    try {
      let targetRestaurantId = restaurant?.id ?? '';

      if (isEditing && restaurant) {
        await updateMutation.mutateAsync({
          id: restaurant.id,
          name: name.trim(),
          description: description.trim() || null,
          phone: phone.trim() || null,
          email: email.trim() || null,
          coverImageUrl: coverImageUrl.trim() || null,
          cuisineIds,
        });
        targetRestaurantId = restaurant.id;
      } else {
        const created = await createMutation.mutateAsync({
          name: name.trim(),
          description: description.trim() || undefined,
          phone: phone.trim() || undefined,
          email: email.trim() || undefined,
          coverImageUrl: coverImageUrl.trim() || null,
          cuisineIds,
        });
        targetRestaurantId = created.id;
      }

      currentActionLabel = 'guardar la ubicación en el nodo SPIDER';
      await upsertLocationMutation.mutateAsync({
        restaurantId: targetRestaurantId,
        regionKey,
        addressLine: addressLine.trim(),
        neighborhood: neighborhood.trim() || undefined,
        zipCode: zipCode.trim() || undefined,
        city: city.trim() || undefined,
        state: stateName.trim() || undefined,
        latitude: parsedLat,
        longitude: parsedLng,
      });

      currentActionLabel = 'guardar los horarios de atención';
      await upsertHoursMutation.mutateAsync({
        restaurantId: targetRestaurantId,
        hours: hours.map((item) => ({
          dayOfWeek: item.dayOfWeek,
          openTime: item.openTime,
          closeTime: item.closeTime,
          isClosed: item.isClosed,
        })),
      });

      const canSubmitReview =
        submitForReview && (!isEditing || restaurant?.status === 'draft');
      if (canSubmitReview) {
        currentActionLabel = 'enviar el local a revisión';
        await submitMutation.mutateAsync(targetRestaurantId);
      }

      setIsSaving(false);
      onOpenChange(false);
    } catch {
      setIsSaving(false);
      setErrorMessage(
        `No se pudo ${currentActionLabel}. Revisa los campos ingresados e intenta de nuevo.`,
      );
    }
  };

  const nodePreview = resolveNodePreview(regionKey);
  const openDaysCount = hours.filter((h) => !h.isClosed).length;

  return (
    <KartaWizardModal
      open={open}
      onOpenChange={handleOpenChange}
      title={isEditing ? 'Editar restaurante' : 'Nuevo restaurante'}
      steps={WIZARD_STEPS}
      currentStep={step}
      onStepChange={(next) => {
        setErrorMessage(null);
        setStep(next);
      }}
      canAdvance={canAdvance}
      isSubmitting={isSaving}
      submitLabel={
        submitForReview && (!isEditing || restaurant?.status === 'draft')
          ? 'Guardar y enviar'
          : isEditing
            ? 'Guardar cambios'
            : 'Guardar borrador'
      }
      onSubmit={() => {
        void handleSubmit();
      }}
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
                htmlFor="owner-rest-name"
                className="block text-[12px] font-medium text-[#F1F2F4]"
              >
                Nombre del local *
              </label>
              <input
                id="owner-rest-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej. Mariscos El Pacífico"
                className="h-10 w-full rounded-xl border border-white/[0.08] bg-[#141517] px-3 text-[13px] text-[#F1F2F4] placeholder:text-[#9499A1] outline-none focus:border-[#F96F62]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="owner-rest-desc"
                className="block text-[12px] font-medium text-[#F1F2F4]"
              >
                Descripción
              </label>
              <textarea
                id="owner-rest-desc"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Cuéntale a los comensales qué hace especial tu cocina..."
                className="w-full rounded-xl border border-white/[0.08] bg-[#141517] p-3 text-[13px] text-[#F1F2F4] placeholder:text-[#9499A1] outline-none focus:border-[#F96F62]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1.5">
                <label
                  htmlFor="owner-rest-phone"
                  className="block text-[12px] font-medium text-[#F1F2F4]"
                >
                  Teléfono
                </label>
                <input
                  id="owner-rest-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="664 123 4567"
                  className="h-10 w-full rounded-xl border border-white/[0.08] bg-[#141517] px-3 text-[13px] text-[#F1F2F4] placeholder:text-[#9499A1] outline-none focus:border-[#F96F62]"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="owner-rest-email"
                  className="block text-[12px] font-medium text-[#F1F2F4]"
                >
                  Correo
                </label>
                <input
                  id="owner-rest-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="contacto@local.mx"
                  className="h-10 w-full rounded-xl border border-white/[0.08] bg-[#141517] px-3 text-[13px] text-[#F1F2F4] placeholder:text-[#9499A1] outline-none focus:border-[#F96F62]"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="owner-rest-cover"
                className="block text-[12px] font-medium text-[#F1F2F4]"
              >
                URL de imagen de portada (opcional)
              </label>
              <input
                id="owner-rest-cover"
                type="url"
                value={coverImageUrl}
                onChange={(e) => setCoverImageUrl(e.target.value)}
                placeholder="https://images.unsplash.com/..."
                className="h-10 w-full rounded-xl border border-white/[0.08] bg-[#141517] px-3 text-[13px] text-[#F1F2F4] placeholder:text-[#9499A1] outline-none focus:border-[#F96F62]"
              />
            </div>

            <div className="space-y-2">
              <Text as="p" size="2" weight="medium" className="text-[#F1F2F4]">
                Tipos de cocina
              </Text>
              <div className="flex flex-wrap gap-1.5">
                {cuisines.map((cuisine) => (
                  <KartaBadge
                    key={cuisine.id}
                    tone="coral"
                    size="sm"
                    active={cuisineIds.includes(cuisine.id)}
                    interactive
                    onClick={() => toggleCuisine(cuisine.id)}
                  >
                    {cuisine.name}
                  </KartaBadge>
                ))}
              </div>
            </div>
          </div>
        ) : null}

        {step === 1 ? (
          <div className="space-y-3.5">
            <div className="space-y-1.5">
              <Text as="p" size="2" weight="medium" className="text-[#F1F2F4]">
                Región (Enrutamiento SPIDER) *
              </Text>
              <div className="grid grid-cols-2 gap-2">
                {REGION_KEYS.map((key) => {
                  const isActive = regionKey === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setRegionKey(key)}
                      className={`rounded-xl border px-3 py-2 text-left text-[12px] font-semibold transition-colors cursor-pointer ${
                        isActive
                          ? 'border-[#4DA3FF] bg-[#4DA3FF]/15 text-[#75BCFF]'
                          : 'border-white/[0.08] bg-[#1E2023] text-[#F1F2F4] hover:border-white/[0.16]'
                      }`}
                    >
                      {REGION_LABELS[key]}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <Text as="p" size="1" className="text-[#9499A1]">
                Coordenadas rápidas de Baja California:
              </Text>
              <div className="flex flex-wrap gap-2">
                {LOCATION_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => applyPreset(preset)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#1E2023] px-3 py-1.5 text-[11px] font-semibold text-[#F1F2F4] transition-colors hover:border-[#F96F62] hover:text-[#F96F62] cursor-pointer"
                  >
                    <MapPin size={12} />
                    <span>{preset.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="owner-loc-address"
                className="block text-[12px] font-medium text-[#F1F2F4]"
              >
                Dirección *
              </label>
              <input
                id="owner-loc-address"
                type="text"
                value={addressLine}
                onChange={(e) => setAddressLine(e.target.value)}
                placeholder="Calle y número exterior"
                className="h-10 w-full rounded-xl border border-white/[0.08] bg-[#141517] px-3 text-[13px] text-[#F1F2F4] placeholder:text-[#9499A1] outline-none focus:border-[#F96F62]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1.5">
                <label
                  htmlFor="owner-loc-neighborhood"
                  className="block text-[12px] font-medium text-[#F1F2F4]"
                >
                  Colonia
                </label>
                <input
                  id="owner-loc-neighborhood"
                  type="text"
                  value={neighborhood}
                  onChange={(e) => setNeighborhood(e.target.value)}
                  placeholder="Zona Río"
                  className="h-10 w-full rounded-xl border border-white/[0.08] bg-[#141517] px-3 text-[13px] text-[#F1F2F4] placeholder:text-[#9499A1] outline-none focus:border-[#F96F62]"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="owner-loc-zip"
                  className="block text-[12px] font-medium text-[#F1F2F4]"
                >
                  Código postal
                </label>
                <input
                  id="owner-loc-zip"
                  type="text"
                  value={zipCode}
                  onChange={(e) => setZipCode(e.target.value)}
                  placeholder="22010"
                  className="h-10 w-full rounded-xl border border-white/[0.08] bg-[#141517] px-3 text-[13px] text-[#F1F2F4] placeholder:text-[#9499A1] outline-none focus:border-[#F96F62]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1.5">
                <label
                  htmlFor="owner-loc-city"
                  className="block text-[12px] font-medium text-[#F1F2F4]"
                >
                  Ciudad
                </label>
                <input
                  id="owner-loc-city"
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Tijuana"
                  className="h-10 w-full rounded-xl border border-white/[0.08] bg-[#141517] px-3 text-[13px] text-[#F1F2F4] placeholder:text-[#9499A1] outline-none focus:border-[#F96F62]"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="owner-loc-state"
                  className="block text-[12px] font-medium text-[#F1F2F4]"
                >
                  Estado
                </label>
                <input
                  id="owner-loc-state"
                  type="text"
                  value={stateName}
                  onChange={(e) => setStateName(e.target.value)}
                  placeholder="Baja California"
                  className="h-10 w-full rounded-xl border border-white/[0.08] bg-[#141517] px-3 text-[13px] text-[#F1F2F4] placeholder:text-[#9499A1] outline-none focus:border-[#F96F62]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1.5">
                <label
                  htmlFor="owner-loc-lat"
                  className="block text-[12px] font-medium text-[#F1F2F4]"
                >
                  Latitud *
                </label>
                <input
                  id="owner-loc-lat"
                  type="number"
                  step="0.0001"
                  value={latitude}
                  onChange={(e) => setLatitude(e.target.value)}
                  className="h-10 w-full rounded-xl border border-white/[0.08] bg-[#141517] px-3 text-[13px] text-[#F1F2F4] outline-none focus:border-[#F96F62]"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="owner-loc-lng"
                  className="block text-[12px] font-medium text-[#F1F2F4]"
                >
                  Longitud *
                </label>
                <input
                  id="owner-loc-lng"
                  type="number"
                  step="0.0001"
                  value={longitude}
                  onChange={(e) => setLongitude(e.target.value)}
                  className="h-10 w-full rounded-xl border border-white/[0.08] bg-[#141517] px-3 text-[13px] text-[#F1F2F4] outline-none focus:border-[#F96F62]"
                />
              </div>
            </div>
          </div>
        ) : null}

        {step === 2 ? (
          <KartaBusinessHoursEditor
            hours={hours}
            onChange={handleHourChange}
            disabled={isSaving}
          />
        ) : null}

        {step === 3 ? (
          <div className="space-y-3.5">
            <div className="rounded-2xl border border-[#4DA3FF]/35 bg-[#4DA3FF]/10 p-3.5">
              <Flex align="center" gap="2">
                <Server size={16} className="text-[#75BCFF]" />
                <Text size="2" weight="bold" className="text-[#75BCFF]">
                  Nodo SPIDER asignado: {nodePreview.nodeName}
                </Text>
              </Flex>
              <Text as="p" size="1" className="mt-1 text-[#F1F2F4]/80">
                {nodePreview.description}
              </Text>
            </div>

            <div className="space-y-2 rounded-2xl border border-white/[0.08] bg-[#1E2023] p-3.5 text-[12px]">
              <Flex justify="between" gap="2">
                <span className="text-[#9499A1]">Nombre</span>
                <span className="font-semibold text-[#F1F2F4]">
                  {name.trim()}
                </span>
              </Flex>
              <Flex justify="between" gap="2">
                <span className="text-[#9499A1]">Región</span>
                <span className="font-semibold text-[#F1F2F4]">
                  {REGION_LABELS[regionKey]}
                </span>
              </Flex>
              <Flex justify="between" gap="2">
                <span className="text-[#9499A1]">Dirección</span>
                <span className="truncate font-semibold text-[#F1F2F4]">
                  {addressLine.trim()}
                </span>
              </Flex>
              <Flex justify="between" gap="2">
                <span className="text-[#9499A1]">Días abiertos</span>
                <span className="font-semibold text-[#2ECC71]">
                  {openDaysCount} de 7 días
                </span>
              </Flex>
              <Flex justify="between" gap="2">
                <span className="text-[#9499A1]">Cocinas</span>
                <span className="font-semibold text-[#F1F2F4]">
                  {cuisineIds.length} seleccionadas
                </span>
              </Flex>
            </div>

            {!isEditing || restaurant?.status === 'draft' ? (
              <div className="flex items-center justify-between gap-3 rounded-[14px] border border-white/[0.08] bg-[#1E2023] px-3.5 py-3">
                <div className="min-w-0">
                  <Text as="p" size="2" weight="bold" className="text-[#F1F2F4]">
                    Enviar directamente a revisión
                  </Text>
                  <Text as="p" size="1" className="text-[#9499A1]">
                    Si lo desactivas, se guardará como borrador.
                  </Text>
                </div>
                <Switch
                  color="tomato"
                  radius="full"
                  checked={submitForReview}
                  onCheckedChange={setSubmitForReview}
                  disabled={isSaving}
                  style={{ cursor: 'pointer' }}
                />
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </KartaWizardModal>
  );
}
