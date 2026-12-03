'use client';

import { useEffect, useRef, useState } from 'react';
import mapboxgl from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';
import type { RestaurantPin } from '@/types/karta';

const MAPBOX_TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN?.trim() ?? '';

export interface MapCameraTarget {
  lat: number;
  lng: number;
  zoom: number;
}

export interface KartaMapboxMapProps {
  pins: RestaurantPin[];
  selectedPinId: string | null;
  cameraTarget: MapCameraTarget;
  onSelectPin: (pin: RestaurantPin) => void;
  onClearSelection: () => void;
}

interface MinimalLayerLike {
  id?: string;
  'source-layer'?: string;
}

interface MapRenderedPinFeature {
  properties?: {
    id?: string;
  } | null;
}

interface PinFeature {
  type: 'Feature';
  properties: {
    id: string;
    selected: number;
  };
  geometry: {
    type: 'Point';
    coordinates: [number, number];
  };
}

interface PinFeatureCollection {
  type: 'FeatureCollection';
  features: PinFeature[];
}

function isNoisyPlaceLayer(layer: MinimalLayerLike): boolean {
  const id = layer.id ?? '';
  const sourceLayer = layer['source-layer'] ?? '';
  return (
    id === 'poi-label' ||
    id === 'airport-label' ||
    id === 'transit-label' ||
    id.startsWith('poi') ||
    sourceLayer === 'poi_label' ||
    sourceLayer === 'airport_label' ||
    sourceLayer === 'transit_stop_label'
  );
}

function buildPinsGeoJson(
  pins: RestaurantPin[],
  selectedPinId: string | null,
): PinFeatureCollection {
  return {
    type: 'FeatureCollection',
    features: pins.map((pin) => ({
      type: 'Feature',
      properties: {
        id: pin.id,
        selected: pin.id === selectedPinId ? 1 : 0,
      },
      geometry: {
        type: 'Point',
        coordinates: [pin.location.longitude, pin.location.latitude],
      },
    })),
  };
}

export function KartaMapboxMap({
  pins,
  selectedPinId,
  cameraTarget,
  onSelectPin,
  onClearSelection,
}: KartaMapboxMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<mapboxgl.Map | null>(null);
  const readyRef = useRef<boolean>(false);
  const pinsRef = useRef<RestaurantPin[]>(pins);
  const selectedIdRef = useRef<string | null>(selectedPinId);
  const onSelectRef = useRef<(pin: RestaurantPin) => void>(onSelectPin);
  const onClearRef = useRef<() => void>(onClearSelection);
  const initialCameraRef = useRef<MapCameraTarget>(cameraTarget);

  const [mapReady, setMapReady] = useState<boolean>(false);
  const [mapFailed, setMapFailed] = useState<boolean>(false);

  pinsRef.current = pins;
  selectedIdRef.current = selectedPinId;
  onSelectRef.current = onSelectPin;
  onClearRef.current = onClearSelection;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let disposed = false;
    mapboxgl.accessToken = MAPBOX_TOKEN;

    const initMap = async () => {
      try {
        const response = await fetch(
          `https://api.mapbox.com/styles/v1/mapbox/dark-v11?access_token=${encodeURIComponent(MAPBOX_TOKEN)}`,
        );

        let styleOption: mapboxgl.StyleSpecification | string =
          'mapbox://styles/mapbox/dark-v11';

        if (response.ok) {
          const rawStyle = (await response.json()) as mapboxgl.StyleSpecification;
          const filteredLayers = (rawStyle.layers ?? []).filter(
            (layer) => !isNoisyPlaceLayer(layer as MinimalLayerLike),
          );
          styleOption = {
            ...rawStyle,
            name: 'Karta Minimal Dark',
            layers: filteredLayers,
          };
        }

        if (disposed || !containerRef.current) return;

        const map = new mapboxgl.Map({
          container: containerRef.current,
          style: styleOption,
          center: [initialCameraRef.current.lng, initialCameraRef.current.lat],
          zoom: initialCameraRef.current.zoom,
          attributionControl: true,
          logoPosition: 'bottom-left',
          fadeDuration: 0,
        });

        map.dragRotate.disable();
        map.touchZoomRotate.disableRotation();
        map.touchPitch.disable();
        mapRef.current = map;

        map.on('load', () => {
          if (disposed) return;

          map.addSource('karta-pins', {
            type: 'geojson',
            data: buildPinsGeoJson(pinsRef.current, selectedIdRef.current),
          });

          map.addLayer({
            id: 'karta-pins-glow',
            type: 'circle',
            source: 'karta-pins',
            filter: ['==', ['get', 'selected'], 1],
            paint: {
              'circle-radius': 18,
              'circle-color': '#F96F62',
              'circle-opacity': 0.24,
            },
          });

          map.addLayer({
            id: 'karta-pins-hit',
            type: 'circle',
            source: 'karta-pins',
            paint: {
              'circle-radius': 22,
              'circle-color': '#000000',
              'circle-opacity': 0.01,
            },
          });

          map.addLayer({
            id: 'karta-pins',
            type: 'circle',
            source: 'karta-pins',
            paint: {
              'circle-radius': ['case', ['==', ['get', 'selected'], 1], 9.5, 6.5],
              'circle-color': [
                'case',
                ['==', ['get', 'selected'], 1],
                '#F96F62',
                '#F1F2F4',
              ],
              'circle-stroke-width': 2.5,
              'circle-stroke-color': '#141517',
            },
          });

          map.on('mouseenter', 'karta-pins-hit', () => {
            map.getCanvas().style.cursor = 'pointer';
          });

          map.on('mouseleave', 'karta-pins-hit', () => {
            map.getCanvas().style.cursor = '';
          });

          map.on('click', (event) => {
            const hits = map.queryRenderedFeatures(event.point, {
              layers: ['karta-pins-hit'],
            }) as MapRenderedPinFeature[];
            const hitId = hits[0]?.properties?.id;
            if (typeof hitId === 'string') {
              const matched = pinsRef.current.find((item) => item.id === hitId);
              if (matched) {
                onSelectRef.current(matched);
                return;
              }
            }
            onClearRef.current();
          });

          readyRef.current = true;
          setMapReady(true);
        });

        map.on('error', () => {
          if (!disposed && !readyRef.current) {
            setMapFailed(true);
          }
        });
      } catch {
        if (!disposed) {
          setMapFailed(true);
        }
      }
    };

    void initMap();

    const resizeObserver = new ResizeObserver(() => {
      if (mapRef.current) {
        mapRef.current.resize();
      }
    });
    resizeObserver.observe(container);

    return () => {
      disposed = true;
      readyRef.current = false;
      resizeObserver.disconnect();
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !readyRef.current) return;
    const source = map.getSource('karta-pins');
    if (source && source.type === 'geojson') {
      source.setData(buildPinsGeoJson(pins, selectedPinId));
    }
  }, [pins, selectedPinId, mapReady]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !readyRef.current) return;
    map.flyTo({
      center: [cameraTarget.lng, cameraTarget.lat],
      zoom: cameraTarget.zoom,
      duration: 480,
      essential: true,
    });
  }, [cameraTarget.lat, cameraTarget.lng, cameraTarget.zoom, mapReady]);

  return (
    <div className="karta-mapbox-container relative h-full w-full bg-[#141517]">
      <div ref={containerRef} className="h-full w-full" />

      {!mapReady && !mapFailed ? (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#141517]">
          <div className="flex flex-col items-center gap-2">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-[#2B2E33] border-t-[#F96F62]" />
            <span className="text-xs font-medium text-[#9499A1]">
              Cargando mapa...
            </span>
          </div>
        </div>
      ) : null}

      {mapFailed ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#141517] px-6 text-center">
          <span className="text-sm font-semibold text-[#F1F2F4]">
            No se pudo cargar Mapbox
          </span>
          <span className="max-w-75 text-xs text-[#9499A1]">
            Revisa tu conexión o usa el botón inferior para abrir la lista de
            restaurantes filtrados.
          </span>
        </div>
      ) : null}
    </div>
  );
}
