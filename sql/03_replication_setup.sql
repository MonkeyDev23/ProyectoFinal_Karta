-- ============================================================================
-- KARTA — Script 03: Catálogo principal, Réplica de lectura y Datos base
-- ============================================================================
-- ¿PARA QUÉ SIRVE ESTE ARCHIVO?
--   Aquí construimos el "corazón" del negocio de Karta: las tablas de cocinas,
--   etiquetas dietéticas, restaurantes, horarios, categorías de menú y platillos.
--   Además, armamos su RÉPLICA DE SOLO LECTURA (una copia espejo para atender
--   búsquedas masivas de usuarios sin saturar la base donde se guardan cambios)
--   y metemos los datos mínimos iniciales para que la app pueda arrancar limpia.
--
-- ¿CÓMO TRABAJA TODO JUNTO?
--   1) Cuando un dueño crea o edita un restaurante/platillo -> escribe en el
--      catálogo principal (`karta_coord`).
--   2) Esos cambios se replican hacia la copia de lectura (`karta_node_replica`).
--   3) Cuando cientos de usuarios exploran el catálogo -> la app puede leer
--      desde las tablas puente `*_replica_spider` y no estorbar las escrituras.
--
-- REQUISITO    : Haber corrido antes los scripts 01 y 02.
-- RE-EJECUCIÓN : Seguro de correr varias veces en MariaDB 11 sin duplicar datos.
-- ============================================================================

-- ============================================================================
-- SECCIÓN A: CATÁLOGO MAESTRO EN `karta_coord` (la fuente oficial de escritura)
-- ============================================================================
-- Estas 8 tablas InnoDB guardan la "verdad oficial" del catálogo gastronómico.
-- Toda creación, edición o borrado de restaurantes y menús pasa primero por aquí.
USE karta_coord;

-- Catálogo de tipos de cocina (ej. Tacos, Italiana, Mariscos):
CREATE TABLE IF NOT EXISTS karta_coord.cuisines (
  id       INT          NOT NULL AUTO_INCREMENT,
  name     VARCHAR(50)  NOT NULL,
  icon_url VARCHAR(255) NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_cuisines_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Catálogo de etiquetas dietéticas para filtrar platillos (ej. Vegano, Sin Gluten, Keto):
CREATE TABLE IF NOT EXISTS karta_coord.dietary_tags (
  id   INT         NOT NULL AUTO_INCREMENT,
  name VARCHAR(50) NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_dietary_tags_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Tabla principal de restaurantes (quién es el dueño, nombre, fotos, calificación y estado):
CREATE TABLE IF NOT EXISTS karta_coord.restaurants (
  id              CHAR(36)     NOT NULL,
  owner_id        CHAR(36)     NULL,
  name            VARCHAR(150) NOT NULL,
  description     TEXT         NULL,
  cover_image_url TEXT         NULL,
  phone           VARCHAR(25)  NULL,
  email           VARCHAR(150) NULL,
  rating          DECIMAL(2,1) NOT NULL DEFAULT 0.0,
  review_count    INT          NOT NULL DEFAULT 0,
  status          VARCHAR(20)  NOT NULL DEFAULT 'draft',
  created_at      TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_restaurants_owner (owner_id),
  KEY idx_restaurants_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Horarios de apertura y cierre por día de la semana para cada restaurante:
CREATE TABLE IF NOT EXISTS karta_coord.business_hours (
  id            INT        NOT NULL AUTO_INCREMENT,
  restaurant_id CHAR(36)   NOT NULL,
  day_of_week   TINYINT    NOT NULL COMMENT '0 = Domingo ... 6 = Sábado',
  open_time     TIME       NOT NULL,
  close_time    TIME       NOT NULL,
  is_closed     TINYINT(1) NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  UNIQUE KEY uq_business_hours_rest_day (restaurant_id, day_of_week)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Secciones del menú de cada restaurante (ej. Entradas, Platos Fuertes, Bebidas):
CREATE TABLE IF NOT EXISTS karta_coord.menu_categories (
  id            INT          NOT NULL AUTO_INCREMENT,
  restaurant_id CHAR(36)     NOT NULL,
  name          VARCHAR(100) NOT NULL,
  display_order INT          NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  KEY idx_menu_cat_restaurant (restaurant_id, display_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Platillos que pertenecen a cada categoría del menú (con precio, moneda y disponibilidad):
CREATE TABLE IF NOT EXISTS karta_coord.dishes (
  id           CHAR(36)      NOT NULL,
  category_id  INT           NOT NULL,
  name         VARCHAR(150)  NOT NULL,
  description  TEXT          NULL,
  price        DECIMAL(10,2) NOT NULL,
  currency     VARCHAR(5)    NOT NULL DEFAULT 'MXN',
  image_url    TEXT          NULL,
  is_available TINYINT(1)    NOT NULL DEFAULT 1,
  created_at   TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_dishes_category (category_id),
  KEY idx_dishes_price (price)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Tabla puente muchos-a-muchos: qué tipos de cocina ofrece cada restaurante:
CREATE TABLE IF NOT EXISTS karta_coord.restaurant_cuisines (
  restaurant_id CHAR(36) NOT NULL,
  cuisine_id    INT      NOT NULL,
  PRIMARY KEY (restaurant_id, cuisine_id),
  KEY idx_rc_cuisine (cuisine_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Tabla puente muchos-a-muchos: qué etiquetas dietéticas tiene cada platillo:
CREATE TABLE IF NOT EXISTS karta_coord.dish_dietary_tags (
  dish_id CHAR(36) NOT NULL,
  tag_id  INT      NOT NULL,
  PRIMARY KEY (dish_id, tag_id),
  KEY idx_ddt_tag (tag_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- ============================================================================
-- SECCIÓN B: TABLAS ESPEJO EN `karta_node_replica` (molde para la réplica)
-- ============================================================================
-- ¿Qué hace `CREATE TABLE ... LIKE ...`?
--   Copia exactamente la pura estructura (columnas e índices, todavía vacía)
--   de las 8 tablas del catálogo hacia `karta_node_replica`. Así dejamos el
--   molde idéntico y listo para recibir copias de datos solo para lectura.
CREATE TABLE IF NOT EXISTS karta_node_replica.cuisines LIKE karta_coord.cuisines;
CREATE TABLE IF NOT EXISTS karta_node_replica.dietary_tags LIKE karta_coord.dietary_tags;
CREATE TABLE IF NOT EXISTS karta_node_replica.restaurants LIKE karta_coord.restaurants;
CREATE TABLE IF NOT EXISTS karta_node_replica.business_hours LIKE karta_coord.business_hours;
CREATE TABLE IF NOT EXISTS karta_node_replica.menu_categories LIKE karta_coord.menu_categories;
CREATE TABLE IF NOT EXISTS karta_node_replica.dishes LIKE karta_coord.dishes;
CREATE TABLE IF NOT EXISTS karta_node_replica.restaurant_cuisines LIKE karta_coord.restaurant_cuisines;
CREATE TABLE IF NOT EXISTS karta_node_replica.dish_dietary_tags LIKE karta_coord.dish_dietary_tags;


-- ============================================================================
-- SECCIÓN C: REPLICACIÓN NATIVA BINLOG / GTID (cómo se copia del primario a la réplica)
-- ============================================================================
-- ¿Cómo funciona la replicación real en MariaDB cuando tienes 2 servidores?
--   1) El servidor Primario anota cada cambio en una "bitácora" llamada Binlog
--      y le pone un folio único (GTID) para no perderse ni repetir nada.
--   2) El servidor Réplica se conecta al Primario usando un usuario especial
--      (`repl_karta`), lee esa bitácora y aplica los mismos cambios en su copia.
--
-- Paso C.1 (SOLO REFERENCIA — NO se ejecuta en SQL):
--   Si despliegas el proyecto en dos servidores o contenedores separados,
--   esto es lo que pondrías en el archivo de configuración `my.cnf` / `50-server.cnf`:
--
--    [mysqld] # === NODO PRIMARIO (karta_coord) ===
--    server-id              = 1
--    log_bin                = /var/log/mysql/karta-bin.log
--    binlog_format          = ROW
--    binlog_do_db           = karta_coord
--    gtid_strict_mode       = ON           # MariaDB (en MySQL 8: gtid_mode=ON)
--    enforce_gtid_consistency = ON         # MySQL 8
--    sync_binlog            = 1
--    expire_logs_days       = 14
--
--    [mysqld] # === NODO RÉPLICA (karta_node_replica) ===
--    server-id              = 2
--    relay_log              = /var/log/mysql/karta-relay-bin
--    read_only              = ON
--    super_read_only        = ON           # MySQL 8
--    replicate_rewrite_db   = karta_coord->karta_node_replica
--    replicate_wild_do_table = karta_node_replica.cuisines
--    replicate_wild_do_table = karta_node_replica.dietary_tags
--    replicate_wild_do_table = karta_node_replica.restaurants
--    replicate_wild_do_table = karta_node_replica.business_hours
--    replicate_wild_do_table = karta_node_replica.menu_categories
--    replicate_wild_do_table = karta_node_replica.dishes
--    replicate_wild_do_table = karta_node_replica.restaurant_cuisines
--    replicate_wild_do_table = karta_node_replica.dish_dietary_tags

-- Paso C.2 (SÍ se ejecuta en MariaDB):
--   Creamos el usuario dedicado `repl_karta` únicamente con permisos para
--   pedir la bitácora de replicación (sin permisos para borrar o alterar datos):
CREATE USER IF NOT EXISTS 'repl_karta'@'%'
  IDENTIFIED BY 'KartaRepl#2026';

GRANT REPLICATION SLAVE, REPLICATION CLIENT
  ON *.* TO 'repl_karta'@'%';

FLUSH PRIVILEGES;

-- Paso C.3 (PLANTILLA COMENTADA — solo para cuando uses 2 servidores reales):
--   En un solo contenedor local no se enciende porque un servidor no se replica
--   a sí mismo. En un clúster multi-servidor, correrías esto EN LA RÉPLICA
--   para conectarla al Primario y echar a andar la copia automática:
--
-- --- Sintaxis MariaDB 10.6+ / 11.x (GTID) ---
-- STOP SLAVE;
-- CHANGE MASTER TO
--   MASTER_HOST = '10.10.0.10',
--   MASTER_PORT = 3306,
--   MASTER_USER = 'repl_karta',
--   MASTER_PASSWORD = 'KartaRepl#2026',
--   MASTER_USE_GTID = slave_pos;
-- START SLAVE;
-- SHOW SLAVE STATUS\G
--
-- --- Sintaxis MySQL 8.0+ (GTID) ---
-- STOP REPLICA;
-- CHANGE REPLICATION SOURCE TO
--   SOURCE_HOST = '10.10.0.10',
--   SOURCE_PORT = 3306,
--   SOURCE_USER = 'repl_karta',
--   SOURCE_PASSWORD = 'KartaRepl#2026',
--   SOURCE_AUTO_POSITION = 1;
-- START REPLICA;
-- SHOW REPLICA STATUS\G


-- ============================================================================
-- SECCIÓN D: VENTANAS SPIDER HACIA LA RÉPLICA (`*_replica_spider`)
-- ============================================================================
-- ¿Por qué crear estas 8 tablas SPIDER en `karta_coord` si ya tenemos el catálogo?
--   Para que la app siempre se conecte a una sola base (`karta_coord`), pero
--   pueda decidir:
--     * ¿Voy a guardar/editar? -> uso `restaurants`, `dishes`, etc. (Primario).
--     * ¿Solo voy a mostrar el catálogo a muchos usuarios? -> consulto
--       `restaurants_replica_spider`, `dishes_replica_spider`, etc., y SPIDER
--       trae los datos directo de `srv_catalog_replica` sin cargar al Primario.

DROP TABLE IF EXISTS karta_coord.cuisines_replica_spider;
CREATE TABLE karta_coord.cuisines_replica_spider (
  id       INT          NOT NULL AUTO_INCREMENT,
  name     VARCHAR(50)  NOT NULL,
  icon_url VARCHAR(255) NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_cuisines_name (name)
) ENGINE=SPIDER
  DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='wrapper "mysql", srv "srv_catalog_replica", table "cuisines"';

DROP TABLE IF EXISTS karta_coord.dietary_tags_replica_spider;
CREATE TABLE karta_coord.dietary_tags_replica_spider (
  id   INT         NOT NULL AUTO_INCREMENT,
  name VARCHAR(50) NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_dietary_tags_name (name)
) ENGINE=SPIDER
  DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='wrapper "mysql", srv "srv_catalog_replica", table "dietary_tags"';

DROP TABLE IF EXISTS karta_coord.restaurants_replica_spider;
CREATE TABLE karta_coord.restaurants_replica_spider (
  id              CHAR(36)     NOT NULL,
  owner_id        CHAR(36)     NULL,
  name            VARCHAR(150) NOT NULL,
  description     TEXT         NULL,
  cover_image_url TEXT         NULL,
  phone           VARCHAR(25)  NULL,
  email           VARCHAR(150) NULL,
  rating          DECIMAL(2,1) NOT NULL DEFAULT 0.0,
  review_count    INT          NOT NULL DEFAULT 0,
  status          VARCHAR(20)  NOT NULL DEFAULT 'draft',
  created_at      TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_restaurants_owner (owner_id),
  KEY idx_restaurants_status (status)
) ENGINE=SPIDER
  DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='wrapper "mysql", srv "srv_catalog_replica", table "restaurants"';

DROP TABLE IF EXISTS karta_coord.business_hours_replica_spider;
CREATE TABLE karta_coord.business_hours_replica_spider (
  id            INT        NOT NULL AUTO_INCREMENT,
  restaurant_id CHAR(36)   NOT NULL,
  day_of_week   TINYINT    NOT NULL,
  open_time     TIME       NOT NULL,
  close_time    TIME       NOT NULL,
  is_closed     TINYINT(1) NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  UNIQUE KEY uq_business_hours_rest_day (restaurant_id, day_of_week)
) ENGINE=SPIDER
  DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='wrapper "mysql", srv "srv_catalog_replica", table "business_hours"';

DROP TABLE IF EXISTS karta_coord.menu_categories_replica_spider;
CREATE TABLE karta_coord.menu_categories_replica_spider (
  id            INT          NOT NULL AUTO_INCREMENT,
  restaurant_id CHAR(36)     NOT NULL,
  name          VARCHAR(100) NOT NULL,
  display_order INT          NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  KEY idx_menu_cat_restaurant (restaurant_id, display_order)
) ENGINE=SPIDER
  DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='wrapper "mysql", srv "srv_catalog_replica", table "menu_categories"';

DROP TABLE IF EXISTS karta_coord.dishes_replica_spider;
CREATE TABLE karta_coord.dishes_replica_spider (
  id           CHAR(36)      NOT NULL,
  category_id  INT           NOT NULL,
  name         VARCHAR(150)  NOT NULL,
  description  TEXT          NULL,
  price        DECIMAL(10,2) NOT NULL,
  currency     VARCHAR(5)    NOT NULL DEFAULT 'MXN',
  image_url    TEXT          NULL,
  is_available TINYINT(1)    NOT NULL DEFAULT 1,
  created_at   TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_dishes_category (category_id),
  KEY idx_dishes_price (price)
) ENGINE=SPIDER
  DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='wrapper "mysql", srv "srv_catalog_replica", table "dishes"';

DROP TABLE IF EXISTS karta_coord.restaurant_cuisines_replica_spider;
CREATE TABLE karta_coord.restaurant_cuisines_replica_spider (
  restaurant_id CHAR(36) NOT NULL,
  cuisine_id    INT      NOT NULL,
  PRIMARY KEY (restaurant_id, cuisine_id),
  KEY idx_rc_cuisine (cuisine_id)
) ENGINE=SPIDER
  DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='wrapper "mysql", srv "srv_catalog_replica", table "restaurant_cuisines"';

DROP TABLE IF EXISTS karta_coord.dish_dietary_tags_replica_spider;
CREATE TABLE karta_coord.dish_dietary_tags_replica_spider (
  dish_id CHAR(36) NOT NULL,
  tag_id  INT      NOT NULL,
  PRIMARY KEY (dish_id, tag_id),
  KEY idx_ddt_tag (tag_id)
) ENGINE=SPIDER
  DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='wrapper "mysql", srv "srv_catalog_replica", table "dish_dietary_tags"';


-- ============================================================================
-- SECCIÓN E: DATOS INICIALES LIMPIOS (catálogos fijos + 3 cuentas de prueba)
-- ============================================================================
-- ¿Por qué metemos SOLO esto y no restaurantes de relleno?
--   La idea es arrancar la base limpia: sin restaurantes, menús ni eventos
--   falsos (esos se crean desde la app o en pruebas). Aquí solo cargamos las
--   listas desplegables que necesita la app (cocinas y etiquetas) y 3 usuarios
--   base para que puedas iniciar sesión con cada rol desde el minuto uno.

-- E.1 Las 8 cocinas base (sin acentos para evitar problemas de búsqueda/encoding).
-- Usamos `ON DUPLICATE KEY UPDATE` para que si vuelves a correr el script,
-- en vez de marcar error por ID repetido, simplemente asegure los nombres e íconos:
INSERT INTO karta_coord.cuisines (id, name, icon_url) VALUES
  (1, 'Tacos',          'utensils-taco'),
  (2, 'Hamburguesas',   'utensils-burger'),
  (3, 'Italiana',       'utensils-pizza'),
  (4, 'Japonesa/Sushi', 'utensils-sushi'),
  (5, 'Mexicana',       'utensils-chili'),
  (6, 'Vegana',         'utensils-leaf'),
  (7, 'Mariscos',       'utensils-fish'),
  (8, 'Cafeteria',      'utensils-coffee')
ON DUPLICATE KEY UPDATE
  name     = VALUES(name),
  icon_url = VALUES(icon_url);

-- E.2 Las 5 etiquetas dietéticas base (también seguras de re-ejecutar):
INSERT INTO karta_coord.dietary_tags (id, name) VALUES
  (1, 'Vegetariano'),
  (2, 'Vegano'),
  (3, 'Sin Gluten'),
  (4, 'Halal'),
  (5, 'Keto')
ON DUPLICATE KEY UPDATE
  name = VALUES(name);

-- E.3 Los 3 usuarios base (uno por cada rol: explorer, owner y admin)
-- Contraseña para probar cualquiera de las 3 cuentas: `karta1234`
-- (abajo está guardada encriptada con bcrypt para no guardar claves en texto plano).
--
-- ¿Cómo viajan estos INSERT?
--   Como insertamos en las tablas `*_spider`, SPIDER manda automáticamente las
--   credenciales a `karta_node_auth` y los perfiles a `karta_node_profile`.
--   OJO CON EL ORDEN: siempre se inserta primero en `users_auth_spider` y luego
--   en `users_profile_spider` (un candado del Script 04 exige que exista la
--   cuenta de acceso antes de crear su perfil). `INSERT IGNORE` evita errores
--   si ya existían.
INSERT IGNORE INTO karta_coord.users_auth_spider (id, email, password_hash, role) VALUES
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 'ava@karta.app',   '$2b$10$jZa8CsBLuOOagcMl.2yL7OD9YjNF50IHorGw1qXBHKl8wIartAVw2', 'explorer'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb2', 'owner@karta.app', '$2b$10$jZa8CsBLuOOagcMl.2yL7OD9YjNF50IHorGw1qXBHKl8wIartAVw2', 'owner'),
  ('cccccccc-cccc-cccc-cccc-ccccccccccc3', 'admin@karta.app', '$2b$10$jZa8CsBLuOOagcMl.2yL7OD9YjNF50IHorGw1qXBHKl8wIartAVw2', 'admin');

INSERT IGNORE INTO karta_coord.users_profile_spider (id, full_name, preferred_budget, avatar_initials) VALUES
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 'Ava Morales',    280.00, 'AM'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb2', 'Carlos Mendoza', 450.00, 'CM'),
  ('cccccccc-cccc-cccc-cccc-ccccccccccc3', 'Admin Karta',    NULL,   'AK');

-- E.4 Copia inicial de catálogos hacia `karta_node_replica`
-- Como en un laboratorio de un solo servidor no hay replicación automática
-- encendida, copiamos a mano las cocinas y etiquetas a la réplica para que
-- arranque emparejada con el coordinador:
INSERT INTO karta_node_replica.cuisines (id, name, icon_url)
SELECT id, name, icon_url
FROM karta_coord.cuisines
ON DUPLICATE KEY UPDATE
  name     = VALUES(name),
  icon_url = VALUES(icon_url);

INSERT INTO karta_node_replica.dietary_tags (id, name)
SELECT id, name
FROM karta_coord.dietary_tags
ON DUPLICATE KEY UPDATE
  name = VALUES(name);


-- ============================================================================
-- SECCIÓN F: PRUEBAS RÁPIDAS PARA CONFIRMAR QUE TODO QUEDÓ JALANDO BIEN
-- ============================================================================

-- F.1 Conteo rápido de todas las tablas y nodos.
-- Si todo salió bien, deberías ver: cuisines = 8, dietary_tags = 5,
-- v_users_unified = 3 (igual que users_auth y users_profile), y 0 en restaurantes,
-- ubicaciones y eventos (porque arrancamos con base limpia):
SELECT 'karta_coord.cuisines'                       AS object_name, COUNT(*) AS row_count FROM karta_coord.cuisines
UNION ALL
SELECT 'karta_coord.dietary_tags'                   AS object_name, COUNT(*) AS row_count FROM karta_coord.dietary_tags
UNION ALL
SELECT 'karta_coord.v_users_unified'                AS object_name, COUNT(*) AS row_count FROM karta_coord.v_users_unified
UNION ALL
SELECT 'karta_coord.restaurants'                    AS object_name, COUNT(*) AS row_count FROM karta_coord.restaurants
UNION ALL
SELECT 'karta_node_replica.cuisines'                AS object_name, COUNT(*) AS row_count FROM karta_node_replica.cuisines
UNION ALL
SELECT 'karta_node_replica.dietary_tags'            AS object_name, COUNT(*) AS row_count FROM karta_node_replica.dietary_tags
UNION ALL
SELECT 'karta_node_replica.restaurants'             AS object_name, COUNT(*) AS row_count FROM karta_node_replica.restaurants
UNION ALL
SELECT 'karta_node_auth.users_auth'                 AS object_name, COUNT(*) AS row_count FROM karta_node_auth.users_auth
UNION ALL
SELECT 'karta_node_profile.users_profile'           AS object_name, COUNT(*) AS row_count FROM karta_node_profile.users_profile
UNION ALL
SELECT 'karta_node_tijuana.locations'               AS object_name, COUNT(*) AS row_count FROM karta_node_tijuana.locations
UNION ALL
SELECT 'karta_node_rosarito.locations'              AS object_name, COUNT(*) AS row_count FROM karta_node_rosarito.locations
UNION ALL
SELECT 'karta_node_events_discovery.analytics'      AS object_name, COUNT(*) AS row_count FROM karta_node_events_discovery.analytics_events
UNION ALL
SELECT 'karta_node_events_conversion.analytics'     AS object_name, COUNT(*) AS row_count FROM karta_node_events_conversion.analytics_events;

-- F.2 Revisamos cómo quedaron los catálogos cargados (deben verse limpios y sin acentos):
SELECT id, name, icon_url
FROM karta_coord.cuisines
ORDER BY id;

SELECT id, name
FROM karta_coord.dietary_tags
ORDER BY id;

-- F.3 Probamos la vista vertical `v_users_unified`: si ves los 3 usuarios
-- completos (nombre + correo + rol + presupuesto), significa que SPIDER sí
-- juntó bien la información de `karta_node_auth` y `karta_node_profile`:
SELECT id, full_name, email, role, preferred_budget, avatar_initials
FROM karta_coord.v_users_unified
ORDER BY role;

-- F.4 Prueba de "Partition Pruning" (poda de particiones) en ubicaciones:
-- `EXPLAIN PARTITIONS` no trae datos; le pregunta a MariaDB "¿qué nodos vas
-- a consultar?". En la columna `partitions` solo debe salir `p_tijuana`,
-- demostrando que NO desperdicia tiempo buscando en Rosarito:
EXPLAIN PARTITIONS
SELECT restaurant_id, region_key, city, address_line
FROM karta_coord.locations
WHERE region_key = 'TIJUANA';

-- F.5 Misma prueba sobre eventos analíticos:
-- Como pedimos solo `click_navigation` y `save`, en la columna `partitions`
-- solo debe salir `p_conversion` (sin molestar al nodo de descubrimiento):
EXPLAIN PARTITIONS
SELECT restaurant_id, event_type, COUNT(*) AS total
FROM karta_coord.analytics_events
WHERE event_type IN ('click_navigation', 'save')
GROUP BY restaurant_id, event_type;
