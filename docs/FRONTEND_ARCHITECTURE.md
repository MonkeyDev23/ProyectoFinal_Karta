# Arquitectura de Frontend, UI y Server Actions — Karta Web (`karta_topicos`)

Este documento describe la arquitectura completa del frontend de **Karta** (`karta_topicos`), construido con **Next.js 15 App Router**, **React 19**, **TypeScript estricto**, **Radix Themes**, **Tailwind CSS v4**, **TanStack Query v5** y **Mapbox GL JS**, comunicándose directamente con el nodo coordinador **MariaDB/MySQL SPIDER (`karta_coord`)** mediante **Next.js Server Actions**.

---

## Stack Tecnológico Principal

| Capa | Tecnología | Versión (`package.json`) | Propósito |
| :--- | :--- | :--- | :--- |
| Framework Full-Stack | `next` (App Router + Server Actions) | `^15.3.3` | Enrutamiento híbrido, SSR/CSR y capa RPC tipada (`'use server'`). |
| Biblioteca UI | `react` / `react-dom` | `^19.1.0` | Componentes cliente/servidor y concurrencia. |
| Lenguaje | `typescript` | `^5.8.3` | Tipado estricto (`strict: true`, `noImplicitAny: true`, cero `any`/`unknown`). |
| Design System | `@radix-ui/themes` | `^3.2.1` | Primitivos accesibles (`Dialog`, `Switch`, `Button`, `IconButton`, `Flex`, `Text`) y tema oscuro coral. |
| Estilos | `tailwindcss` + `@tailwindcss/postcss` | `^4.1.7` | Utilidades CSS v4 (`@import "tailwindcss"`), diseño responsivo y tokens visuales. |
| Estado de Servidor | `@tanstack/react-query` | `^5.75.0` | Caché, invalidación selectiva, polling de salud BD y actualizaciones optimistas con rollback. |
| Mapas | `mapbox-gl` | `^3.36.0` | Mapa vectorial interactivo minimalista (`dark-v11` filtrado) en el corredor Tijuana–Rosarito. |
| Iconografía | `lucide-react` | `^0.511.0` | Sistema de iconos vectoriales consistentes en tabs, botones, badges y categorías. |
| Persistencia y Auth | `mysql2` + `bcryptjs` | `^3.14.1` / `^3.0.2` | Pool directo a `karta_coord` (SPIDER) y verificación/hash de contraseñas. |

---

## 1. Arquitectura General del Frontend (Next.js App Router + Web Cuadradita)

### 1.1 Estructura de Carpetas (`src/`)

```text
karta_topicos/src/
├── app/                              # Rutas Next.js App Router (Server Components ligeros)
│   ├── layout.tsx                    # RootLayout: Plus Jakarta Sans, Radix <Theme>, QueryProvider, KartaClientFrame
│   ├── globals.css                   # Tailwind v4, tokens :root, overrides .radix-themes y @media Web Cuadradita
│   ├── page.tsx                      # "/" -> ExploreView
│   ├── favorites/page.tsx            # "/favorites" -> FavoritesView
│   ├── account/page.tsx              # "/account" -> AccountView
│   ├── restaurants/[id]/page.tsx     # "/restaurants/[id]" -> RestaurantDetailView
│   ├── owner/page.tsx                # "/owner" -> OwnerDashboardView
│   ├── owner/[id]/menu/page.tsx      # "/owner/[id]/menu" -> OwnerMenuView
│   └── admin/review/page.tsx         # "/admin/review" -> AdminReviewView
├── components/
│   ├── layout/                       # Armazón estructural persistente
│   │   ├── KartaClientFrame.tsx      # Conecta useCurrentUserQuery con KartaAppShell y RoleSwitcherBar
│   │   ├── KartaAppShell.tsx         # Contenedor cuadrado 1:1, BootSplash, topBar, <main> scrollable y BottomTabs
│   │   └── RoleSwitcherBar.tsx       # Header h-16 con KartaLogoHorizontal y badge en vivo de estado SPIDER
│   └── ui/                           # Biblioteca de componentes reutilizables (barrel en index.ts)
│       ├── index.ts
│       ├── KartaBadge.tsx            # Chips/badges estáticos o interactivos (coral, success, warning, blue, neutral)
│       ├── KartaBootSplash.tsx       # Splash inicial (950 ms + 260 ms fade) guardado en sessionStorage
│       ├── KartaBottomTabs.tsx       # Barra inferior h-16 con 3 o 4 tabs según rol
│       ├── KartaBusinessHoursEditor.tsx # Editor de 7 días con Radix <Switch> e inputs type="time"
│       ├── KartaCard.tsx             # Tarjeta base (#1E2024, rounded-2xl) con soporte teclado (Enter/Space)
│       ├── KartaEmptyState.tsx       # Estado vacío/restringido con icono, título, descripción y CTA
│       ├── KartaLogoHorizontal.tsx   # Logotipo SVG vectorial escalable (viewBox 0 0 833 324)
│       ├── KartaModal.tsx            # Wrapper accesible sobre Radix Dialog (sm: 380px, md: 460px, lg: 520px)
│       ├── KartaSegmented.tsx        # Control segmentado accesible (role="tablist" / role="tab")
│       ├── KartaStackHeader.tsx      # Encabezado sticky con botón Atrás para vistas secundarias
│       └── KartaWizardModal.tsx      # Asistente multipaso sobre Radix Dialog con barra de progreso segmentada
├── features/                         # Vistas de negocio y modales por dominio funcional
│   ├── explore/                      # ExploreView, KartaMapboxMap, CategoriesModal, FiltersModal, ResultsListModal
│   ├── restaurant/                   # RestaurantDetailView, DishDetailModal
│   ├── favorites/                    # FavoritesView
│   ├── account/                      # AccountView, AuthModal
│   ├── owner/                        # OwnerDashboardView, OwnerMenuView, OwnerRestaurantWizard, OwnerHoursModal, OwnerDishWizard
│   └── admin/                        # AdminReviewView
├── providers/
│   └── QueryProvider.tsx             # Inicialización memoizada de QueryClientProvider
├── hooks/
│   └── use-karta-queries.ts          # Árbol kartaKeys, unwrapAction<T>, 15 queries y 21 mutaciones TanStack Query
├── actions/                          # Capa RPC Next.js Server Actions ('use server')
│   ├── auth.actions.ts               # 7 actions: salud BD, sesión, login, registro, logout, rol demo, audit_logs
│   ├── catalog.actions.ts            # 5 actions: cocinas, etiquetas dietéticas, búsqueda nearby, detalle y menú público
│   ├── owner.actions.ts              # 18 actions: CRUD locales/ubicación/horarios/categorías/platillos y auditoría admin
│   └── interaction.actions.ts        # 6 actions: favoritos (lugares/platillos) y analíticas (registro/resumen)
├── lib/                              # Infraestructura compartida de servidor y cliente
│   ├── db.ts                         # Pool mysql2 a karta_coord, withActorConnection, mappers y fallback demo-memory
│   ├── session.ts                    # Cookie HTTP-only karta_session firmada con HMAC-SHA256
│   ├── action-result.ts              # Helpers ok<T>, fail y type guard isActionSuccess<T>
│   ├── validation.ts                 # Validadores estrictos de DTOs, Haversine, zona horaria Tijuana y resolución SPIDER
│   └── ui-helpers.ts                 # Constantes KARTA_COLORS, formateadores MXN/distancia/rating y useModalState<T>
└── types/
    └── karta.ts                      # Contrato único de tipos de dominio, DTOs y ActionResult<T>
```

#### Mapa de Rutas App Router

Todas las páginas en `src/app/**/page.tsx` actúan como puntos de entrada delgados (Server Components) que resuelven `params` en rutas dinámicas (`Promise<{ id: string }>`, estándar de Next.js 15) y delegan la interactividad a los componentes cliente en `src/features/`.

| Ruta | Archivo `page.tsx` | Vista Feature | Navegación en Shell | Roles con Acceso |
| :--- | :--- | :--- | :--- | :--- |
| `/` | `src/app/page.tsx` | `ExploreView` | Bottom Tabs visibles | Público (`guest`, `explorer`, `owner`, `admin`) |
| `/favorites` | `src/app/favorites/page.tsx` | `FavoritesView` | Bottom Tabs visibles | Autenticado (invitado muestra CTA a `AuthModal`) |
| `/account` | `src/app/account/page.tsx` | `AccountView` | Bottom Tabs visibles | Público (pantalla bienvenida si `guest`; perfil si autenticado) |
| `/owner` | `src/app/owner/page.tsx` | `OwnerDashboardView` | Bottom Tabs visibles + `KartaStackHeader` | `owner`, `admin` (otros ven CTA de cambio a modo Dueño) |
| `/owner/[id]/menu` | `src/app/owner/[id]/menu/page.tsx` | `OwnerMenuView` | Sin Bottom Tabs; `KartaStackHeader` (`backHref="/owner"`) | `owner` propietario o `admin` |
| `/restaurants/[id]` | `src/app/restaurants/[id]/page.tsx` | `RestaurantDetailView` | Sin Bottom Tabs; `KartaStackHeader` (`backHref="/"`) | Público si `active`; propietario/`admin` en otros estados |
| `/admin/review` | `src/app/admin/review/page.tsx` | `AdminReviewView` | Sin Bottom Tabs; `KartaStackHeader` (`backHref="/account"`) | Exclusivo `admin` (otros ven CTA de cambio a modo Admin) |

---

### 1.2 Layout Cuadrado 1:1 ("Web Cuadradita"), Header `h-16` y Mapa Minimalista

#### Contenedor "Web Cuadradita" (`KartaAppShell` + `globals.css`)

La aplicación replica la ergonomía de una app móvil nativa enmarcada en un contenedor cuadrado 1:1 centrado sobre un lienzo negro puro (`#000000`):

- **`KartaClientFrame.tsx`**: Consulta la sesión actual mediante `useCurrentUserQuery()` y envuelve a `{children}` dentro de `KartaAppShell`, inyectando `topBar={<RoleSwitcherBar />}` y `userRole={session?.user.role ?? null}`.
- **`KartaAppShell.tsx`**: Estructura el árbol vertical en tres zonas fijas/flexibles dentro de `.karta-viewport > .karta-shell`:
  1. **`KartaBootSplash`** (capa `absolute inset-0 z-50`): animación inicial de `950 ms` + `260 ms` de desvanecimiento, controlada una sola vez por pestaña con `sessionStorage['karta_boot_splash_shown'] = '1'`.
  2. **`topBar` (`shrink-0`)**: aloja `RoleSwitcherBar`.
  3. **`<main>` (`karta-scroll-area flex min-h-0 flex-1 flex-col overflow-y-auto`)**: área de contenido desplazable.
  4. **`KartaBottomTabs`** (condicional según `PRIMARY_TAB_ROUTES`).

Las reglas responsivas en `src/app/globals.css` ajustan la geometría de `.karta-viewport` y `.karta-shell` según el viewport:

| Breakpoint (`@media`) | `.karta-viewport` | `.karta-shell` | Comportamiento Visual |
| :--- | :--- | :--- | :--- |
| **Móvil** (`max-width: 639px`) | `padding: 0; align-items: stretch;` | `width: 100vw; height: 100dvh; aspect-ratio: auto; border-radius: 0; border: none; box-shadow: none;` | Experiencia móvil *full-bleed* sin bordes externos. |
| **Tablet** (`640px – 1023px`) | `padding: 16px;` | `width/height: min(92dvh, 92vw, 720px); aspect-ratio: 1 / 1; border-radius: 22px;` | Marco cuadrado 1:1 centrado hasta `720px`. |
| **Desktop** (`min-width: 1024px`) | `padding: 20px;` | `width/height: min(92dvh, 92vw, 820px); aspect-ratio: 1 / 1; border-radius: 24px;` | Marco cuadrado exacto 1:1 ("Web Cuadradita") hasta `820px` con sombra elevada. |

#### Header Superior (`RoleSwitcherBar.tsx`) Igualado al `KartaBottomTabs`

En la iteración actual, `RoleSwitcherBar.tsx` ya **no renderiza botones de cambio rápido de rol** en la barra superior para mantener el encabezado limpio y fiel a un producto real. Su diseño está simétricamente igualado a `KartaBottomTabs`:

- **Altura y superficie**: ambos utilizan `h-16` (`64px`), fondo `#1E2024` y borde `#2B2E35` (`border-b` en header, `border-t` en bottom tabs).
- **Izquierda**: `<Link href="/">` con `<KartaLogoHorizontal width={90} height={35} />`.
- **Derecha**: badge píldora en vivo impulsado por `useDbStatusQuery()` (polling cada 30 s) con tres estados visuales:
  - **Cargando (`isLoading`)**: texto `SPIDER...`, icono `Database`, estilo neutro (`#8B8082`).
  - **Conectado (`dbStatus?.connected === true`)**: texto **`SPIDER conectado`**, icono `Database`, tono verde (`#2ECC71`, `title="Conectado a MariaDB 11 SPIDER (karta_coord)"`).
  - **Error o desconexión (`isError || dbStatus?.connected === false`)**: texto **`Error DB SPIDER`**, icono `AlertTriangle`, tono coral (`#F96F62`, indicando uso de respaldo local `demo-memory`).

#### Mapa Minimalista Mapbox GL JS (`src/features/explore/KartaMapboxMap.tsx`)

`ExploreView` dedica todo el cuerpo flexible (`min-h-0 flex-1`) al mapa interactivo de Mapbox GL JS centrado por defecto en el corredor Baja California (`lat: 32.42, lng: -117.035, zoom: 10.1`):

1. **Estilo `dark-v11` depurado**: antes de instanciar `mapboxgl.Map`, descarga el JSON de `mapbox/dark-v11` y elimina capas ruidosas mediante `isNoisyPlaceLayer()` (`poi-label`, `airport-label`, `transit-label`, prefijo `poi`, y `source-layer` `poi_label`, `airport_label`, `transit_stop_label`) creando el estilo limpio `Karta Minimal Dark`.
2. **Interacción simplificada**: deshabilita rotación y *pitch* (`dragRotate.disable()`, `touchZoomRotate.disableRotation()`, `touchPitch.disable()`) y observa redimensionamientos del contenedor cuadrado con `ResizeObserver` → `map.resize()`.
3. **Capas GeoJSON reactivas (`karta-pins`)**:
   - `karta-pins-glow`: halo coral (`#F96F62`, radio `18`, opacidad `0.24`) filtrado solo para el pin con `selected == 1`.
   - `karta-pins-hit`: círculo transparente de radio `22` para ampliar el área táctil/clic.
   - `karta-pins`: marcador visible (`#F96F62` radio `9.5` si seleccionado; `#E7E8EA` radio `6.5` si inactivo; borde `#0F1013` de `2.5px`).
4. **Cámara y resiliencia**: `map.flyTo(..., duration: 480)` al seleccionar un pin (zoom `13.6`) o reiniciar filtros; spinner mientras `!mapReady` y pantalla de contingencia si Mapbox falla (`mapFailed`), dirigiendo al usuario al modal de resultados.
5. **Overlays en `ExploreView`**:
   - Superior: etiqueta `Corredor Tijuana – Rosarito` y botón `Reiniciar` (visible solo si `hasAnyActiveFilter`).
   - Inferior: tarjeta flotante de vista previa del pin seleccionado (foto, nombre, rating, distancia, nodo SPIDER `srv_loc_tijuana` / `srv_loc_rosarito` y enlace `Ver menú`), y botón prominente que muestra el conteo (`N resultados encontrados`) y abre `ResultsListModal`.

---

### 1.3 Navegación Híbrida (Bottom Tabs + Stack Headers + Modales/Wizards)

Karta combina tres patrones de navegación complementarios dentro del marco cuadrado:

1. **Bottom Tabs (`KartaBottomTabs.tsx`)**: visibles exclusivamente en las 4 rutas primarias definidas en `PRIMARY_TAB_ROUTES` (`/`, `/favorites`, `/account`, `/owner`). Renderizan 3 pestañas base (`Explorar`, `Favoritos`, `Cuenta`) y añaden dinámicamente una 4.ª pestaña (`Mi Local` → `/owner`) cuando `canManageRestaurants(userRole)` devuelve `true` (`role === 'owner' || role === 'admin'`).
2. **Stack Headers (`KartaStackHeader.tsx`)**: encabezado `sticky top-0 z-20` con botón circular `ArrowLeft` (prioridad: `onBack` → `backHref` → `router.back()`), título, subtítulo y slot derecho (`right`). Se usa en `/restaurants/[id]`, `/owner`, `/owner/[id]/menu` y `/admin/review`.
3. **Modales y Wizards sobre Radix Dialog**: evitan navegación innecesaria fuera del mapa o paneles de gestión y mantienen el contexto intacto:

| Componente Modal / Wizard | Ubicación | Base UI | Propósito y Flujo |
| :--- | :--- | :--- | :--- |
| `CategoriesModal` | `src/features/explore/CategoriesModal.tsx` | `KartaModal` (`sm`) | Cuadrícula de 2 columnas con opción `Todos` + cocinas desde `useCuisinesQuery()` con iconos dinámicos (`getCategoryIcon`). Selección de un clic cierra el modal y filtra `ExploreView`. |
| `FiltersModal` | `src/features/explore/FiltersModal.tsx` | `KartaModal` (`sm`) | Estado borrador (*draft*) sincronizado al abrir: presupuesto máximo (`Sin límite`, `$80`, `$150`, `$250` MXN) y chips multiselección de etiquetas dietéticas (`useDietaryTagsQuery`). Aplica o limpia filtros. |
| `ResultsListModal` | `src/features/explore/ResultsListModal.tsx` | `KartaModal` (`md`) | Lista completa sincronizada con los pines filtrados del mapa: muestra chips de filtros activos, estado abierto/cerrado, shard SPIDER (`Nodo Tijuana` / `Nodo Rosarito`), botón `Mapa` (centra cámara y cierra) y enlace `Ver menú`. |
| `DishDetailModal` | `src/features/restaurant/DishDetailModal.tsx` | `KartaModal` (`sm`) | Ficha detallada de platillo desde `RestaurantDetailView`: foto, disponibilidad, precio MXN, descripción, etiquetas dietéticas y botón optimista `Guardar platillo` / `Guardado`. |
| `AuthModal` | `src/features/account/AuthModal.tsx` | `KartaModal` (`sm`) | Selector segmentado `Iniciar sesión` / `Crear cuenta` (`KartaSegmented`). Permite login (`useLoginMutation`) o registro vertical con elección de rol `explorer` o `owner` (`useRegisterMutation`). |
| `OwnerRestaurantWizard` | `src/features/owner/OwnerRestaurantWizard.tsx` | `KartaWizardModal` (4 pasos) | Creación/edición integral: **Paso 1** Datos básicos y cocinas → **Paso 2** Ubicación SPIDER (`regionKey`, presets Tijuana/Rosarito, coordenadas) → **Paso 3** Horarios (`KartaBusinessHoursEditor`) → **Paso 4** Resumen con preview del nodo físico (`srv_loc_tijuana` / `srv_loc_rosarito`) y `Switch` para enviar a revisión. |
| `OwnerHoursModal` | `src/features/owner/OwnerHoursModal.tsx` | `KartaModal` (`md`) | Edición rápida de horarios semanales para un restaurante existente usando `KartaBusinessHoursEditor` + `useUpsertHoursMutation`. |
| `OwnerDishWizard` | `src/features/owner/OwnerDishWizard.tsx` | `KartaWizardModal` (2 pasos) | Creación/edición de platillos: **Paso 1** Nombre, precio MXN y descripción → **Paso 2** URL de imagen (con 4 presets Unsplash y vista previa), etiquetas dietéticas y `Switch` de disponibilidad. |
| Modales de confirmación y dictamen inline | `OwnerDashboardView`, `OwnerMenuView`, `AdminReviewView` | `KartaModal` (`sm`/`md`) | Confirmación destructiva de borrado de restaurante/categoría/platillo y emisión de dictamen de auditoría (`approved`, `changes_requested`, `rejected`) con checklist de faltantes. |

---

## 2. Integración de Radix UI / Radix Themes, Tailwind CSS v4 y TanStack Query

### 2.1 Radix Themes (`@radix-ui/themes`) y Sistema de Tokens

En `src/app/layout.tsx`, el orden de importación garantiza que los estilos propios y de Tailwind puedan armonizar los tokens de Radix Themes:

```tsx
import '@radix-ui/themes/styles.css';
import './globals.css';
```

El proveedor raíz envuelve toda la aplicación con la tipografía `Plus_Jakarta_Sans` (`weight: ['400', '500', '600', '700']`, variable `--font-plus-jakarta`):

```tsx
<Theme
  accentColor="tomato"
  grayColor="slate"
  appearance="dark"
  radius="large"
  scaling="100%"
>
  <QueryProvider>
    <KartaClientFrame>{children}</KartaClientFrame>
  </QueryProvider>
</Theme>
```

#### Tokens Sobrescritos en `.radix-themes` (`src/app/globals.css`)

Para alinear la escala `tomato`/`slate` de Radix con la paleta coral oscura oficial de Karta (también reflejada en `:root` y `KARTA_COLORS` de `src/lib/ui-helpers.ts`), se sobrescriben las siguientes variables CSS:

| Token Radix / Karta | Valor Hex / RGBA | Uso en la Interfaz |
| :--- | :--- | :--- |
| `--karta-outer-bg` / `.radix-themes` `background-color` | `#000000` | Fondo exterior del viewport alrededor del marco 1:1. |
| `--color-background` / `--gray-1` / `--karta-bg` | `#0F1013` | Fondo interior de la app y campos de entrada. |
| `--color-surface` / `--gray-2` / `--karta-surface-elevated` | `#16181C` | Superficie de diálogos (`.rt-DialogContent`), paneles internos y skeletons. |
| `--color-panel-solid` / `--gray-3` / `--karta-surface` | `#1E2024` | Tarjetas (`KartaCard`), header `h-16`, `KartaBottomTabs` y editor de horarios. |
| `--gray-5` / `--karta-chip` | `#31353D` | Chips neutrales, pista de `KartaSegmented` y botones secundarios. |
| `--karta-border` | `#2B2E35` | Bordes sutiles de tarjetas, divisores e inputs. |
| `--accent-9` / `--accent-a9` / `--accent-indicator` / `--accent-track` | `#F96F62` | Acento primario coral (CTAs, tabs activos, switches, progreso de wizard). |
| `--accent-10` / `--karta-accent-hover` | `#F26B5B` | Estado *hover* del acento coral. |
| `--accent-11` | `#FFA399` | Texto de alerta/error en banners coral translúcidos. |
| `--gray-11` / `--karta-muted` | `#8B8082` | Texto secundario, etiquetas de metadatos y placeholders. |
| `--gray-12` / `--karta-text` | `#E7E8EA` | Texto principal de alto contraste. |
| `.rt-DialogOverlay` | `rgba(0, 0, 0, 0.75)` + `backdrop-filter: blur(4px)` | Fondo desenfocado detrás de modales y wizards. |

#### Wrappers Accesibles sobre Primitivos Radix

- **`KartaModal`** (`src/components/ui/KartaModal.tsx`): encapsula `Dialog.Root`, `Dialog.Content`, `Dialog.Title`, `Dialog.Description` (incluye descripción `sr-only` de respaldo si no se provee `description` para cumplir ARIA) y `Dialog.Close` con `IconButton`. Soporta tamaños `sm` (`380px`), `md` (`460px`) y `lg` (`520px`), cuerpo scrollable (`max-h-[68vh]`) y footer fijo opcional.
- **`KartaWizardModal`** (`src/components/ui/KartaWizardModal.tsx`): extiende `Dialog` con contador `paso/total`, barra de progreso segmentada coral (`role="progressbar"`, `aria-valuenow`, salto interactivo a pasos anteriores completados), encabezados dinámicos por paso y footer con botones `Button` de Radix (`Atrás`/`Cancelar` y `Siguiente`/`submitLabel` con `loading={isSubmitting}`).
- **`Switch` de Radix**: utilizado en:
  - `KartaBusinessHoursEditor.tsx`: alternar `isClosed` día por día (deshabilita/oculta inputs `type="time"` mostrando `Sin servicio`).
  - `OwnerMenuView.tsx`: alternar disponibilidad de cada platillo (`isAvailable`) con actualización optimista inmediata.
  - `OwnerRestaurantWizard.tsx`: alternar envío directo a revisión (`submitForReview`).
  - `OwnerDishWizard.tsx`: definir estado inicial/actual `isAvailable` del platillo.
- **`Button`, `Flex`, `Text` de Radix**: usados transversalmente en `KartaBootSplash`, `KartaEmptyState`, `KartaStackHeader`, vistas de cuenta, favoritos, detalle, propietario y auditoría para consistencia tipográfica, estados `loading`/`disabled` y alineación.

---

### 2.2 Tailwind CSS v4

La configuración usa Tailwind CSS v4 nativo mediante `@tailwindcss/postcss` (`postcss.config.mjs`) e `@import "tailwindcss";` en la línea 1 de `src/app/globals.css` (sin `tailwind.config.js` heredado).

- **Clases canónicas y consistentes**: se emplean radios estándar (`rounded-2xl`, `rounded-xl`, `rounded-full`), dimensiones de barra (`h-16`), truncado seguro (`min-w-0 flex-1 truncate`), skeletons (`animate-pulse`) y utilidades de opacidad de color arbitrario (`bg-[#F96F62]/15`, `border-[#2ECC71]/35`).
- **Utilidades personalizadas en `globals.css`**:
  - `.karta-viewport` y `.karta-shell`: definen la geometría 1:1 y los `@media` queries responsive.
  - `.karta-grid-2`: grilla fija de 2 columnas (`grid-template-columns: repeat(2, minmax(0, 1fr))`, `gap: 12px`, reducido a `10px` en móvil), usada en el panel de métricas de `OwnerDashboardView`.
  - `.karta-no-scrollbar`: oculta barras horizontales (`scrollbar-width: none` / `::-webkit-scrollbar { display: none }`).
  - `.karta-scroll-area`: scrollbar delgado oscuro (`6px`, thumb `#31353D`, hover `#464C57`) para `<main>` y cuerpos de modales.
  - `.karta-mapbox-container`: estiliza discretamente `.mapboxgl-ctrl-attrib` y `.mapboxgl-ctrl-logo`.
  - `.karta-boot-bar-indicator` y `.karta-boot-logo-pulse`: animaciones `@keyframes` del splash inicial.
  - `input[type="time"]::-webkit-calendar-picker-indicator`: inversión de color (`filter: invert(0.82)`) para legibilidad en tema oscuro.

---

### 2.3 TanStack Query v5 (`QueryProvider` + `use-karta-queries.ts`)

#### Configuración Global (`src/providers/QueryProvider.tsx`)

`QueryProvider` instancia `QueryClient` dentro de `useState(() => new QueryClient(...))` para garantizar aislamiento por sesión de renderizado en Next.js:

```ts
new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 20_000,          // 20 s de frescura por defecto
      retry: 1,                   // 1 reintento automático en fallo transitorio
      refetchOnWindowFocus: false // Evita refetches abruptos al cambiar de ventana
    },
  },
});
```

**Overrides por naturaleza del dato en `src/hooks/use-karta-queries.ts`**:
- `useDbStatusQuery()`: `staleTime: 15_000`, `refetchInterval: 30_000` (polling periódico del estado del coordinador SPIDER).
- `useCuisinesQuery()` y `useDietaryTagsQuery()`: `staleTime: 120_000` (catálogos replicados de baja volatilidad).

#### Patrón `unwrapAction<T>` y Árbol de Llaves `kartaKeys`

Todos los Server Actions retornan `ActionResult<T>` sin lanzar excepciones de dominio hacia el cliente. `unwrapAction<T>` convierte un resultado fallido `{ ok: false, message }` en un `Error(result.message)` tipado para que TanStack Query active `isError`, `error`, `onError` y rollbacks optimistas de forma nativa:

```ts
export function unwrapAction<T>(result: ActionResult<T>): T {
  if (!result.ok) {
    throw new Error(result.message);
  }
  return result.data;
}
```

El árbol centralizado `kartaKeys` asegura coherencia en lecturas e invalidaciones por prefijo o entidad:

| Llave en `kartaKeys` | Estructura | Tipo de Dato Cacheado |
| :--- | :--- | :--- |
| `dbStatus` | `['dbStatus']` | `{ dataSource: DataSourceMode; connected: boolean }` |
| `currentUser` | `['currentUser']` | `AuthSession \| null` |
| `auditLogs(limit)` / `auditLogsPrefix` | `['auditLogs', limit]` / `['auditLogs']` | `AuditLogEntry[]` |
| `cuisines` | `['cuisines']` | `Cuisine[]` |
| `dietaryTags` | `['dietaryTags']` | `DietaryTag[]` |
| `nearby(query)` / `nearbyPrefix` | `['nearby', query]` / `['nearby']` | `NearbyResponse` |
| `restaurant(id)` / `restaurantPrefix` | `['restaurant', id]` / `['restaurant']` | `Restaurant` |
| `menu(id)` / `menuPrefix` | `['menu', id]` / `['menu']` | `RestaurantMenu` |
| `ownedMenu(id)` / `ownedMenuPrefix` | `['ownedMenu', id]` / `['ownedMenu']` | `RestaurantMenu` |
| `favoritePlaces` | `['favoritePlaces']` | `FavoritePlace[]` |
| `favoriteDishes` | `['favoriteDishes']` | `FavoriteDish[]` |
| `myRestaurants` | `['myRestaurants']` | `Restaurant[]` |
| `myAuditNotices` | `['myAuditNotices']` | `RestaurantAuditNotice[]` |
| `analytics(id)` / `analyticsPrefix` | `['analytics', id]` / `['analytics']` | `AnalyticsSummary` |
| `adminReview` | `['adminReview']` | `ReviewRestaurant[]` |

#### Actualizaciones Optimistas con Rollback Automático

Tres mutaciones de alta interacción implementan el ciclo completo `onMutate` → `onError` (rollback) → `onSettled` (reconciliación con servidor):

1. **`useToggleFavoritePlaceMutation()`**:
   - `onMutate`: cancela refetches activos de `kartaKeys.favoritePlaces`, guarda el snapshot `previous`, y alterna la presencia del restaurante en caché (lo remueve si existe o inserta `{ savedAt, restaurant: preview }` al inicio).
   - `onError`: restaura `context.previous` en `kartaKeys.favoritePlaces`.
   - `onSettled`: invalida `kartaKeys.favoritePlaces` y `kartaKeys.analytics(restaurantId)` (ya que guardar genera un evento analítico `save`).
2. **`useToggleFavoriteDishMutation()`**:
   - `onMutate`: cancela queries de `kartaKeys.favoriteDishes`, guarda `previous` y alterna el platillo en caché usando `preview`.
   - `onError`: restaura `context.previous` en `kartaKeys.favoriteDishes`.
   - `onSettled`: invalida `kartaKeys.favoriteDishes`.
3. **`useToggleDishAvailabilityMutation(restaurantId)`**:
   - `onMutate`: cancela `kartaKeys.ownedMenu(restaurantId)`, toma snapshot `previous`, y mapea inmutablemente `categories → dishes` actualizando `isAvailable` del `dishId` objetivo para que el `Switch` responda en `0 ms`.
   - `onError`: revierte `kartaKeys.ownedMenu(restaurantId)` al estado `context.previous`.
   - `onSettled`: invalida `ownedMenu(restaurantId)`, `menu(restaurantId)`, `nearbyPrefix` (afecta `minPrice` y filtros dietéticos) y `auditLogsPrefix`.

#### Invalidación Selectiva y Manejo de Estados (`isLoading` / `isError`)

- **Mutaciones de sesión (`login`, `register`, `switchDemoRole`)**: escriben inmediatamente `queryClient.setQueryData(kartaKeys.currentUser, session)` e invalidan las llaves dependientes de usuario (`favoritePlaces`, `favoriteDishes`, `myRestaurants`, `myAuditNotices`, `adminReview`, `auditLogsPrefix`, y en `switchDemoRole` también `ownedMenuPrefix` y `analyticsPrefix`).
- **Cierre de sesión (`useLogoutMutation`)**: establece `currentUser` en `null` y ejecuta `removeQueries` sobre las colecciones privadas (`favoritePlaces`, `favoriteDishes`, `myRestaurants`, `myAuditNotices`, `adminReview`) para no dejar datos del usuario anterior en memoria.
- **Borrado de restaurante (`useDeleteRestaurantMutation`)**: ejecuta `removeQueries` sobre `kartaKeys.restaurant(restaurantId)` además de invalidar listados.
- **Estados en UI**: todas las vistas consumen `isLoading` para mostrar esqueletos `animate-pulse` (en lugar de pantallas en blanco) e `isError` + `error.message` para renderizar `KartaEmptyState` o banners `role="alert"` sin romper el flujo de usuario.

#### Flujo Completo UI → TanStack Query → Server Actions → `db.ts` → `karta_coord` (SPIDER)

```mermaid
flowchart LR
    subgraph Client["Cliente React (Web Cuadradita)"]
        UI["Vistas & Modales\n(ExploreView, OwnerMenuView, etc.)"]
        TQ["TanStack Query v5\n(use-karta-queries.ts + kartaKeys)"]
        OPT["Caché Optimista\n(onMutate / rollback onError)"]
    end

    subgraph NextServer["Next.js 15 Server Runtime"]
        SA["Server Actions ('use server')\nauth / catalog / owner / interaction"]
        SEC["Seguridad y Contratos\nsession.ts (HMAC-SHA256)\nvalidation.ts + action-result.ts"]
        DB["Repositorio src/lib/db.ts\nPool mysql2 + withActorConnection\n(SET @karta_actor_id, @karta_actor_role)"]
        MEM["Respaldo Automático\ndemo-memory (globalThis)"]
    end

    subgraph Spider["MariaDB 11 SPIDER (karta_coord)"]
        COORD["Tablas Locales & Vistas\nrestaurants, business_hours, menu_categories,\ndishes, favorites, audit_logs, v_users_unified"]
        SHARD["Tablas Proxy SPIDER\nusers_auth_spider, users_profile_spider,\nlocations (region_key), analytics_events,\ncuisines/dietary_tags_replica_spider"]
    end

    UI -->|"invoca hook"| TQ
    TQ <-->|"snapshot / rollback"| OPT
    TQ -->|"RPC POST (ActionResult&lt;T&gt;)"| SA
    SA --> SEC
    SEC --> DB
    DB -->|"isMysqlActive() == true"| COORD
    DB -->|"isMysqlActive() == true"| SHARD
    DB -.->|"fallback si pool falla"| MEM
    SA -->|"unwrapAction&lt;T&gt;"| TQ
    TQ -->|"re-render + invalidación"| UI
```

---

## 3. Mapa Completo de Server Actions y Comunicación Front ↔ Back

El proyecto expone exactamente **36 Server Actions** distribuidos en 4 archivos bajo `src/actions/`. Todos siguen la convención de retornar `Promise<ActionResult<T>>` y, cuando interactúan con `karta_coord`, degradan automáticamente a `demo-memory` si el pool MySQL no responde (`HEALTH_CACHE_TTL_MS = 30_000 ms`).

> **Nota sobre `withActorConnection`:** Las operaciones de escritura que disparan triggers de auditoría en `karta_coord` ejecutan previamente `SET @karta_actor_id = ?, @karta_actor_role = ?` sobre la conexión dedicada antes del DML (`INSERT`/`UPDATE`/`DELETE`), propagando la identidad del actor a los triggers de `audit_logs`.

---

### 3.1 `src/actions/auth.actions.ts` (7 Server Actions)

| Server Action y Hook TanStack Query | Componente(s) y Momento de Invocación | Destino en `karta_coord` y Contexto Actor | Contrato TypeScript (Entrada → Salida) |
| :--- | :--- | :--- | :--- |
| **`getDbStatusAction`**<br>Hook: `useDbStatusQuery()` | `RoleSwitcherBar.tsx` — al montar la app y por **polling cada 30 s** (`staleTime: 15_000`). | Pool `karta_coord`: ejecuta `SELECT 1` vía `isMysqlActive()` (cacheado 30 s). **Sin** `withActorConnection`. | **Entrada:** *(ninguna)*<br>**Salida:** `ActionResult<{ dataSource: DataSourceMode; connected: boolean }>` |
| **`getCurrentUserAction`**<br>Hook: `useCurrentUserQuery()` | `KartaClientFrame.tsx`, `AccountView.tsx`, `FavoritesView.tsx`, `RestaurantDetailView.tsx`, `OwnerDashboardView.tsx`, `OwnerMenuView.tsx`, `AdminReviewView.tsx` — al montar (compartido vía caché `kartaKeys.currentUser`). | Lee cookie `karta_session` → `SELECT ... FROM v_users_unified WHERE id = ?` (vista que une `users_auth_spider` + `users_profile_spider`). Si no existe, limpia cookie. **Sin** `withActorConnection`. | **Entrada:** *(ninguna)*<br>**Salida:** `ActionResult<AuthSession \| null>` |
| **`loginAction`**<br>Hook: `useLoginMutation()` | `AuthModal.tsx` — al hacer *submit* del formulario en modo `login`. | `SELECT ... FROM v_users_unified WHERE LOWER(email) = ?`; compara `bcryptjs`; fija cookie; `INSERT INTO audit_logs` (`action_type = 'LOGIN'`, `table_name = 'users_auth'`). **Sin** `withActorConnection` (auditoría explícita). | **Entrada:** `LoginInput`<br>**Salida:** `ActionResult<AuthSession>` |
| **`registerAction`**<br>Hook: `useRegisterMutation()` | `AuthModal.tsx` — al hacer *submit* del formulario en modo `register` (rol `explorer` o `owner`). | Valida unicidad en `v_users_unified`; **`withActorConnection`** (`SET @karta_actor_id, @karta_actor_role`) + transacción `INSERT` en `karta_coord.users_auth_spider` y `karta_coord.users_profile_spider` (fragmentación vertical) + `SELECT` en `karta_coord.v_users_unified`; además `INSERT INTO audit_logs` (`REGISTER`). | **Entrada:** `RegisterInput`<br>**Salida:** `ActionResult<AuthSession>` |
| **`logoutAction`**<br>Hook: `useLogoutMutation()` | `AccountView.tsx` — al hacer clic en el botón `Cerrar sesión`. | No consulta la BD; limpia cookie HTTP-only `karta_session` (`maxAge: 0`). **Sin** `withActorConnection`. | **Entrada:** *(ninguna)*<br>**Salida:** `ActionResult<{ ok: true }>` |
| **`switchDemoRoleAction`**<br>Hook: `useSwitchDemoRoleMutation()` | `OwnerDashboardView.tsx`, `OwnerMenuView.tsx` (botón `Cambiar a modo Dueño`) y `AdminReviewView.tsx` (botón `Cambiar a modo Admin`) en vistas con rol insuficiente. | `SELECT ... FROM v_users_unified` buscando correo semilla (`ava@karta.app`, `owner@karta.app`, `admin@karta.app`) o primer usuario del rol; fija cookie; `INSERT INTO audit_logs` (`ROLE_SWITCH`, `table_name = 'v_users_unified'`). **Sin** `withActorConnection`. | **Entrada:** `role: UserRole`<br>**Salida:** `ActionResult<AuthSession>` |
| **`getRecentAuditLogsAction`**<br>Hook: `useRecentAuditLogsQuery(limit, enabled)` | `AccountView.tsx` — bajo demanda (`limit = 6`) cuando el usuario autenticado expande el acordeón `Registro de Auditoría (audit_logs)`. | `SELECT id, actor_id, actor_role, action_type, table_name, record_id, summary, created_at FROM audit_logs ORDER BY id DESC LIMIT ?` (acotado a `1..100`). **Sin** `withActorConnection`. | **Entrada:** `limit?: number` (default `25`)<br>**Salida:** `ActionResult<AuditLogEntry[]>` |

---

### 3.2 `src/actions/catalog.actions.ts` (5 Server Actions)

| Server Action y Hook TanStack Query | Componente(s) y Momento de Invocación | Destino en `karta_coord` y Contexto Actor | Contrato TypeScript (Entrada → Salida) |
| :--- | :--- | :--- | :--- |
| **`getCuisinesAction`**<br>Hook: `useCuisinesQuery()` | `ExploreView.tsx` (para `CategoriesModal` y etiqueta activa) y `OwnerRestaurantWizard.tsx` — al montar (`staleTime: 120_000`). | Lee réplica SPIDER `SELECT id, name, icon_url FROM karta_coord.cuisines_replica_spider ORDER BY name ASC`; si falla/vacía, hace fallback a tabla maestra local `karta_coord.cuisines`. **Sin** `withActorConnection`. | **Entrada:** *(ninguna)*<br>**Salida:** `ActionResult<Cuisine[]>` |
| **`getDietaryTagsAction`**<br>Hook: `useDietaryTagsQuery()` | `ExploreView.tsx`, `FiltersModal.tsx` y `OwnerDishWizard.tsx` — al montar (`staleTime: 120_000`). | Lee réplica SPIDER `SELECT id, name FROM karta_coord.dietary_tags_replica_spider ORDER BY name ASC`; fallback a tabla local `karta_coord.dietary_tags`. **Sin** `withActorConnection`. | **Entrada:** *(ninguna)*<br>**Salida:** `ActionResult<DietaryTag[]>` |
| **`getNearbyRestaurantsAction`**<br>Hook: `useNearbyRestaurantsQuery(query)` | `ExploreView.tsx` — al montar y reactivamente al cambiar `debouncedQuery` (debounce `280 ms`), `selectedCuisineId`, `openNow`, `maxPrice` o `dietaryTagIds`. | Consulta `karta_coord.restaurants` (`status = 'active'`), hidrata `karta_coord.locations` (con filtro `region_key` opcional para *partition pruning* SPIDER entre `srv_loc_tijuana` y `srv_loc_rosarito`), `karta_coord.business_hours`, `restaurant_cuisines` + `cuisines`, `menu_categories`, `dishes` (`is_available = 1`) y `dish_dietary_tags` + `dietary_tags`. Calcula distancia Haversine, `minPrice`, `isOpen` y `spiderNode`. **Sin** `withActorConnection`. | **Entrada:** `NearbyQueryInput`<br>**Salida:** `ActionResult<NearbyResponse>` |
| **`getRestaurantDetailAction`**<br>Hook: `useRestaurantDetailQuery(id)` | `RestaurantDetailView.tsx` (`/restaurants/[id]`) — al montar la vista cuando `id.trim().length > 0`. | `SELECT ... FROM restaurants WHERE id = ?` + hidratación en `karta_coord.locations`, `karta_coord.business_hours`, `restaurant_cuisines` + `cuisines`. Si `status !== 'active'`, valida sesión contra `v_users_unified` para permitir solo a `owner` o `admin`. **Sin** `withActorConnection`. | **Entrada:** `restaurantId: string`<br>**Salida:** `ActionResult<Restaurant>` |
| **`getRestaurantMenuAction`**<br>Hook: `useRestaurantMenuQuery(id)` | `RestaurantDetailView.tsx` (`/restaurants/[id]`) — al montar la vista pública del restaurante. | `restaurants` (verificación existencia), `menu_categories` (ordenado por `display_order, id`), `dishes` filtrando `AND is_available = 1`, y `dish_dietary_tags` + `dietary_tags`. **Sin** `withActorConnection`. | **Entrada:** `restaurantId: string`<br>**Salida:** `ActionResult<RestaurantMenu>` |

---

### 3.3 `src/actions/owner.actions.ts` (18 Server Actions)

> Todas las acciones de este archivo validan sesión y rol con `requireRole(['owner', 'admin'])` (excepto las 2 de auditoría administrativa que exigen `requireRole(['admin'])`) consultando `v_users_unified`. Las acciones por recurso verifican además pertenencia con `verifyRestaurantOwnership`, `findCategoryOwnerMeta` o `findDishOwnerMeta`.

| Server Action y Hook TanStack Query | Componente(s) y Momento de Invocación | Destino en `karta_coord` y Contexto Actor | Contrato TypeScript (Entrada → Salida) |
| :--- | :--- | :--- | :--- |
| **`getMyRestaurantsAction`**<br>Hook: `useMyRestaurantsQuery(enabled)` | `OwnerDashboardView.tsx` — al montar cuando `canManageRestaurants(role)` es `true`. | `SELECT ... FROM restaurants` (`WHERE owner_id = ?` para `owner`; todos ordenados por `updated_at DESC` para `admin`) + hidratación de `locations`, `business_hours`, `restaurant_cuisines` + `cuisines`. **Sin** `withActorConnection`. | **Entrada:** *(ninguna)*<br>**Salida:** `ActionResult<Restaurant[]>` |
| **`getOwnedMenuAction`**<br>Hook: `useOwnedMenuQuery(id, enabled)` | `OwnerMenuView.tsx` (`/owner/[id]/menu`) — al montar si `isOwner` es `true`. | Verifica propiedad en `restaurants`, luego lee `menu_categories`, `dishes` (**incluyendo `is_available = 0`**) y `dish_dietary_tags` + `dietary_tags`. **Sin** `withActorConnection`. | **Entrada:** `restaurantId: string`<br>**Salida:** `ActionResult<RestaurantMenu>` |
| **`getMyAuditNoticesAction`**<br>Hook: `useMyAuditNoticesQuery(enabled)` | `OwnerDashboardView.tsx` — al montar si `isOwner` es `true`. | `SELECT id, owner_id, restaurant_id, restaurant_name, decision, reason, missing_items, created_at FROM restaurant_audit_notices WHERE owner_id = ? ORDER BY created_at DESC`. **Sin** `withActorConnection`. | **Entrada:** *(ninguna)*<br>**Salida:** `ActionResult<RestaurantAuditNotice[]>` |
| **`createRestaurantAction`**<br>Hook: `useCreateRestaurantMutation()` | `OwnerRestaurantWizard.tsx` — paso final al guardar un restaurante nuevo (`isEditing === false`). | **`withActorConnection`** (`SET @karta_actor_id, @karta_actor_role`): `INSERT INTO restaurants (..., status='draft')` + `INSERT IGNORE INTO restaurant_cuisines`; recarga entidad hidratada. | **Entrada:** `CreateRestaurantInput`<br>**Salida:** `ActionResult<Restaurant>` |
| **`updateRestaurantAction`**<br>Hook: `useUpdateRestaurantMutation()` | `OwnerRestaurantWizard.tsx` — paso final al editar un restaurante existente (`isEditing === true`). | **`withActorConnection`**: `UPDATE restaurants SET ... WHERE id = ?`; si cambia `cuisineIds`, ejecuta `DELETE` + `INSERT IGNORE` en `restaurant_cuisines`; recarga entidad hidratada. | **Entrada:** `UpdateRestaurantInput`<br>**Salida:** `ActionResult<Restaurant>` |
| **`deleteRestaurantAction`**<br>Hook: `useDeleteRestaurantMutation()` | `OwnerDashboardView.tsx` — al confirmar el modal `Eliminar restaurante`. | **`withActorConnection`**: elimina primero en tablas proxy SPIDER (`DELETE FROM locations WHERE restaurant_id = ?`, `DELETE FROM analytics_events WHERE restaurant_id = ?`) y luego `DELETE FROM restaurants WHERE id = ?` (cascada local). | **Entrada:** `restaurantId: string`<br>**Salida:** `ActionResult<DeleteResult>` |
| **`upsertLocationAction`**<br>Hook: `useUpsertLocationMutation()` | `OwnerRestaurantWizard.tsx` — paso final inmediatamente después de crear/actualizar el restaurante. | **`withActorConnection`** + transacción: `DELETE FROM karta_coord.locations WHERE restaurant_id = ?` + `INSERT INTO karta_coord.locations (..., region_key, ...)` (enrutamiento horizontal SPIDER a `srv_loc_tijuana` si `TIJUANA`, o `srv_loc_rosarito` si `ROSARITO`/`ENSENADA`/`OTROS`) + `SELECT ... WHERE restaurant_id = ? AND region_key = ?`. | **Entrada:** `UpsertLocationInput`<br>**Salida:** `ActionResult<RestaurantLocation>` |
| **`upsertHoursAction`**<br>Hook: `useUpsertHoursMutation()` | `OwnerRestaurantWizard.tsx` (paso final) y `OwnerHoursModal.tsx` (botón `Guardar horarios`). | **`withActorConnection`**: `DELETE FROM business_hours WHERE restaurant_id = ?` + `INSERT INTO business_hours` por cada día (normalizado `HH:MM:00`) + `SELECT` ordenado por `day_of_week ASC`. | **Entrada:** `UpsertHoursInput`<br>**Salida:** `ActionResult<BusinessHour[]>` |
| **`submitRestaurantAction`**<br>Hook: `useSubmitRestaurantMutation()` | `OwnerDashboardView.tsx` (botón `Enviar a revisión` en locales `draft`) y `OwnerRestaurantWizard.tsx` (si el `Switch` `submitForReview` está activo). | Valida que exista `location` registrada; **`withActorConnection`**: `UPDATE restaurants SET status = 'pending_review' WHERE id = ?` + recarga hidratada. | **Entrada:** `restaurantId: string`<br>**Salida:** `ActionResult<Restaurant>` |
| **`createCategoryAction`**<br>Hook: `useCreateCategoryMutation()` | `OwnerMenuView.tsx` — al enviar el formulario inline `Nueva categoría`. | **`withActorConnection`**: `INSERT INTO menu_categories (restaurant_id, name, display_order) VALUES (?, ?, ?)`. | **Entrada:** `CreateCategoryInput`<br>**Salida:** `ActionResult<MenuCategory>` |
| **`updateCategoryAction`**<br>Hook: `useUpdateCategoryMutation(restaurantId)` | Expuesto en `use-karta-queries.ts` como contrato CRUD completo de categorías para `OwnerMenuView` (actualmente reservado para renombrado/reordenamiento). | Verifica propiedad vía JOIN `menu_categories` + `restaurants`; **`withActorConnection`**: `UPDATE menu_categories SET name = ? [, display_order = ?] WHERE id = ?` + recarga en menú. | **Entrada:** `UpdateCategoryInput`<br>**Salida:** `ActionResult<MenuCategory>` |
| **`deleteCategoryAction`**<br>Hook: `useDeleteCategoryMutation(restaurantId)` | `OwnerMenuView.tsx` — al confirmar el modal `Eliminar categoría`. | Verifica propiedad vía `menu_categories` + `restaurants`; **`withActorConnection`**: `DELETE FROM menu_categories WHERE id = ?` (elimina platillos asociados por cascada). | **Entrada:** `categoryId: number`<br>**Salida:** `ActionResult<DeleteResult>` |
| **`createDishAction`**<br>Hook: `useCreateDishMutation(restaurantId)` | `OwnerDishWizard.tsx` — paso final al crear un nuevo platillo (`isEditing === false`). | Verifica propiedad de `categoryId`; **`withActorConnection`**: `INSERT INTO dishes` + `INSERT IGNORE INTO dish_dietary_tags`; consulta `dishes` + `dish_dietary_tags` + `dietary_tags`. | **Entrada:** `CreateDishInput`<br>**Salida:** `ActionResult<Dish>` |
| **`updateDishAction`**<br>Hook: `useUpdateDishMutation(restaurantId)` | `OwnerDishWizard.tsx` — paso final al editar un platillo existente (`isEditing === true`). | Verifica propiedad vía JOIN `dishes → menu_categories → restaurants`; **`withActorConnection`**: `UPDATE dishes SET ... WHERE id = ?` y sincronización `DELETE` + `INSERT IGNORE` en `dish_dietary_tags`. | **Entrada:** `UpdateDishInput`<br>**Salida:** `ActionResult<Dish>` |
| **`toggleDishAvailabilityAction`**<br>Hook: `useToggleDishAvailabilityMutation(restaurantId)` | `OwnerMenuView.tsx` — al accionar el Radix `<Switch>` `Activo`/`Agotado` en cada platillo (con actualización optimista y rollback). | Verifica propiedad vía `findDishOwnerMeta`; **`withActorConnection`**: `UPDATE dishes SET is_available = ? WHERE id = ?` y recarga del platillo. | **Entrada:** `dishId: string, isAvailable: boolean`<br>**Salida:** `ActionResult<Dish>` |
| **`deleteDishAction`**<br>Hook: `useDeleteDishMutation(restaurantId)` | `OwnerMenuView.tsx` — al confirmar el modal `Eliminar platillo`. | Verifica propiedad vía `findDishOwnerMeta`; **`withActorConnection`**: `DELETE FROM dishes WHERE id = ?`. | **Entrada:** `dishId: string`<br>**Salida:** `ActionResult<DeleteResult>` |
| **`getAdminPendingReviewAction`**<br>Hook: `useAdminPendingReviewQuery(enabled)` | `AdminReviewView.tsx` (`/admin/review`) — al montar si `session.user.role === 'admin'`. | `SELECT ... FROM restaurants WHERE status = 'pending_review' ORDER BY updated_at ASC`, hidrata `locations`/`business_hours`/`cuisines`, y enriquece datos del dueño desde `v_users_unified`. **Sin** `withActorConnection`. | **Entrada:** *(ninguna)*<br>**Salida:** `ActionResult<ReviewRestaurant[]>` |
| **`submitAuditDecisionAction`**<br>Hook: `useSubmitAuditDecisionMutation()` | `AdminReviewView.tsx` — al confirmar el modal de dictamen (`Aprobar`, `Pedir cambios`, `Rechazar`). | **`withActorConnection`**: `SELECT` en `restaurants`, `UPDATE restaurants SET status = ?` (`approved → active`, `changes_requested → draft`, `rejected → suspended`), e `INSERT INTO restaurant_audit_notices` (con `missing_items` en JSON). | **Entrada:** `AuditDecisionInput`<br>**Salida:** `ActionResult<{ decision: RestaurantAuditDecision }>` |

---

### 3.4 `src/actions/interaction.actions.ts` (6 Server Actions)

| Server Action y Hook TanStack Query | Componente(s) y Momento de Invocación | Destino en `karta_coord` y Contexto Actor | Contrato TypeScript (Entrada → Salida) |
| :--- | :--- | :--- | :--- |
| **`getFavoritePlacesAction`**<br>Hook: `useFavoritePlacesQuery(enabled)` | `FavoritesView.tsx` y `RestaurantDetailView.tsx` — al montar cuando `isAuthenticated === true`. | Valida usuario en `v_users_unified`; lee `user_favorites_places` (`WHERE user_id = ? ORDER BY created_at DESC`), consulta `restaurants` e hidrata `locations`, `business_hours` y `cuisines`. **Sin** `withActorConnection`. | **Entrada:** *(ninguna)*<br>**Salida:** `ActionResult<FavoritePlace[]>` |
| **`toggleFavoritePlaceAction`**<br>Hook: `useToggleFavoritePlaceMutation()` | `RestaurantDetailView.tsx` (botón corazón en `KartaStackHeader`) y `FavoritesView.tsx` (botón corazón para quitar) — clic interactivo con **actualización optimista**. | Valida existencia en `restaurants`; alterna fila en `user_favorites_places` (`DELETE` o `INSERT`). Si el resultado es `saved: true`, además ejecuta `INSERT INTO analytics_events (..., event_type='save')` (enrutado por SPIDER a `srv_events_conversion`). **Sin** `withActorConnection`. | **Entrada:** `restaurantId: string`<br>**Salida:** `ActionResult<ToggleResult>` |
| **`getFavoriteDishesAction`**<br>Hook: `useFavoriteDishesQuery(enabled)` | `FavoritesView.tsx` y `RestaurantDetailView.tsx` — al montar cuando `isAuthenticated === true`. | Lee `user_favorites_dishes` (`WHERE user_id = ? ORDER BY created_at DESC`), une `dishes → menu_categories → restaurants` y carga `dish_dietary_tags` + `dietary_tags`. **Sin** `withActorConnection`. | **Entrada:** *(ninguna)*<br>**Salida:** `ActionResult<FavoriteDish[]>` |
| **`toggleFavoriteDishAction`**<br>Hook: `useToggleFavoriteDishMutation()` | `RestaurantDetailView.tsx` (corazón en tarjeta de platillo), `DishDetailModal.tsx` (botón `Guardar platillo`) y `FavoritesView.tsx` (tab `Platillos`) — clic con **actualización optimista**. | Valida existencia en `dishes`; alterna fila en `user_favorites_dishes` (`DELETE` o `INSERT`). **Sin** `withActorConnection`. | **Entrada:** `dishId: string`<br>**Salida:** `ActionResult<ToggleResult>` |
| **`trackAnalyticsEventAction`**<br>Hook: `useTrackAnalyticsEventMutation()` | `ExploreView.tsx` (`view_pin` al tocar un pin en el mapa o `Mapa` en resultados) y `RestaurantDetailView.tsx` (`view_menu` una vez al montar por restaurante; `click_navigation` al pulsar `Cómo llegar`). | Permite sesión opcional (`userId: session?.userId ?? null`); verifica existencia en `restaurants`; `INSERT INTO analytics_events (restaurant_id, user_id, event_type)` (tabla particionada SPIDER: `view_pin`/`view_menu` → `srv_events_discovery`; `click_navigation`/`save` → `srv_events_conversion`). **Sin** `withActorConnection`. | **Entrada:** `TrackAnalyticsInput`<br>**Salida:** `ActionResult<{ ok: true }>` |
| **`getRestaurantAnalyticsAction`**<br>Hook: `useRestaurantAnalyticsQuery(id, enabled)` | `OwnerDashboardView.tsx` (`RestaurantAnalyticsPanel`) — al montar cada tarjeta con métricas expandidas (`showAnalytics === true`). | Valida rol `owner`/`admin` y pertenencia del restaurante; `SELECT event_type, COUNT(*) AS event_count FROM analytics_events WHERE restaurant_id = ? GROUP BY event_type` (agregación transparente sobre ambos shards de eventos SPIDER). **Sin** `withActorConnection`. | **Entrada:** `restaurantId: string`<br>**Salida:** `ActionResult<AnalyticsSummary>` |

---

## 4. Gestión de Sesión, Seguridad y Tipado Estricto

### 4.1 Cookie HTTP-only Firmada HMAC-SHA256 (`src/lib/session.ts`)

La autenticación no expone JWTs en `localStorage` ni tokens accesibles a JavaScript del navegador. El estado de sesión reside exclusivamente en una cookie HTTP-only firmada en el servidor:

- **Nombre y vigencia**: `karta_session`, con `maxAge = 60 * 60 * 24 * 7` (**7 días**).
- **Formato del token**: `<encodedPayload>.<signature>`, donde `encodedPayload` es `Buffer.from(JSON.stringify({ userId, role }), 'utf8').toString('base64url')` y `signature` es el HMAC-SHA256 en `base64url` usando `process.env.SESSION_SECRET` (con secreto de desarrollo de respaldo si no está definido).
- **Verificación resistente a ataques de temporización**: `decodeSession()` recalcula el HMAC esperado, compara longitudes de buffer y valida la firma con **`crypto.timingSafeEqual(providedBuf, expectedBuf)`**, verificando luego en tiempo de ejecución que `userId` sea un string no vacío y `isUserRole(parsed.role)` sea válido.
- **Atributos de seguridad de la cookie**:
  - `httpOnly: true` (inaccesible desde `document.cookie`, mitigando XSS).
  - `sameSite: 'lax'` (protección frente a CSRF en navegación estándar).
  - `secure: process.env.NODE_ENV === 'production'` (solo HTTPS en producción).
  - `path: '/'`.
- **Protección de credenciales**: las contraseñas nuevas se cifran con `bcryptjs.hash(password, 10)` en `registerAction` y se validan con `bcryptjs.compare` en `loginAction`. Nunca se devuelven `passwordHash` en `User` ni en `AuthSession`.

### 4.2 Verificación de Permisos por Rol (`explorer`, `owner`, `admin`)

Cada Server Action revalida la sesión directamente en servidor (nunca confía únicamente en la visibilidad de pestañas o botones del cliente) y vuelve a consultar `findUserById(payload.userId)` en `v_users_unified` para confirmar que la cuenta y su rol siguen vigentes:

| Helper / Mecanismo | Archivo | Regla de Autorización | Código de Error Retornado |
| :--- | :--- | :--- | :--- |
| `requireAuthenticatedUser()` | `interaction.actions.ts` | Exige cookie válida y usuario existente (`explorer`, `owner` o `admin`). | `UNAUTHORIZED` |
| `requireRole(allowedRoles)` | `owner.actions.ts` | Exige sesión vigente y que `user.role` pertenezca a `['owner', 'admin']` o `['admin']`. | `UNAUTHORIZED` / `FORBIDDEN` |
| `verifyRestaurantOwnership(restaurantId, user)` | `owner.actions.ts` | Permite la operación solo si `user.role === 'admin'` o `restaurant.ownerId === user.id`. | `NOT_FOUND` / `FORBIDDEN` |
| `findCategoryOwnerMeta` / `findDishOwnerMeta` | `db.ts` + `owner.actions.ts` | Resuelve mediante `INNER JOIN` hasta `restaurants.owner_id` que la categoría o platillo pertenezca al actor (o sea `admin`). | `NOT_FOUND` / `FORBIDDEN` |
| Visibilidad de detalle público | `catalog.actions.ts` | Si `restaurant.status !== 'active'`, solo `admin` o el `ownerId` propietario pueden consultarlo en `getRestaurantDetailAction`. | `NOT_FOUND` |
| Analíticas de restaurante | `interaction.actions.ts` | Exige rol `owner`/`admin` y verificación explícita de propiedad sobre `restaurantId`. | `UNAUTHORIZED` / `FORBIDDEN` |

### 4.3 Validadores Estrictos (`src/lib/validation.ts`)

Toda entrada de usuario pasa por validadores puros y deterministas que devuelven la unión discriminada `ValidationResult<T>` (`{ valid: true; data: T } | { valid: false; message: string; fieldErrors: Record<string, string> }`):

- **Type Guards de dominio**: `isUserRole`, `isRegionKey`, `isAnalyticsEventType`, `isAuditDecision`, `isAuditMissingItem` validan valores dinámicos (incluyendo lecturas de BD y sesiones) contra las tuplas `as const` de `src/types/karta.ts`.
- **Sanitización de seguridad**:
  - `isSafeImageUrl(value)`: acepta únicamente esquemas seguros (`https://`, `http://`, rutas relativas `/` o `data:image/`), bloqueando esquemas peligrosos como `javascript:`.
  - `sanitizePositiveIntIds(ids)`: elimina duplicados y descarta valores no enteros o `<= 0` en arreglos de `cuisineIds` y `dietaryTagIds`.
  - Normalización de correos (`trim().toLowerCase()`), monedas (`toUpperCase().slice(0, 5)`), coordenadas (`toFixed(8)` en rango `[-90, 90]` y `[-180, 180]`), precios (`>= 0`, `<= 999999`, `toFixed(2)`) y horarios (`HH:MM` con `TIME_HH_MM_REGEX`, prohibiendo días duplicados `0..6`).
- **Validadores de DTOs**: `validateLoginInput`, `validateRegisterInput`, `validateCreateRestaurantInput`, `validateUpdateRestaurantInput`, `validateUpsertLocationInput`, `validateUpsertHoursInput`, `validateCreateCategoryInput`, `validateUpdateCategoryInput`, `validateCreateDishInput`, `validateUpdateDishInput`, `validateAuditDecisionInput`.
- **Lógica geoespacial, horaria y de sharding**:
  - `haversineMeters(lat1, lng1, lat2, lng2)`: cálculo exacto de distancia en metros.
  - `getCurrentDayAndTime()` + `isOpenAt()`: evalúa apertura en zona horaria fija `America/Tijuana`, soportando turnos nocturnos (`open > close`).
  - `resolveSpiderLocationNode(regionKey)`: mapea `TIJUANA → 'srv_loc_tijuana'` y el resto (`ROSARITO`, `ENSENADA`, `OTROS`) a `'srv_loc_rosarito'`.

### 4.4 Garantía de Cero `any` / `unknown` y Tipado Estricto End-to-End

El proyecto mantiene una disciplina estricta de tipado desde la fila SQL hasta el prop de React:

1. **Compilador (`tsconfig.json`)**: `strict: true`, `noImplicitAny: true`, `strictNullChecks: true`, `allowJs: false`, verificado con `npm run typecheck` (`tsc --noEmit`).
2. **Fuente única de verdad (`src/types/karta.ts`)**: define tuplas inmutables `as const` (`USER_ROLES`, `RESTAURANT_STATUSES`, `ANALYTICS_EVENT_TYPES`, `REGION_KEYS`, `SPIDER_NODE_NAMES`, `AUDIT_ACTION_TYPES`, `RESTAURANT_AUDIT_DECISIONS`, `RESTAURANT_AUDIT_MISSING_ITEMS`), tipos JSON estrictos (`JsonPrimitive`, `JsonValue`, `JsonObject`), entidades de dominio y todos los DTOs de entrada/salida.
3. **Capa SQL tipada (`src/lib/db.ts`)**: cada consulta usa interfaces dedicadas que extienden `RowDataPacket` (`UserUnifiedRow`, `RestaurantRow`, `LocationRow`, `BusinessHourRow`, `CategoryRow`, `DishRow`, `AnalyticsRow`, `AuditNoticeRow`, `AuditLogRow`, etc.) y `ResultSetHeader` para DML, con mappers explícitos (`mapUserRow`, `mapLocationRow`, `mapBusinessHourRow`).
4. **Contrato de respuesta discriminado (`src/lib/action-result.ts`)**: `ActionResult<T> = ActionSuccess<T> | ActionFailure` con catálogo cerrado de códigos `ActionErrorCode` (`VALIDATION_ERROR`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, `DATABASE_ERROR`, `INTERNAL_ERROR`), consumido uniformemente por `unwrapAction<T>` en todos los hooks de TanStack Query.
