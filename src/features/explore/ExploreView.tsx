'use client';

import { useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Text } from '@radix-ui/themes';
import {
  ChevronDown,
  ChevronUp,
  Clock,
  List,
  MapPin,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Star,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import type { NearbyQueryInput, RestaurantPin } from '@/types/karta';
import {
  useCuisinesQuery,
  useDietaryTagsQuery,
  useNearbyRestaurantsQuery,
  useTrackAnalyticsEventMutation,
} from '@/hooks/use-karta-queries';
import {
  formatCurrencyMxn,
  formatDistance,
  formatRating,
} from '@/lib/ui-helpers';
import {
  CategoriesModal,
  getCategoryIcon,
} from '@/features/explore/CategoriesModal';
import {
  FiltersModal,
  type MaxPriceOption,
} from '@/features/explore/FiltersModal';
import {
  KartaMapboxMap,
  type MapCameraTarget,
} from '@/features/explore/KartaMapboxMap';
import {
  ResultsListModal,
  type ActiveFilterSummaryItem,
} from '@/features/explore/ResultsListModal';

const DEFAULT_CAMERA: MapCameraTarget = {
  lat: 32.42,
  lng: -117.035,
  zoom: 10.1,
};

export function ExploreView() {
  const [searchInput, setSearchInput] = useState<string>('');
  const [debouncedQuery, setDebouncedQuery] = useState<string>('');
  const [openNow, setOpenNow] = useState<boolean>(false);
  const [selectedCuisineId, setSelectedCuisineId] = useState<number | null>(
    null,
  );
  const [maxPrice, setMaxPrice] = useState<MaxPriceOption>(null);
  const [dietaryTagIds, setDietaryTagIds] = useState<number[]>([]);
  const [categoriesOpen, setCategoriesOpen] = useState<boolean>(false);
  const [filtersOpen, setFiltersOpen] = useState<boolean>(false);
  const [resultsOpen, setResultsOpen] = useState<boolean>(false);
  const [selectedPinId, setSelectedPinId] = useState<string | null>(null);
  const [cameraTarget, setCameraTarget] =
    useState<MapCameraTarget>(DEFAULT_CAMERA);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
    }, 280);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const nearbyQuery = useMemo<NearbyQueryInput>(
    () => ({
      lat: DEFAULT_CAMERA.lat,
      lng: DEFAULT_CAMERA.lng,
      radius: 50_000,
      regionKey: 'ALL',
      cuisineIds: selectedCuisineId !== null ? [selectedCuisineId] : undefined,
      dietaryTagIds: dietaryTagIds.length > 0 ? dietaryTagIds : undefined,
      maxPrice,
      q: debouncedQuery.length > 0 ? debouncedQuery : undefined,
      openNow,
      limit: 50,
    }),
    [selectedCuisineId, dietaryTagIds, maxPrice, debouncedQuery, openNow],
  );

  const { data: cuisines = [] } = useCuisinesQuery();
  const { data: dietaryTags = [] } = useDietaryTagsQuery();
  const {
    data: nearbyData,
    isLoading,
    isError,
    error,
  } = useNearbyRestaurantsQuery(nearbyQuery);
  const trackEventMutation = useTrackAnalyticsEventMutation();

  const pins = useMemo<RestaurantPin[]>(
    () => nearbyData?.pins ?? [],
    [nearbyData],
  );

  const selectedPin = useMemo<RestaurantPin | null>(() => {
    if (!selectedPinId) return null;
    return pins.find((pin) => pin.id === selectedPinId) ?? null;
  }, [pins, selectedPinId]);

  const selectedCuisine = useMemo(
    () =>
      selectedCuisineId !== null
        ? (cuisines.find((c) => c.id === selectedCuisineId) ?? null)
        : null,
    [cuisines, selectedCuisineId],
  );

  const modalFiltersCount =
    (maxPrice !== null ? 1 : 0) + dietaryTagIds.length;

  const hasAnyActiveFilter =
    modalFiltersCount > 0 ||
    openNow ||
    selectedCuisineId !== null ||
    debouncedQuery.length > 0;

  const activeSummaries = useMemo<ActiveFilterSummaryItem[]>(() => {
    const items: ActiveFilterSummaryItem[] = [];
    if (debouncedQuery.length > 0) {
      items.push({ id: 'q', label: `"${debouncedQuery}"`, tone: 'neutral' });
    }
    if (openNow) {
      items.push({ id: 'open', label: 'Abiertos ahora', tone: 'success' });
    }
    if (selectedCuisine) {
      items.push({
        id: 'cuisine',
        label: selectedCuisine.name,
        tone: 'coral',
      });
    }
    if (maxPrice !== null) {
      items.push({
        id: 'price',
        label: `Hasta ${formatCurrencyMxn(maxPrice, { showCurrency: false })}`,
        tone: 'coral',
      });
    }
    for (const tagId of dietaryTagIds) {
      const tag = dietaryTags.find((t) => t.id === tagId);
      if (tag) {
        items.push({ id: `tag-${tag.id}`, label: tag.name, tone: 'success' });
      }
    }
    return items;
  }, [
    debouncedQuery,
    openNow,
    selectedCuisine,
    maxPrice,
    dietaryTagIds,
    dietaryTags,
  ]);

  const handleSelectPin = (pin: RestaurantPin) => {
    setSelectedPinId(pin.id);
    setCameraTarget({
      lat: pin.location.latitude,
      lng: pin.location.longitude,
      zoom: 13.6,
    });
    trackEventMutation.mutate({
      restaurantId: pin.id,
      eventType: 'view_pin',
    });
  };

  const resetAllFilters = () => {
    setSearchInput('');
    setDebouncedQuery('');
    setOpenNow(false);
    setSelectedCuisineId(null);
    setMaxPrice(null);
    setDietaryTagIds([]);
    setSelectedPinId(null);
    setCameraTarget(DEFAULT_CAMERA);
  };

  const resultsButtonLabel = isLoading
    ? 'Buscando lugares...'
    : `${pins.length} ${pins.length === 1 ? 'resultado encontrado' : 'resultados encontrados'}`;

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#141517]">
      {/* Top Controls: Single flex row when container >= 600px; otherwise Search+Filtros on top and Categorías+Abiertos full-width below */}
      <div className="karta-explore-toolbar-wrap shrink-0 border-b border-white/8 bg-[#141517] px-4 py-3">
        <div className="karta-explore-toolbar">
          <div className="karta-toolbar-search relative">
            <Search
              size={16}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#9499A1]"
            />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Tacos, mariscos, un antojo..."
              aria-label="Buscar restaurantes o platillos"
              className="h-11 w-full rounded-2xl border border-white/8 bg-[#1E2023] pl-10 pr-9 text-sm text-[#F1F2F4] placeholder:text-[#9499A1] outline-none transition-colors focus:border-[#F96F62]"
            />
            {searchInput.length > 0 ? (
              <button
                type="button"
                onClick={() => setSearchInput('')}
                aria-label="Limpiar búsqueda"
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-[#9499A1] hover:text-[#F1F2F4] cursor-pointer"
              >
                <X size={15} />
              </button>
            ) : null}
          </div>

          <button
            type="button"
            onClick={() => setFiltersOpen(true)}
            className={`karta-toolbar-filters relative inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-2xl border px-3.5 text-[13px] font-semibold transition-colors cursor-pointer ${
              modalFiltersCount > 0
                ? 'border-[#F96F62] bg-[#F96F62]/15 text-[#F96F62]'
                : 'border-white/8#1E2023] text-[#F1F2F4] hover:border-white/166r:bg-[#24262A]'
            }`}
          >
            <SlidersHorizontal size={15} />
            <span>Filtros</span>
            {modalFiltersCount > 0 ? (
              <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#F96F62] px-1 text-[11px] font-bold text-white">
                {modalFiltersCount}
              </span>
            ) : null}
          </button>

          <div className="karta-toolbar-secondary">
            <button
              type="button"
              onClick={() => setCategoriesOpen(true)}
              className={`karta-toolbar-pill karta-toolbar-cat inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-2xl border px-3.5 text-[13px] font-semibold transition-colors active:scale-[0.98] cursor-pointer ${
                selectedCuisine
                  ? 'border-[#F96F62] bg-[#F96F62]/15 text-[#F96F62]'
                  : 'border-white/8 bg-[#1E2023] text-[#F1F2F4] hover:border-white/16 hover:bg-[#24262A]'
              }`}
            >
              <span className="inline-flex shrink-0 items-center">
                {getCategoryIcon(selectedCuisine?.name ?? null, 15)}
              </span>
              <span className="truncate">
                {selectedCuisine ? selectedCuisine.name : 'Todos'}
              </span>
              <ChevronDown size={14} className="shrink-0 opacity-80" />
            </button>

            <button
              type="button"
              onClick={() => setOpenNow((prev) => !prev)}
              aria-pressed={openNow}
              className={`karta-toolbar-pill inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-2xl border px-3.5 text-[13px] font-semibold whitespace-nowrap transition-colors active:scale-[0.98] cursor-pointer ${
                openNow
                  ? 'border-[#2ECC71]/60 bg-[#2ECC71]/15 text-[#2ECC71]'
                  : 'border-white/8#1E2023] text-[#F1F2F4] hoverhover:border-white/16r:bg-[#24262A]'
              }`}
            >
              <Clock size={15} className="shrink-0" />
              <span>Abiertos</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Minimalist Mapbox Area */}
      <section
        aria-label="Mapa minimalista de restaurantes Karta"
        className="relative min-h-0 flex-1 w-full overflow-hidden"
      >
        <KartaMapboxMap
          pins={pins}
          selectedPinId={selectedPin?.id ?? null}
          cameraTarget={cameraTarget}
          onSelectPin={handleSelectPin}
          onClearSelection={() => setSelectedPinId(null)}
        />

        {/* Top-left Corridor Tag + Optional Quick Reset */}
        <div className="pointer-events-none absolute left-3.5 right-3.5 top-3 z-10 flex items-center justify-between gap-2">
          <div className="karta-floating-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold text-[#F1F2F4]">
            <MapPin size={12} className="text-[#F96F62]" />
            <span>Corredor Tijuana – Rosarito</span>
          </div>

          {hasAnyActiveFilter ? (
            <button
              type="button"
              onClick={resetAllFilters}
              className="karta-floating-pill pointer-events-auto inline-flex items-center gap-1 rounded-full border-[#F96F62]/40! px-3 py-1.5 text-[11px] font-semibold text-[#F96F62] transition-colors hover:bg-[#F96F62]/18 hover:border-[#F96F62]/65! cursor-pointer"
            >
              <RotateCcw size={11} />
              <span>Reiniciar</span>
            </button>
          ) : null}
        </div>

        {/* Floating Bottom Controls: Selected Pin Preview + Results Modal Trigger */}
        <div className="pointer-events-none absolute inset-x-3.5 bottom-3.5 z-10 flex flex-col gap-2.5">
          {selectedPin ? (
            <div className="karta-floating-panel-elevated pointer-events-auto flex items-center gap-3 rounded-2xl p-2.5">
              <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-[#141517] ring-1 ring-white/6">
                {selectedPin.coverImageUrl ? (
                  <Image
                    src={selectedPin.coverImageUrl}
                    alt={selectedPin.name}
                    fill
                    sizes="56px"
                    className="object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-[#9499A1]">
                    <UtensilsCrossed size={18} />
                  </div>
                )}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <Text
                    as="span"
                    size="2"
                    weight="bold"
                    className="truncate text-[#F1F2F4]"
                  >
                    {selectedPin.name}
                  </Text>
                  <span className="inline-flex shrink-0 items-center gap-0.5 text-[11px] font-bold text-[#F5A623]">
                    <Star size={11} fill="#F5A623" />
                    {formatRating(selectedPin.rating)}
                  </span>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-[#9499A1]">
                  <span>{formatDistance(selectedPin.distanceMeters)}</span>
                  <span>•</span>
                  <span className="rounded bg-[#2B2E33] px-1.5 py-0.5 font-mono text-[10px] text-[#75BCFF]">
                    {selectedPin.spiderNode}
                  </span>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <Link
                  href={`/restaurants/${selectedPin.id}`}
                  className="rounded-full bg-[#F96F62] px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-[#FF8276]"
                >
                  Ver menú
                </Link>
                <button
                  type="button"
                  onClick={() => setSelectedPinId(null)}
                  aria-label="Cerrar vista previa del pin"
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-white/8 bg-[#2B2E33] text-[#9499A1] transition-colors hover:border-white/16 hover:text-[#F1F2F4] cursor-pointer"
                >
                  <X size={14} />
                </button>
              </div>
            </div>
          ) : null}

          {/* Results List Modal Trigger Button */}
          <button
            type="button"
            onClick={() => setResultsOpen(true)}
            className="karta-floating-panel pointer-events-auto flex w-full items-center justify-between gap-4 rounded-2xl px-5 py-4 text-left transition-all hover:border-[#F96F62]/55! hover:bg-[#24262A]/92 active:scale-[0.99] cursor-pointer"
          >
            <div className="flex min-w-0 items-center gap-3.5">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#F96F62]/16 text-[#F96F62] ring-1 ring-[#F96F62]/20">
                <List size={22} />
              </span>
              <div className="min-w-0">
                <p className="truncate text-base font-bold text-[#F1F2F4]">
                  {resultsButtonLabel}
                </p>
                <p className="mt-0.5 truncate text-xs text-[#9499A1]">
                  {activeSummaries.length > 0
                    ? `${activeSummaries.length} ${activeSummaries.length === 1 ? 'filtro aplicado' : 'filtros aplicados'} · Toca para abrir lista`
                    : 'Toca para explorar la lista completa'}
                </p>
              </div>
            </div>

            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#F96F62] px-5 py-2.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#FF8276]">
              <span>Ver lista</span>
              <ChevronUp size={16} />
            </span>
          </button>
        </div>
      </section>

      {/* Categories Picker Modal */}
      <CategoriesModal
        open={categoriesOpen}
        onOpenChange={setCategoriesOpen}
        cuisines={cuisines}
        selectedCuisineId={selectedCuisineId}
        onSelectCuisine={setSelectedCuisineId}
      />

      {/* Filters Modal */}
      <FiltersModal
        open={filtersOpen}
        onOpenChange={setFiltersOpen}
        maxPrice={maxPrice}
        dietaryTagIds={dietaryTagIds}
        onApply={({ maxPrice: nextPrice, dietaryTagIds: nextTags }) => {
          setMaxPrice(nextPrice);
          setDietaryTagIds(nextTags);
        }}
      />

      {/* Results List Modal */}
      <ResultsListModal
        open={resultsOpen}
        onOpenChange={setResultsOpen}
        pins={pins}
        selectedPinId={selectedPin?.id ?? null}
        isLoading={isLoading}
        isError={isError}
        errorMessage={error?.message}
        activeSummaries={activeSummaries}
        onLocatePin={handleSelectPin}
        onOpenFilters={() => setFiltersOpen(true)}
        onResetFilters={resetAllFilters}
      />
    </div>
  );
}
