-- ============================================================================
-- KARTA — Script 02: Tablas repartidas (Fragmentación Vertical y Horizontal)
-- ============================================================================
-- ¿PARA QUÉ SIRVE ESTE ARCHIVO?
--   Ya que el Script 01 prendió SPIDER y creó las bases de datos, aquí creamos
--   las tablas que van a vivir REPARTIDAS entre varios nodos y sus "puentes"
--   en el coordinador (`karta_coord`) para que la app las use sin complicaciones.
--
-- ¿CÓMO FUNCIONAN LAS DOS FORMAS DE REPARTIR DATOS AQUÍ?
--   1) Fragmentación VERTICAL (partir por columnas):
--      Separamos los datos de un mismo usuario en dos nodos: en uno lo privado
--      (correo, contraseña y rol) y en otro lo público/cotidiano (nombre,
--      presupuesto, avatar). Luego una VISTA los vuelve a juntar al vuelo.
--   2) Fragmentación HORIZONTAL (partir por filas):
--      Usamos la misma estructura de tabla en dos nodos, pero repartimos los
--      registros según una regla (por ciudad en `locations` y por tipo de
--      acción en `analytics_events`). SPIDER decide solito a qué nodo mandarlos.
--
-- REQUISITO: Haber corrido antes `sql/01_spider_plugin_servers.sql`.
-- RE-EJECUCIÓN: Seguro de volver a correr (respeta las tablas con datos en los
--               nodos y solo reconstruye los puentes SPIDER y la vista).
-- ============================================================================

-- ============================================================================
-- SECCIÓN A: FRAGMENTACIÓN VERTICAL DE `users` (partir columnas en 2 nodos)
-- ============================================================================
-- ¿Por qué partir la tabla de usuarios en dos?
--   * `users_auth` guarda solo lo delicado (email, password_hash, role) en un
--     nodo aparte y mejor vigilado.
--   * `users_profile` guarda lo que la app lee a cada rato (nombre, presupuesto
--     y avatar). Así, mostrar tu perfil nunca expone ni toca contraseñas.
-- ¿Cómo trabajan juntas?
--   Ambas tablas comparten exactamente el mismo `id` de usuario. Las tablas
--   InnoDB de los nodos guardan los datos reales, y las tablas SPIDER en
--   `karta_coord` actúan como ventanas conectadas hacia ellas.

-- A.1 Tabla real 1 (InnoDB): aquí se guardan físicamente las credenciales y roles.
CREATE TABLE IF NOT EXISTS karta_node_auth.users_auth (
  id            CHAR(36)     NOT NULL,
  email         VARCHAR(150) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role          VARCHAR(20)  NOT NULL DEFAULT 'explorer',
  created_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_auth_email (email),
  KEY idx_users_auth_role (role)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- A.2 Tabla real 2 (InnoDB): aquí se guardan físicamente el nombre, presupuesto y avatar.
CREATE TABLE IF NOT EXISTS karta_node_profile.users_profile (
  id               CHAR(36)      NOT NULL,
  full_name        VARCHAR(100)  NOT NULL,
  preferred_budget DECIMAL(10,2) NULL,
  avatar_initials  VARCHAR(4)    NOT NULL DEFAULT 'KU',
  updated_at       TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_users_profile_name (full_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- A.3 Tablas puente (ENGINE=SPIDER) dentro del coordinador (`karta_coord`)
-- ¿Para qué sirven? No guardan filas en `karta_coord`; son "ventanas" hacia
-- los nodos de arriba. Fíjate en el `COMMENT='wrapper...'`: NO es un adorno,
-- es la dirección real que SPIDER lee para saber a qué contacto del Script 01
-- y a qué tabla remota debe mandar tus consultas.
USE karta_coord;

-- Puente hacia `karta_node_auth.users_auth`:
DROP TABLE IF EXISTS karta_coord.users_auth_spider;
CREATE TABLE karta_coord.users_auth_spider (
  id            CHAR(36)     NOT NULL,
  email         VARCHAR(150) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role          VARCHAR(20)  NOT NULL DEFAULT 'explorer',
  created_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_auth_email (email),
  KEY idx_users_auth_role (role)
) ENGINE=SPIDER
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci
  COMMENT='wrapper "mysql", srv "srv_users_auth", table "users_auth"';

-- Puente hacia `karta_node_profile.users_profile`:
DROP TABLE IF EXISTS karta_coord.users_profile_spider;
CREATE TABLE karta_coord.users_profile_spider (
  id               CHAR(36)      NOT NULL,
  full_name        VARCHAR(100)  NOT NULL,
  preferred_budget DECIMAL(10,2) NULL,
  avatar_initials  VARCHAR(4)    NOT NULL DEFAULT 'KU',
  updated_at       TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_users_profile_name (full_name)
) ENGINE=SPIDER
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci
  COMMENT='wrapper "mysql", srv "srv_users_profile", table "users_profile"';

-- A.4 Vista unificada: "vuelve a pegar" las dos mitades del usuario
-- ¿Por qué meter esta vista?
--   Para que tu app pueda hacer un simple `SELECT * FROM v_users_unified` y
--   recibir el usuario completo, sin tener que escribir el JOIN entre nodos
--   cada vez. Por detrás, SPIDER trae una mitad de cada nodo y las une por `id`.
CREATE OR REPLACE VIEW karta_coord.v_users_unified AS
SELECT
  a.id,
  p.full_name,
  a.email,
  a.password_hash,
  a.role,
  p.preferred_budget,
  p.avatar_initials,
  a.created_at,
  GREATEST(a.updated_at, p.updated_at) AS updated_at
FROM karta_coord.users_auth_spider AS a
INNER JOIN karta_coord.users_profile_spider AS p
  ON a.id = p.id;


-- ============================================================================
-- SECCIÓN B: FRAGMENTACIÓN HORIZONTAL DE `locations` (repartir por zona)
-- ============================================================================
-- ¿Por qué repartir las direcciones por región?
--   Para que si el mapa crece con miles de restaurantes, las búsquedas de
--   Tijuana no carguen ni estorben a las de Rosarito/Ensenada (y viceversa).
--
-- ¿Cómo trabaja en MariaDB?
--   * Si `region_key` es `'TIJUANA'` -> SPIDER lo guarda/busca en `srv_loc_tijuana`.
--   * Si es `'ROSARITO'`, `'ENSENADA'` u `'OTROS'` -> lo manda a `srv_loc_rosarito`.
--
-- Nota importante sobre la llave primaria:
--   En MariaDB, cuando partes una tabla con `PARTITION BY`, la columna usada
--   para decidir el destino (`region_key`) TIENE que ser parte de la PRIMARY KEY.
--   Por eso aquí la llave primaria es compuesta: `(restaurant_id, region_key)`.

-- B.1 Tabla real en el nodo de Tijuana (aquí solo caen direcciones de Tijuana):
CREATE TABLE IF NOT EXISTS karta_node_tijuana.locations (
  id            INT           NOT NULL AUTO_INCREMENT,
  restaurant_id CHAR(36)      NOT NULL,
  region_key    VARCHAR(20)   NOT NULL,
  address_line  VARCHAR(255)  NOT NULL,
  neighborhood  VARCHAR(100)  NULL,
  zip_code      VARCHAR(10)   NULL,
  city          VARCHAR(100)  NULL,
  state         VARCHAR(100)  NULL,
  latitude      DECIMAL(10,8) NOT NULL,
  longitude     DECIMAL(11,8) NOT NULL,
  PRIMARY KEY (restaurant_id, region_key),
  KEY idx_loc_id (id),
  KEY idx_loc_geo (latitude, longitude),
  KEY idx_loc_city (city)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- B.2 Tabla real en el nodo de Rosarito/Costa (misma estructura, otras regiones):
CREATE TABLE IF NOT EXISTS karta_node_rosarito.locations (
  id            INT           NOT NULL AUTO_INCREMENT,
  restaurant_id CHAR(36)      NOT NULL,
  region_key    VARCHAR(20)   NOT NULL,
  address_line  VARCHAR(255)  NOT NULL,
  neighborhood  VARCHAR(100)  NULL,
  zip_code      VARCHAR(10)   NULL,
  city          VARCHAR(100)  NULL,
  state         VARCHAR(100)  NULL,
  latitude      DECIMAL(10,8) NOT NULL,
  longitude     DECIMAL(11,8) NOT NULL,
  PRIMARY KEY (restaurant_id, region_key),
  KEY idx_loc_id (id),
  KEY idx_loc_geo (latitude, longitude),
  KEY idx_loc_city (city)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- B.3 Tabla repartidora SPIDER en `karta_coord` (`karta_coord.locations`)
-- ¿Cómo la usa la app?
--   La app SIEMPRE inserta y consulta en `karta_coord.locations` como si fuera
--   una sola tabla normal. Según el valor de `region_key`, SPIDER manda la
--   operación únicamente a la partición/nodo que le corresponde (sin tocar el otro).
DROP TABLE IF EXISTS karta_coord.locations;
CREATE TABLE karta_coord.locations (
  id            INT           NOT NULL AUTO_INCREMENT,
  restaurant_id CHAR(36)      NOT NULL,
  region_key    VARCHAR(20)   NOT NULL,
  address_line  VARCHAR(255)  NOT NULL,
  neighborhood  VARCHAR(100)  NULL,
  zip_code      VARCHAR(10)   NULL,
  city          VARCHAR(100)  NULL,
  state         VARCHAR(100)  NULL,
  latitude      DECIMAL(10,8) NOT NULL,
  longitude     DECIMAL(11,8) NOT NULL,
  PRIMARY KEY (restaurant_id, region_key),
  KEY idx_loc_id (id),
  KEY idx_loc_geo (latitude, longitude),
  KEY idx_loc_city (city)
) ENGINE=SPIDER
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci
  COMMENT='wrapper "mysql"'
  PARTITION BY LIST COLUMNS (region_key) (
    PARTITION p_tijuana
      VALUES IN ('TIJUANA')
      COMMENT = 'srv "srv_loc_tijuana", table "locations"',
    PARTITION p_rosarito_costa
      VALUES IN ('ROSARITO', 'ENSENADA', 'OTROS')
      COMMENT = 'srv "srv_loc_rosarito", table "locations"'
  );


-- ============================================================================
-- SECCIÓN C: FRAGMENTACIÓN HORIZONTAL DE `analytics_events` (por tipo de evento)
-- ============================================================================
-- ¿Por qué separar los eventos analíticos en dos nodos?
--   * Descubrimiento (`view_pin`, `view_menu`): pasa a cada segundo cuando la
--     gente navega el mapa o curiosea menús. Genera muchísimo volumen de escrituras.
--   * Conversión (`click_navigation`, `save`): pasa menos veces, pero mide lo
--     que más importa para reportes de negocio (quién sí guardó o pidió ruta).
--   Al separarlos, el chorro de vistas no alenta las consultas de conversión.

-- C.1 Tabla real en el nodo de Descubrimiento (`view_pin`, `view_menu`):
CREATE TABLE IF NOT EXISTS karta_node_events_discovery.analytics_events (
  id            BIGINT      NOT NULL AUTO_INCREMENT,
  restaurant_id CHAR(36)    NOT NULL,
  user_id       CHAR(36)    NULL,
  event_type    VARCHAR(32) NOT NULL,
  created_at    TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id, event_type),
  KEY idx_events_restaurant_created (restaurant_id, created_at),
  KEY idx_events_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- C.2 Tabla real en el nodo de Conversión (`click_navigation`, `save`):
CREATE TABLE IF NOT EXISTS karta_node_events_conversion.analytics_events (
  id            BIGINT      NOT NULL AUTO_INCREMENT,
  restaurant_id CHAR(36)    NOT NULL,
  user_id       CHAR(36)    NULL,
  event_type    VARCHAR(32) NOT NULL,
  created_at    TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id, event_type),
  KEY idx_events_restaurant_created (restaurant_id, created_at),
  KEY idx_events_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- C.3 Tabla repartidora SPIDER en `karta_coord` (`karta_coord.analytics_events`)
-- Igual que con `locations`, la app escribe todo aquí y SPIDER clasifica
-- automáticamente cada evento hacia su nodo según la columna `event_type`:
DROP TABLE IF EXISTS karta_coord.analytics_events;
CREATE TABLE karta_coord.analytics_events (
  id            BIGINT      NOT NULL AUTO_INCREMENT,
  restaurant_id CHAR(36)    NOT NULL,
  user_id       CHAR(36)    NULL,
  event_type    VARCHAR(32) NOT NULL,
  created_at    TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id, event_type),
  KEY idx_events_restaurant_created (restaurant_id, created_at),
  KEY idx_events_user (user_id)
) ENGINE=SPIDER
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci
  COMMENT='wrapper "mysql"'
  PARTITION BY LIST COLUMNS (event_type) (
    PARTITION p_discovery
      VALUES IN ('view_pin', 'view_menu')
      COMMENT = 'srv "srv_events_discovery", table "analytics_events"',
    PARTITION p_conversion
      VALUES IN ('click_navigation', 'save')
      COMMENT = 'srv "srv_events_conversion", table "analytics_events"'
  );


-- ============================================================================
-- SECCIÓN D: TABLAS LOCALES EN EL COORDINADOR (favoritos y avisos de auditoría)
-- ============================================================================
-- ¿Por qué estas 3 tablas son InnoDB normales y NO están partidas con SPIDER?
--   Porque son tablas operativas ligadas directo al catálogo del coordinador
--   (qué lugares/platillos guardó un usuario y qué avisos le mandó un admin al
--   revisar su restaurante).
--   Nota: sus candados de relación (`FOREIGN KEY`) hacia `restaurants` y
--   `dishes` se ponen hasta el Script 04, porque esas tablas todavía se crean
--   en el Script 03.

-- Restaurantes que cada usuario marcó como favoritos:
CREATE TABLE IF NOT EXISTS karta_coord.user_favorites_places (
  user_id       CHAR(36)  NOT NULL,
  restaurant_id CHAR(36)  NOT NULL,
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, restaurant_id),
  KEY idx_fav_places_restaurant (restaurant_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Platillos que cada usuario marcó como favoritos:
CREATE TABLE IF NOT EXISTS karta_coord.user_favorites_dishes (
  user_id    CHAR(36)  NOT NULL,
  dish_id    CHAR(36)  NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, dish_id),
  KEY idx_fav_dishes_dish (dish_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Avisos/dictámenes que deja un admin al aprobar, pedir cambios o rechazar un restaurante:
CREATE TABLE IF NOT EXISTS karta_coord.restaurant_audit_notices (
  id              CHAR(36)     NOT NULL,
  owner_id        CHAR(36)     NOT NULL,
  restaurant_id   CHAR(36)     NULL,
  restaurant_name VARCHAR(150) NOT NULL,
  decision        VARCHAR(30)  NOT NULL,
  reason          TEXT         NOT NULL,
  missing_items   JSON         NOT NULL,
  created_at      TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_audit_notices_owner_created (owner_id, created_at),
  KEY idx_audit_notices_restaurant (restaurant_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- ============================================================================
-- COMPROBACIÓN FINAL: revisar que las particiones SPIDER quedaron bien armadas
-- ============================================================================
-- Esta consulta le pregunta a MariaDB cómo quedaron divididas `locations` y
-- `analytics_events`. Deberías ver 4 filas en total (2 particiones por tabla)
-- mostrando qué valores y qué servidor (`srv_*`) le tocó a cada una.
SELECT
  TABLE_SCHEMA,
  TABLE_NAME,
  PARTITION_NAME,
  PARTITION_METHOD,
  PARTITION_EXPRESSION,
  PARTITION_DESCRIPTION,
  PARTITION_COMMENT
FROM information_schema.PARTITIONS
WHERE TABLE_SCHEMA = 'karta_coord'
  AND TABLE_NAME IN ('locations', 'analytics_events')
ORDER BY TABLE_NAME, PARTITION_ORDINAL_POSITION;
