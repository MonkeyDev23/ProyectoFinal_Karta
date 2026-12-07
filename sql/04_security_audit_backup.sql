-- ============================================================================
-- KARTA — Script 04: Candados de datos, Auditoría, Roles y Respaldos
-- ============================================================================
-- ¿PARA QUÉ SIRVE ESTE ARCHIVO?
--   Los scripts 01, 02 y 03 ya dejaron funcionando la arquitectura distribuida
--   y las tablas. Este último script es el que BLINDA la base de datos para
--   que trabaje de forma segura y confiable:
--     A) Candados de integridad: evita datos inválidos (precios negativos,
--        calificaciones imposibles) y datos "huérfanos" entre nodos.
--     B) Cámaras de seguridad (auditoría DML): anota automáticamente en una
--        bitácora quién creó, editó o borró usuarios, restaurantes o platillos.
--     C) Bitácora de cambios estructurales + Roles de seguridad (RBAC):
--        le da a cada perfil (explorador, dueño, admin) solo los permisos que
--        realmente necesita y nada de más.
--     D) Chequeo de salud, puntos de control (checkpoints) y guía de respaldo
--        / recuperación por si un día algo falla feo.
--
-- REQUISITO    : Haber corrido antes los scripts 01, 02 y 03.
-- RE-EJECUCIÓN : 100% seguro de volver a correr en MariaDB 11 sin tronar.
-- ============================================================================

-- ============================================================================
-- SECCIÓN A: CANDADOS DE INTEGRIDAD (CHECK, FOREIGN KEYS Y TRIGGERS)
-- ============================================================================

-- A.1 Reglas CHECK ("sentido común" directo en la base de datos)
-- ¿Por qué meter esto en MariaDB si el frontend/backend también valida?
--   Porque si un día hay un bug o alguien inserta datos directo en SQL, la
--   propia base rechaza valores absurdos (ej. precios negativos, roles
--   inventados o coordenadas fuera del planeta).
--   Hacemos `DROP CONSTRAINT IF EXISTS` antes de `ADD CONSTRAINT` porque en
--   MariaDB 11 `CHECK` no tiene `IF NOT EXISTS`, y así puedes re-correr el script.

-- Solo permitir los 3 roles válidos de la plataforma:
ALTER TABLE karta_node_auth.users_auth
  DROP CONSTRAINT IF EXISTS chk_users_auth_role;
ALTER TABLE karta_node_auth.users_auth
  ADD CONSTRAINT chk_users_auth_role
  CHECK (role IN ('explorer', 'owner', 'admin'));

-- El presupuesto preferido puede quedar vacío (NULL), pero nunca ser negativo:
ALTER TABLE karta_node_profile.users_profile
  DROP CONSTRAINT IF EXISTS chk_users_profile_budget;
ALTER TABLE karta_node_profile.users_profile
  ADD CONSTRAINT chk_users_profile_budget
  CHECK (preferred_budget IS NULL OR preferred_budget >= 0.00);

-- Estados válidos del restaurante, calificación entre 0 y 5, y reseñas >= 0:
ALTER TABLE karta_coord.restaurants
  DROP CONSTRAINT IF EXISTS chk_restaurants_status;
ALTER TABLE karta_coord.restaurants
  DROP CONSTRAINT IF EXISTS chk_restaurants_rating;
ALTER TABLE karta_coord.restaurants
  DROP CONSTRAINT IF EXISTS chk_restaurants_review_count;
ALTER TABLE karta_coord.restaurants
  ADD CONSTRAINT chk_restaurants_status
    CHECK (status IN ('draft', 'pending_review', 'active', 'suspended')),
  ADD CONSTRAINT chk_restaurants_rating
    CHECK (rating >= 0.0 AND rating <= 5.0),
  ADD CONSTRAINT chk_restaurants_review_count
    CHECK (review_count >= 0);

-- Días de la semana del 0 (domingo) al 6 (sábado):
ALTER TABLE karta_coord.business_hours
  DROP CONSTRAINT IF EXISTS chk_business_hours_day;
ALTER TABLE karta_coord.business_hours
  ADD CONSTRAINT chk_business_hours_day
  CHECK (day_of_week BETWEEN 0 AND 6);

-- Ningún platillo puede costar menos de $0.00:
ALTER TABLE karta_coord.dishes
  DROP CONSTRAINT IF EXISTS chk_dishes_price;
ALTER TABLE karta_coord.dishes
  ADD CONSTRAINT chk_dishes_price
  CHECK (price >= 0.00);

-- Decisiones permitidas en los avisos de revisión de un administrador:
ALTER TABLE karta_coord.restaurant_audit_notices
  DROP CONSTRAINT IF EXISTS chk_audit_notices_decision;
ALTER TABLE karta_coord.restaurant_audit_notices
  ADD CONSTRAINT chk_audit_notices_decision
  CHECK (decision IN ('approved', 'changes_requested', 'rejected'));

-- Regiones válidas y coordenadas geográficas reales (latitud -90..90, longitud -180..180) en ambos nodos de ubicaciones:
ALTER TABLE karta_node_tijuana.locations
  DROP CONSTRAINT IF EXISTS chk_loc_tj_region;
ALTER TABLE karta_node_tijuana.locations
  DROP CONSTRAINT IF EXISTS chk_loc_tj_lat;
ALTER TABLE karta_node_tijuana.locations
  DROP CONSTRAINT IF EXISTS chk_loc_tj_lng;
ALTER TABLE karta_node_tijuana.locations
  ADD CONSTRAINT chk_loc_tj_region
    CHECK (region_key IN ('TIJUANA', 'ROSARITO', 'ENSENADA', 'OTROS')),
  ADD CONSTRAINT chk_loc_tj_lat
    CHECK (latitude BETWEEN -90.00000000 AND 90.00000000),
  ADD CONSTRAINT chk_loc_tj_lng
    CHECK (longitude BETWEEN -180.00000000 AND 180.00000000);

ALTER TABLE karta_node_rosarito.locations
  DROP CONSTRAINT IF EXISTS chk_loc_ros_region;
ALTER TABLE karta_node_rosarito.locations
  DROP CONSTRAINT IF EXISTS chk_loc_ros_lat;
ALTER TABLE karta_node_rosarito.locations
  DROP CONSTRAINT IF EXISTS chk_loc_ros_lng;
ALTER TABLE karta_node_rosarito.locations
  ADD CONSTRAINT chk_loc_ros_region
    CHECK (region_key IN ('TIJUANA', 'ROSARITO', 'ENSENADA', 'OTROS')),
  ADD CONSTRAINT chk_loc_ros_lat
    CHECK (latitude BETWEEN -90.00000000 AND 90.00000000),
  ADD CONSTRAINT chk_loc_ros_lng
    CHECK (longitude BETWEEN -180.00000000 AND 180.00000000);

-- Solo aceptar los 4 tipos de eventos analíticos oficiales en ambos nodos de eventos:
ALTER TABLE karta_node_events_discovery.analytics_events
  DROP CONSTRAINT IF EXISTS chk_events_disc_type;
ALTER TABLE karta_node_events_discovery.analytics_events
  ADD CONSTRAINT chk_events_disc_type
  CHECK (event_type IN ('view_menu', 'click_navigation', 'save', 'view_pin'));

ALTER TABLE karta_node_events_conversion.analytics_events
  DROP CONSTRAINT IF EXISTS chk_events_conv_type;
ALTER TABLE karta_node_events_conversion.analytics_events
  ADD CONSTRAINT chk_events_conv_type
  CHECK (event_type IN ('view_menu', 'click_navigation', 'save', 'view_pin'));

-- A.2 Llaves Foráneas (FOREIGN KEY) entre tablas locales de `karta_coord`
-- ¿Para qué sirven? Amarran las tablas del coordinador entre sí para que no
-- existan horarios, menús, platillos o favoritos de un restaurante inexistente.
--   * `ON DELETE CASCADE`  -> si borras un restaurante (o categoría), MariaDB
--                             borra en automático sus horarios, menús, platillos
--                             y favoritos para no dejar basura suelta.
--   * `ON DELETE SET NULL` -> en `restaurant_audit_notices` NO borramos el
--                             historial del dictamen si el restaurante se borra;
--                             solo dejamos `restaurant_id` en NULL como evidencia.
ALTER TABLE karta_coord.business_hours
  ADD CONSTRAINT fk_business_hours_restaurant
  FOREIGN KEY IF NOT EXISTS (restaurant_id) REFERENCES karta_coord.restaurants (id)
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE karta_coord.menu_categories
  ADD CONSTRAINT fk_menu_categories_restaurant
  FOREIGN KEY IF NOT EXISTS (restaurant_id) REFERENCES karta_coord.restaurants (id)
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE karta_coord.dishes
  ADD CONSTRAINT fk_dishes_category
  FOREIGN KEY IF NOT EXISTS (category_id) REFERENCES karta_coord.menu_categories (id)
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE karta_coord.restaurant_cuisines
  ADD CONSTRAINT fk_rc_restaurant
  FOREIGN KEY IF NOT EXISTS (restaurant_id) REFERENCES karta_coord.restaurants (id)
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE karta_coord.restaurant_cuisines
  ADD CONSTRAINT fk_rc_cuisine
  FOREIGN KEY IF NOT EXISTS (cuisine_id) REFERENCES karta_coord.cuisines (id)
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE karta_coord.dish_dietary_tags
  ADD CONSTRAINT fk_ddt_dish
  FOREIGN KEY IF NOT EXISTS (dish_id) REFERENCES karta_coord.dishes (id)
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE karta_coord.dish_dietary_tags
  ADD CONSTRAINT fk_ddt_tag
  FOREIGN KEY IF NOT EXISTS (tag_id) REFERENCES karta_coord.dietary_tags (id)
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE karta_coord.user_favorites_places
  ADD CONSTRAINT fk_fav_places_restaurant
  FOREIGN KEY IF NOT EXISTS (restaurant_id) REFERENCES karta_coord.restaurants (id)
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE karta_coord.user_favorites_dishes
  ADD CONSTRAINT fk_fav_dishes_dish
  FOREIGN KEY IF NOT EXISTS (dish_id) REFERENCES karta_coord.dishes (id)
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE karta_coord.restaurant_audit_notices
  ADD CONSTRAINT fk_audit_notices_restaurant
  FOREIGN KEY IF NOT EXISTS (restaurant_id) REFERENCES karta_coord.restaurants (id)
  ON DELETE SET NULL ON UPDATE CASCADE;

-- A.3 Triggers "vigilantes" entre distintos nodos (Cross-Shard)
-- ¿Por qué necesitamos triggers aquí en vez de FOREIGN KEY normales?
--   Porque MariaDB/InnoDB NO permite poner llaves foráneas hacia tablas que
--   viven en nodos remotos/SPIDER. Entonces ponemos estos vigilantes (`BEFORE
--   INSERT`) que revisan cada registro JUSTO ANTES de guardarse:
--     1) Que el dato sí pertenezca a ese nodo (ej. no meter Rosarito en Tijuana).
--     2) Que el restaurante o cuenta de usuario a la que apunta realmente exista.
--   Si algo no cuadra, frenan la inserción (`SIGNAL SQLSTATE '45000'`) con un
--   mensaje claro.
--   (Tip: `DELIMITER //` solo cambia temporalmente el `;` final por `//` para
--   que MariaDB no corte el código del trigger a la mitad; al final regresa a `;`).
DELIMITER //

-- Vigilante 1: en Tijuana solo entra `TIJUANA` y de un restaurante existente:
DROP TRIGGER IF EXISTS karta_node_tijuana.trg_locations_check_restaurant//
CREATE TRIGGER karta_node_tijuana.trg_locations_check_restaurant
BEFORE INSERT ON karta_node_tijuana.locations
FOR EACH ROW
BEGIN
  DECLARE v_exists INT DEFAULT 0;
  IF NEW.region_key <> 'TIJUANA' THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Shard violation: karta_node_tijuana solo acepta region_key = TIJUANA';
  END IF;
  SELECT COUNT(*) INTO v_exists
  FROM karta_coord.restaurants
  WHERE id = NEW.restaurant_id;
  IF v_exists = 0 THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Referential integrity error: restaurant_id no existe en karta_coord.restaurants';
  END IF;
END//

-- Vigilante 2: en Rosarito solo entran `ROSARITO`, `ENSENADA` u `OTROS` y de restaurante existente:
DROP TRIGGER IF EXISTS karta_node_rosarito.trg_locations_check_restaurant//
CREATE TRIGGER karta_node_rosarito.trg_locations_check_restaurant
BEFORE INSERT ON karta_node_rosarito.locations
FOR EACH ROW
BEGIN
  DECLARE v_exists INT DEFAULT 0;
  IF NEW.region_key NOT IN ('ROSARITO', 'ENSENADA', 'OTROS') THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Shard violation: karta_node_rosarito solo acepta ROSARITO, ENSENADA u OTROS';
  END IF;
  SELECT COUNT(*) INTO v_exists
  FROM karta_coord.restaurants
  WHERE id = NEW.restaurant_id;
  IF v_exists = 0 THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Referential integrity error: restaurant_id no existe en karta_coord.restaurants';
  END IF;
END//

-- Vigilante 3: en eventos Discovery solo entran `view_pin`/`view_menu` de restaurante existente:
DROP TRIGGER IF EXISTS karta_node_events_discovery.trg_analytics_check_restaurant//
CREATE TRIGGER karta_node_events_discovery.trg_analytics_check_restaurant
BEFORE INSERT ON karta_node_events_discovery.analytics_events
FOR EACH ROW
BEGIN
  DECLARE v_exists INT DEFAULT 0;
  IF NEW.event_type NOT IN ('view_pin', 'view_menu') THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Shard violation: discovery solo acepta view_pin o view_menu';
  END IF;
  SELECT COUNT(*) INTO v_exists
  FROM karta_coord.restaurants
  WHERE id = NEW.restaurant_id;
  IF v_exists = 0 THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Referential integrity error: restaurant_id no existe para evento discovery';
  END IF;
END//

-- Vigilante 4: en eventos Conversion solo entran `click_navigation`/`save` de restaurante existente:
DROP TRIGGER IF EXISTS karta_node_events_conversion.trg_analytics_check_restaurant//
CREATE TRIGGER karta_node_events_conversion.trg_analytics_check_restaurant
BEFORE INSERT ON karta_node_events_conversion.analytics_events
FOR EACH ROW
BEGIN
  DECLARE v_exists INT DEFAULT 0;
  IF NEW.event_type NOT IN ('click_navigation', 'save') THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Shard violation: conversion solo acepta click_navigation o save';
  END IF;
  SELECT COUNT(*) INTO v_exists
  FROM karta_coord.restaurants
  WHERE id = NEW.restaurant_id;
  IF v_exists = 0 THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Referential integrity error: restaurant_id no existe para evento conversion';
  END IF;
END//

-- Vigilante 5: no se puede crear un perfil (`users_profile`) si primero no existe su cuenta en `users_auth`:
DROP TRIGGER IF EXISTS karta_node_profile.trg_users_profile_check_auth//
CREATE TRIGGER karta_node_profile.trg_users_profile_check_auth
BEFORE INSERT ON karta_node_profile.users_profile
FOR EACH ROW
BEGIN
  DECLARE v_exists INT DEFAULT 0;
  SELECT COUNT(*) INTO v_exists
  FROM karta_node_auth.users_auth
  WHERE id = NEW.id;
  IF v_exists = 0 THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Vertical integrity error: users_profile.id requiere fila previa en users_auth';
  END IF;
END//

DELIMITER ;


-- ============================================================================
-- SECCIÓN B: BITÁCORA DE AUDITORÍA AUTOMÁTICA (`audit_logs` + Triggers)
-- ============================================================================
-- ¿Para qué sirve esta sección?
--   Funciona como las "cámaras de seguridad" de la base de datos. Cada vez que
--   alguien inserta, modifica o borra un usuario, restaurante, platillo o
--   dictamen, MariaDB dispara un trigger (`AFTER INSERT/UPDATE/DELETE`) que
--   guarda automáticamente en `karta_coord.audit_logs`:
--     * Quién lo hizo (`actor_id` y `actor_role`),
--     * Qué acción fue y en qué tabla,
--     * Cómo estaba el dato antes (`old_data`) y cómo quedó (`new_data`) en JSON.
--
-- ¿Cómo sabe MariaDB quién es el usuario de la app que hizo el cambio?
--   Justo antes de correr un INSERT/UPDATE/DELETE, la app le pasa dos variables
--   de sesión a la conexión actual:
--     SET @karta_actor_id = '<uuid>', @karta_actor_role = 'owner';
--   Si alguien mueve datos directo en SQL sin llenarlas, el trigger usa un
--   valor de respaldo para que el evento igual quede registrado.

CREATE TABLE IF NOT EXISTS karta_coord.audit_logs (
  id          BIGINT       NOT NULL AUTO_INCREMENT,
  actor_id    CHAR(36)     NULL,
  actor_role  VARCHAR(20)  NOT NULL DEFAULT 'guest',
  action_type VARCHAR(20)  NOT NULL,
  table_name  VARCHAR(64)  NOT NULL,
  record_id   VARCHAR(64)  NOT NULL,
  summary     VARCHAR(255) NOT NULL,
  old_data    JSON         NULL,
  new_data    JSON         NULL,
  created_at  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_audit_created (created_at),
  KEY idx_audit_table_action (table_name, action_type),
  KEY idx_audit_actor (actor_id, actor_role),
  CONSTRAINT chk_audit_actor_role
    CHECK (actor_role IN ('explorer', 'owner', 'admin', 'guest')),
  CONSTRAINT chk_audit_action_type
    CHECK (action_type IN ('INSERT', 'UPDATE', 'DELETE', 'LOGIN', 'REGISTER', 'ROLE_SWITCH', 'DDL_CONFIG'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

DELIMITER //

-- B.1 Cámaras sobre `karta_node_auth.users_auth` (altas, cambios y bajas de cuentas).
-- IMPORTANTE DE SEGURIDAD: a propósito NO guardamos `password_hash` en el JSON
-- para que nunca queden contraseñas (ni encriptadas) expuestas en la bitácora:
DROP TRIGGER IF EXISTS karta_node_auth.trg_audit_users_auth_ins//
CREATE TRIGGER karta_node_auth.trg_audit_users_auth_ins
AFTER INSERT ON karta_node_auth.users_auth
FOR EACH ROW
BEGIN
  INSERT INTO karta_coord.audit_logs
    (actor_id, actor_role, action_type, table_name, record_id, summary, old_data, new_data)
  VALUES (
    COALESCE(@karta_actor_id, NEW.id),
    COALESCE(@karta_actor_role, NEW.role),
    'INSERT',
    'users_auth',
    NEW.id,
    CONCAT('Alta de cuenta ', NEW.email, ' con rol ', NEW.role),
    NULL,
    JSON_OBJECT('id', NEW.id, 'email', NEW.email, 'role', NEW.role)
  );
END//

DROP TRIGGER IF EXISTS karta_node_auth.trg_audit_users_auth_upd//
CREATE TRIGGER karta_node_auth.trg_audit_users_auth_upd
AFTER UPDATE ON karta_node_auth.users_auth
FOR EACH ROW
BEGIN
  INSERT INTO karta_coord.audit_logs
    (actor_id, actor_role, action_type, table_name, record_id, summary, old_data, new_data)
  VALUES (
    @karta_actor_id,
    COALESCE(@karta_actor_role, 'admin'),
    'UPDATE',
    'users_auth',
    NEW.id,
    CONCAT('Actualización de credenciales/rol para ', NEW.email),
    JSON_OBJECT('id', OLD.id, 'email', OLD.email, 'role', OLD.role),
    JSON_OBJECT('id', NEW.id, 'email', NEW.email, 'role', NEW.role)
  );
END//

DROP TRIGGER IF EXISTS karta_node_auth.trg_audit_users_auth_del//
CREATE TRIGGER karta_node_auth.trg_audit_users_auth_del
AFTER DELETE ON karta_node_auth.users_auth
FOR EACH ROW
BEGIN
  INSERT INTO karta_coord.audit_logs
    (actor_id, actor_role, action_type, table_name, record_id, summary, old_data, new_data)
  VALUES (
    @karta_actor_id,
    COALESCE(@karta_actor_role, 'admin'),
    'DELETE',
    'users_auth',
    OLD.id,
    CONCAT('Eliminación de cuenta ', OLD.email),
    JSON_OBJECT('id', OLD.id, 'email', OLD.email, 'role', OLD.role),
    NULL
  );
END//

-- B.2 Cámaras sobre `karta_coord.restaurants` (registra altas, cambios de estado/rating y bajas):
DROP TRIGGER IF EXISTS karta_coord.trg_audit_restaurants_ins//
CREATE TRIGGER karta_coord.trg_audit_restaurants_ins
AFTER INSERT ON karta_coord.restaurants
FOR EACH ROW
BEGIN
  INSERT INTO karta_coord.audit_logs
    (actor_id, actor_role, action_type, table_name, record_id, summary, old_data, new_data)
  VALUES (
    COALESCE(@karta_actor_id, NEW.owner_id),
    COALESCE(@karta_actor_role, 'owner'),
    'INSERT',
    'restaurants',
    NEW.id,
    CONCAT('Registro de restaurante: ', NEW.name, ' (status=', NEW.status, ')'),
    NULL,
    JSON_OBJECT('id', NEW.id, 'name', NEW.name, 'owner_id', NEW.owner_id, 'status', NEW.status)
  );
END//

DROP TRIGGER IF EXISTS karta_coord.trg_audit_restaurants_upd//
CREATE TRIGGER karta_coord.trg_audit_restaurants_upd
AFTER UPDATE ON karta_coord.restaurants
FOR EACH ROW
BEGIN
  INSERT INTO karta_coord.audit_logs
    (actor_id, actor_role, action_type, table_name, record_id, summary, old_data, new_data)
  VALUES (
    COALESCE(@karta_actor_id, NEW.owner_id),
    COALESCE(@karta_actor_role, 'owner'),
    'UPDATE',
    'restaurants',
    NEW.id,
    CONCAT('Actualización de restaurante ', NEW.name, ': ', OLD.status, ' -> ', NEW.status),
    JSON_OBJECT('name', OLD.name, 'status', OLD.status, 'rating', OLD.rating),
    JSON_OBJECT('name', NEW.name, 'status', NEW.status, 'rating', NEW.rating)
  );
END//

DROP TRIGGER IF EXISTS karta_coord.trg_audit_restaurants_del//
CREATE TRIGGER karta_coord.trg_audit_restaurants_del
AFTER DELETE ON karta_coord.restaurants
FOR EACH ROW
BEGIN
  INSERT INTO karta_coord.audit_logs
    (actor_id, actor_role, action_type, table_name, record_id, summary, old_data, new_data)
  VALUES (
    COALESCE(@karta_actor_id, OLD.owner_id),
    COALESCE(@karta_actor_role, 'admin'),
    'DELETE',
    'restaurants',
    OLD.id,
    CONCAT('Eliminación de restaurante: ', OLD.name),
    JSON_OBJECT('id', OLD.id, 'name', OLD.name, 'status', OLD.status),
    NULL
  );
END//

-- B.3 Cámaras sobre `karta_coord.dishes` (registra altas, cambios de precio/disponibilidad y bajas):
DROP TRIGGER IF EXISTS karta_coord.trg_audit_dishes_ins//
CREATE TRIGGER karta_coord.trg_audit_dishes_ins
AFTER INSERT ON karta_coord.dishes
FOR EACH ROW
BEGIN
  INSERT INTO karta_coord.audit_logs
    (actor_id, actor_role, action_type, table_name, record_id, summary, old_data, new_data)
  VALUES (
    @karta_actor_id,
    COALESCE(@karta_actor_role, 'owner'),
    'INSERT',
    'dishes',
    NEW.id,
    CONCAT('Alta de platillo: ', NEW.name, ' ($', NEW.price, ' ', NEW.currency, ')'),
    NULL,
    JSON_OBJECT('id', NEW.id, 'category_id', NEW.category_id, 'name', NEW.name, 'price', NEW.price, 'is_available', NEW.is_available)
  );
END//

DROP TRIGGER IF EXISTS karta_coord.trg_audit_dishes_upd//
CREATE TRIGGER karta_coord.trg_audit_dishes_upd
AFTER UPDATE ON karta_coord.dishes
FOR EACH ROW
BEGIN
  INSERT INTO karta_coord.audit_logs
    (actor_id, actor_role, action_type, table_name, record_id, summary, old_data, new_data)
  VALUES (
    @karta_actor_id,
    COALESCE(@karta_actor_role, 'owner'),
    'UPDATE',
    'dishes',
    NEW.id,
    CONCAT('Edición de platillo: ', NEW.name, ' ($', OLD.price, ' -> $', NEW.price, ')'),
    JSON_OBJECT('name', OLD.name, 'price', OLD.price, 'is_available', OLD.is_available),
    JSON_OBJECT('name', NEW.name, 'price', NEW.price, 'is_available', NEW.is_available)
  );
END//

DROP TRIGGER IF EXISTS karta_coord.trg_audit_dishes_del//
CREATE TRIGGER karta_coord.trg_audit_dishes_del
AFTER DELETE ON karta_coord.dishes
FOR EACH ROW
BEGIN
  INSERT INTO karta_coord.audit_logs
    (actor_id, actor_role, action_type, table_name, record_id, summary, old_data, new_data)
  VALUES (
    @karta_actor_id,
    COALESCE(@karta_actor_role, 'owner'),
    'DELETE',
    'dishes',
    OLD.id,
    CONCAT('Eliminación de platillo: ', OLD.name),
    JSON_OBJECT('id', OLD.id, 'name', OLD.name, 'price', OLD.price),
    NULL
  );
END//

-- B.4 Cámaras sobre `karta_coord.restaurant_audit_notices` (registra cada dictamen de revisión):
DROP TRIGGER IF EXISTS karta_coord.trg_audit_notices_ins//
CREATE TRIGGER karta_coord.trg_audit_notices_ins
AFTER INSERT ON karta_coord.restaurant_audit_notices
FOR EACH ROW
BEGIN
  INSERT INTO karta_coord.audit_logs
    (actor_id, actor_role, action_type, table_name, record_id, summary, old_data, new_data)
  VALUES (
    @karta_actor_id,
    COALESCE(@karta_actor_role, 'admin'),
    'INSERT',
    'restaurant_audit_notices',
    NEW.id,
    CONCAT('Dictamen ', NEW.decision, ' para ', NEW.restaurant_name),
    NULL,
    JSON_OBJECT('restaurant_id', NEW.restaurant_id, 'decision', NEW.decision, 'reason', NEW.reason, 'missing_items', NEW.missing_items)
  );
END//

DROP TRIGGER IF EXISTS karta_coord.trg_audit_notices_upd//
CREATE TRIGGER karta_coord.trg_audit_notices_upd
AFTER UPDATE ON karta_coord.restaurant_audit_notices
FOR EACH ROW
BEGIN
  INSERT INTO karta_coord.audit_logs
    (actor_id, actor_role, action_type, table_name, record_id, summary, old_data, new_data)
  VALUES (
    @karta_actor_id,
    COALESCE(@karta_actor_role, 'admin'),
    'UPDATE',
    'restaurant_audit_notices',
    NEW.id,
    CONCAT('Actualización de dictamen para ', NEW.restaurant_name),
    JSON_OBJECT('decision', OLD.decision, 'reason', OLD.reason),
    JSON_OBJECT('decision', NEW.decision, 'reason', NEW.reason)
  );
END//

DROP TRIGGER IF EXISTS karta_coord.trg_audit_notices_del//
CREATE TRIGGER karta_coord.trg_audit_notices_del
AFTER DELETE ON karta_coord.restaurant_audit_notices
FOR EACH ROW
BEGIN
  INSERT INTO karta_coord.audit_logs
    (actor_id, actor_role, action_type, table_name, record_id, summary, old_data, new_data)
  VALUES (
    @karta_actor_id,
    COALESCE(@karta_actor_role, 'admin'),
    'DELETE',
    'restaurant_audit_notices',
    OLD.id,
    CONCAT('Eliminación de aviso de auditoría para ', OLD.restaurant_name),
    JSON_OBJECT('id', OLD.id, 'decision', OLD.decision),
    NULL
  );
END//

DELIMITER ;


-- ============================================================================
-- SECCIÓN C: BITÁCORA DE CAMBIOS DEL SISTEMA (DDL/CONFIG) Y ROLES DE ACCESO
-- ============================================================================
-- ¿Para qué sirve `ddl_config_audit`?
--   La tabla anterior (`audit_logs`) vigila cambios en los DATOS del día a día.
--   Esta otra tabla lleva un historial formal de cambios hechos por admins a la
--   ESTRUCTURA o CONFIGURACIÓN de MariaDB (nuevas tablas, ajustes, seguridad o
--   replicación), registrando qué valor había antes y cuál quedó después.

CREATE TABLE IF NOT EXISTS karta_coord.ddl_config_audit (
  id                BIGINT       NOT NULL AUTO_INCREMENT,
  executed_by       VARCHAR(100) NOT NULL,
  actor_role        VARCHAR(20)  NOT NULL DEFAULT 'admin',
  change_category   VARCHAR(30)  NOT NULL COMMENT 'DDL | CONFIG | SECURITY | REPLICATION',
  object_name       VARCHAR(128) NOT NULL,
  statement_summary VARCHAR(255) NOT NULL,
  previous_value    TEXT         NULL,
  new_value         TEXT         NULL,
  executed_at       TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_ddl_audit_cat_time (change_category, executed_at),
  CONSTRAINT chk_ddl_change_category
    CHECK (change_category IN ('DDL', 'CONFIG', 'SECURITY', 'REPLICATION'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

DELIMITER //

-- Procedimiento `sp_log_ddl_config_change`:
--   Es un atajo para que los admins (o scripts como este) registren un cambio
--   importante con un solo `CALL`. Guarda el registro en `ddl_config_audit` y
--   además mete una copia en `audit_logs` para que todo el historial esté junto.
DROP PROCEDURE IF EXISTS karta_coord.sp_log_ddl_config_change//
CREATE PROCEDURE karta_coord.sp_log_ddl_config_change(
  IN p_change_category   VARCHAR(30),
  IN p_object_name       VARCHAR(128),
  IN p_statement_summary VARCHAR(255),
  IN p_previous_value    TEXT,
  IN p_new_value         TEXT
)
BEGIN
  DECLARE v_actor_id   CHAR(36);
  DECLARE v_actor_role VARCHAR(20);
  DECLARE v_exec_user  VARCHAR(100);
  DECLARE v_ddl_id     BIGINT;

  SET v_actor_id   = @karta_actor_id;
  SET v_actor_role = COALESCE(@karta_actor_role, 'admin');
  SET v_exec_user  = CURRENT_USER();

  INSERT INTO karta_coord.ddl_config_audit
    (executed_by, actor_role, change_category, object_name, statement_summary, previous_value, new_value)
  VALUES
    (v_exec_user, v_actor_role, p_change_category, p_object_name, p_statement_summary, p_previous_value, p_new_value);

  SET v_ddl_id = LAST_INSERT_ID();

  INSERT INTO karta_coord.audit_logs
    (actor_id, actor_role, action_type, table_name, record_id, summary, old_data, new_data)
  VALUES (
    v_actor_id,
    v_actor_role,
    'DDL_CONFIG',
    p_object_name,
    CAST(v_ddl_id AS CHAR),
    CONCAT('[', p_change_category, '] ', p_statement_summary),
    JSON_OBJECT('previous_value', p_previous_value),
    JSON_OBJECT('new_value', p_new_value)
  );
END//

DELIMITER ;

-- Dejamos asentado el primer registro oficial en la bitácora: la arquitectura
-- SPIDER de 7 nodos ya quedó inicializada:
CALL karta_coord.sp_log_ddl_config_change(
  'DDL',
  'karta_coord.*',
  'Inicialización de arquitectura SPIDER (2 verticales + 4 horizontales + 1 réplica)',
  'standalone',
  'spider_7_nodes_v1'
);

-- C.1 Auditoría nativa del servidor (OPCIONAL — bloques comentados de referencia)
-- ¿Cuándo usar esto? Si además de las tablas de arriba quieres que MariaDB
-- escriba en un archivo `.log` en disco CADA conexión y CADA comando DDL/DCL
-- del servidor completo, descomenta el bloque de MariaDB (o el de MySQL 8):
--
-- --- MariaDB Audit Plugin (server_audit.so) ---
-- INSTALL SONAME 'server_audit.so';
-- SET GLOBAL server_audit_events = 'CONNECT,QUERY_DDL,QUERY_DCL,TABLE';
-- SET GLOBAL server_audit_logging = ON;
-- SET GLOBAL server_audit_file_path = 'karta_server_audit.log';
-- SET GLOBAL server_audit_file_rotate_size = 104857600;
-- SET GLOBAL server_audit_file_rotations = 10;
--
-- --- MySQL 8.0+ performance_schema (monitoreo de sentencias DDL/DCL) ---
-- UPDATE performance_schema.setup_consumers
--   SET ENABLED = 'YES'
--   WHERE NAME IN ('events_statements_history_long', 'statements_digest');
-- SELECT DIGEST_TEXT, COUNT_STAR, FIRST_SEEN, LAST_SEEN
--   FROM performance_schema.events_statements_summary_by_digest
--   WHERE DIGEST_TEXT REGEXP '^(CREATE|ALTER|DROP|GRANT|REVOKE|SET GLOBAL)'
--   ORDER BY LAST_SEEN DESC LIMIT 25;

-- C.2 Roles de Base de Datos con "menor privilegio" (RBAC)
-- ¿Por qué crear 3 roles en vez de conectar toda la app como `root`?
--   Por seguridad: a cada tipo de usuario le damos SOLO las llaves de los
--   cuartos que necesita. Así, si alguien compromete una sesión de comensal,
--   jamás podría borrar restaurantes ni leer contraseñas.
CREATE ROLE IF NOT EXISTS 'karta_explorer_ro';
CREATE ROLE IF NOT EXISTS 'karta_owner_rw';
CREATE ROLE IF NOT EXISTS 'karta_admin_all';

-- Rol 1 (`karta_explorer_ro` - Comensal / Explorador):
--   Solo puede VER el catálogo y la réplica, administrar sus propios favoritos
--   y mandar eventos analíticos (vistas/clics). No puede modificar restaurantes ni menús:
GRANT SELECT ON karta_coord.cuisines                       TO 'karta_explorer_ro';
GRANT SELECT ON karta_coord.dietary_tags                   TO 'karta_explorer_ro';
GRANT SELECT ON karta_coord.restaurants                    TO 'karta_explorer_ro';
GRANT SELECT ON karta_coord.business_hours                 TO 'karta_explorer_ro';
GRANT SELECT ON karta_coord.menu_categories                TO 'karta_explorer_ro';
GRANT SELECT ON karta_coord.dishes                         TO 'karta_explorer_ro';
GRANT SELECT ON karta_coord.restaurant_cuisines            TO 'karta_explorer_ro';
GRANT SELECT ON karta_coord.dish_dietary_tags              TO 'karta_explorer_ro';
GRANT SELECT ON karta_coord.locations                      TO 'karta_explorer_ro';
GRANT SELECT ON karta_coord.cuisines_replica_spider            TO 'karta_explorer_ro';
GRANT SELECT ON karta_coord.dietary_tags_replica_spider        TO 'karta_explorer_ro';
GRANT SELECT ON karta_coord.restaurants_replica_spider         TO 'karta_explorer_ro';
GRANT SELECT ON karta_coord.business_hours_replica_spider      TO 'karta_explorer_ro';
GRANT SELECT ON karta_coord.menu_categories_replica_spider     TO 'karta_explorer_ro';
GRANT SELECT ON karta_coord.dishes_replica_spider              TO 'karta_explorer_ro';
GRANT SELECT ON karta_coord.restaurant_cuisines_replica_spider TO 'karta_explorer_ro';
GRANT SELECT ON karta_coord.dish_dietary_tags_replica_spider   TO 'karta_explorer_ro';
GRANT SELECT, INSERT, DELETE ON karta_coord.user_favorites_places TO 'karta_explorer_ro';
GRANT SELECT, INSERT, DELETE ON karta_coord.user_favorites_dishes TO 'karta_explorer_ro';
GRANT INSERT ON karta_coord.analytics_events               TO 'karta_explorer_ro';

-- Rol 2 (`karta_owner_rw` - Dueño de restaurante):
--   Hereda todo lo del explorador, y además puede crear, editar y borrar
--   restaurantes, horarios, categorías, platillos y ubicaciones, más leer sus
--   métricas de eventos y los avisos de revisión que le dejen los admins:
GRANT 'karta_explorer_ro' TO 'karta_owner_rw';
GRANT INSERT, UPDATE, DELETE ON karta_coord.restaurants         TO 'karta_owner_rw';
GRANT INSERT, UPDATE, DELETE ON karta_coord.business_hours      TO 'karta_owner_rw';
GRANT INSERT, UPDATE, DELETE ON karta_coord.menu_categories     TO 'karta_owner_rw';
GRANT INSERT, UPDATE, DELETE ON karta_coord.dishes              TO 'karta_owner_rw';
GRANT INSERT, UPDATE, DELETE ON karta_coord.restaurant_cuisines TO 'karta_owner_rw';
GRANT INSERT, UPDATE, DELETE ON karta_coord.dish_dietary_tags   TO 'karta_owner_rw';
GRANT INSERT, UPDATE, DELETE ON karta_coord.locations           TO 'karta_owner_rw';
GRANT SELECT ON karta_coord.analytics_events                    TO 'karta_owner_rw';
GRANT SELECT ON karta_coord.restaurant_audit_notices            TO 'karta_owner_rw';

-- Rol 3 (`karta_admin_all` - Administrador):
--   Control total sobre el coordinador (incluye auditoría, revisión y respaldo)
--   y acceso controlado para supervisar/administrar los 7 nodos:
GRANT ALL PRIVILEGES ON karta_coord.*                  TO 'karta_admin_all';
GRANT SELECT, UPDATE ON karta_node_auth.*              TO 'karta_admin_all';
GRANT SELECT, UPDATE ON karta_node_profile.*           TO 'karta_admin_all';
GRANT SELECT ON karta_node_tijuana.*                   TO 'karta_admin_all';
GRANT SELECT ON karta_node_rosarito.*                  TO 'karta_admin_all';
GRANT SELECT ON karta_node_events_discovery.*          TO 'karta_admin_all';
GRANT SELECT ON karta_node_events_conversion.*         TO 'karta_admin_all';
GRANT SELECT ON karta_node_replica.*                   TO 'karta_admin_all';

FLUSH PRIVILEGES;


-- ============================================================================
-- SECCIÓN D: SALUD DEL CLÚSTER, PUNTOS DE CONTROL Y GUÍA DE RESPALDOS
-- ============================================================================
-- ¿Para qué sirve la tabla `backup_checkpoints`?
--   Guarda "fotos instantáneas" del tamaño y salud de todos tus nodos (cuántos
--   usuarios, restaurantes, ubicaciones, platillos, eventos y logs había) justo
--   antes de hacer un respaldo o justo después de restaurar la base. Así puedes
--   comparar el "antes vs después" y confirmar que no se perdió ningún registro.

CREATE TABLE IF NOT EXISTS karta_coord.backup_checkpoints (
  id                       BIGINT       NOT NULL AUTO_INCREMENT,
  checkpoint_label         VARCHAR(120) NOT NULL,
  total_users_auth         INT          NOT NULL,
  total_users_profile      INT          NOT NULL,
  total_restaurants        INT          NOT NULL,
  total_locations_tijuana  INT          NOT NULL,
  total_locations_rosarito INT          NOT NULL,
  total_dishes             INT          NOT NULL,
  total_events_discovery   INT          NOT NULL,
  total_events_conversion  INT          NOT NULL,
  total_audit_logs         INT          NOT NULL,
  integrity_status         VARCHAR(20)  NOT NULL,
  notes                    VARCHAR(255) NULL,
  created_at               TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_backup_cp_created (created_at),
  CONSTRAINT chk_backup_integrity_status
    CHECK (integrity_status IN ('HEALTHY', 'DEGRADED', 'REQUIRES_RECOVERY'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

DELIMITER //

-- D.1 Procedimiento "chequeo médico" del clúster (`sp_verify_cluster_integrity`)
-- ¿Cómo trabaja cuando corres `CALL karta_coord.sp_verify_cluster_integrity()`?
--   Recorre todos los nodos buscando anomalías:
--     * Perfiles sin cuenta o cuentas sin perfil (vertical roto).
--     * Ubicaciones o eventos apuntando a restaurantes que ya no existen.
--     * Diferencias de conteo entre el catálogo primario y la réplica.
--   Al final te regresa una tablita fácil de leer con `OK`, `WARN` o `FAIL`,
--   y un veredicto global: `HEALTHY` (todo sano) o `DEGRADED` (hay algo raro).
DROP PROCEDURE IF EXISTS karta_coord.sp_verify_cluster_integrity//
CREATE PROCEDURE karta_coord.sp_verify_cluster_integrity()
BEGIN
  DECLARE v_orphan_profiles   INT DEFAULT 0;
  DECLARE v_orphan_auth       INT DEFAULT 0;
  DECLARE v_orphan_loc_tj     INT DEFAULT 0;
  DECLARE v_orphan_loc_ros    INT DEFAULT 0;
  DECLARE v_orphan_ev_disc    INT DEFAULT 0;
  DECLARE v_orphan_ev_conv    INT DEFAULT 0;
  DECLARE v_replica_drift     INT DEFAULT 0;
  DECLARE v_dishes_drift      INT DEFAULT 0;
  DECLARE v_catalog_drift     INT DEFAULT 0;
  DECLARE v_replica_offline   INT DEFAULT 0;
  DECLARE v_unified_users     INT DEFAULT 0;
  DECLARE v_restaurants_cnt   INT DEFAULT 0;
  DECLARE v_total_anomalies   INT DEFAULT 0;

  SELECT COUNT(*) INTO v_orphan_profiles
  FROM karta_node_profile.users_profile p
  LEFT JOIN karta_node_auth.users_auth a ON a.id = p.id
  WHERE a.id IS NULL;

  SELECT COUNT(*) INTO v_orphan_auth
  FROM karta_node_auth.users_auth a
  LEFT JOIN karta_node_profile.users_profile p ON p.id = a.id
  WHERE p.id IS NULL;

  SELECT COUNT(*) INTO v_orphan_loc_tj
  FROM karta_node_tijuana.locations l
  LEFT JOIN karta_coord.restaurants r ON r.id = l.restaurant_id
  WHERE r.id IS NULL;

  SELECT COUNT(*) INTO v_orphan_loc_ros
  FROM karta_node_rosarito.locations l
  LEFT JOIN karta_coord.restaurants r ON r.id = l.restaurant_id
  WHERE r.id IS NULL;

  SELECT COUNT(*) INTO v_orphan_ev_disc
  FROM karta_node_events_discovery.analytics_events e
  LEFT JOIN karta_coord.restaurants r ON r.id = e.restaurant_id
  WHERE r.id IS NULL;

  SELECT COUNT(*) INTO v_orphan_ev_conv
  FROM karta_node_events_conversion.analytics_events e
  LEFT JOIN karta_coord.restaurants r ON r.id = e.restaurant_id
  WHERE r.id IS NULL;

  BEGIN
    DECLARE CONTINUE HANDLER FOR SQLEXCEPTION SET v_replica_offline = 1;

    SELECT ABS(
      (SELECT COUNT(*) FROM karta_coord.restaurants) -
      (SELECT COUNT(*) FROM karta_coord.restaurants_replica_spider)
    ) INTO v_replica_drift;

    SELECT ABS(
      (SELECT COUNT(*) FROM karta_coord.dishes) -
      (SELECT COUNT(*) FROM karta_coord.dishes_replica_spider)
    ) INTO v_dishes_drift;

    SELECT (
      ABS(
        (SELECT COUNT(*) FROM karta_coord.cuisines) -
        (SELECT COUNT(*) FROM karta_coord.cuisines_replica_spider)
      ) +
      ABS(
        (SELECT COUNT(*) FROM karta_coord.dietary_tags) -
        (SELECT COUNT(*) FROM karta_coord.dietary_tags_replica_spider)
      )
    ) INTO v_catalog_drift;
  END;

  SELECT COUNT(*) INTO v_unified_users   FROM karta_coord.v_users_unified;
  SELECT COUNT(*) INTO v_restaurants_cnt FROM karta_coord.restaurants;

  SET v_total_anomalies =
    v_orphan_profiles + v_orphan_auth +
    v_orphan_loc_tj   + v_orphan_loc_ros +
    v_orphan_ev_disc  + v_orphan_ev_conv +
    v_replica_drift   + v_dishes_drift +
    v_catalog_drift   + v_replica_offline;

  SELECT 'vertical_orphan_profiles'   AS check_name, v_orphan_profiles AS anomalies, IF(v_orphan_profiles = 0, 'OK', 'FAIL') AS status
  UNION ALL
  SELECT 'vertical_orphan_auth'       AS check_name, v_orphan_auth     AS anomalies, IF(v_orphan_auth = 0,     'OK', 'FAIL') AS status
  UNION ALL
  SELECT 'horizontal_orphan_loc_tj'   AS check_name, v_orphan_loc_tj   AS anomalies, IF(v_orphan_loc_tj = 0,   'OK', 'FAIL') AS status
  UNION ALL
  SELECT 'horizontal_orphan_loc_ros'  AS check_name, v_orphan_loc_ros  AS anomalies, IF(v_orphan_loc_ros = 0,  'OK', 'FAIL') AS status
  UNION ALL
  SELECT 'horizontal_orphan_ev_disc'  AS check_name, v_orphan_ev_disc  AS anomalies, IF(v_orphan_ev_disc = 0,  'OK', 'FAIL') AS status
  UNION ALL
  SELECT 'horizontal_orphan_ev_conv'  AS check_name, v_orphan_ev_conv  AS anomalies, IF(v_orphan_ev_conv = 0,  'OK', 'FAIL') AS status
  UNION ALL
  SELECT 'replica_connectivity'       AS check_name, v_replica_offline AS anomalies, IF(v_replica_offline = 0, 'OK', 'FAIL') AS status
  UNION ALL
  SELECT 'replica_restaurant_drift'   AS check_name, v_replica_drift   AS anomalies, IF(v_replica_offline = 1, 'FAIL', IF(v_replica_drift = 0, 'OK', 'WARN')) AS status
  UNION ALL
  SELECT 'replica_dishes_drift'       AS check_name, v_dishes_drift    AS anomalies, IF(v_replica_offline = 1, 'FAIL', IF(v_dishes_drift = 0,  'OK', 'WARN')) AS status
  UNION ALL
  SELECT 'replica_catalog_drift'      AS check_name, v_catalog_drift   AS anomalies, IF(v_replica_offline = 1, 'FAIL', IF(v_catalog_drift = 0, 'OK', 'WARN')) AS status
  UNION ALL
  SELECT 'unified_users_count'        AS check_name, v_unified_users   AS anomalies, 'OK' AS status
  UNION ALL
  SELECT 'restaurants_count'          AS check_name, v_restaurants_cnt AS anomalies, 'OK' AS status
  UNION ALL
  SELECT 'cluster_overall_status'     AS check_name, v_total_anomalies AS anomalies, IF(v_total_anomalies = 0, 'HEALTHY', 'DEGRADED') AS status;
END//

-- D.2 Procedimiento para tomar una "foto" de respaldo (`sp_create_recovery_checkpoint`)
-- ¿Para qué sirve? Cuenta cuántas filas hay en cada nodo y en el coordinador,
-- diagnostica si algo no cuadra (por ejemplo, si `users_auth` y `users_profile`
-- no coinciden marca `REQUIRES_RECOVERY`), guarda esa foto en `backup_checkpoints`,
-- deja constancia en auditoría y te muestra la fila recién creada:
DROP PROCEDURE IF EXISTS karta_coord.sp_create_recovery_checkpoint//
CREATE PROCEDURE karta_coord.sp_create_recovery_checkpoint(
  IN p_label VARCHAR(120),
  IN p_notes VARCHAR(255)
)
BEGIN
  DECLARE v_u_auth    INT DEFAULT 0;
  DECLARE v_u_prof    INT DEFAULT 0;
  DECLARE v_rest      INT DEFAULT 0;
  DECLARE v_loc_tj    INT DEFAULT 0;
  DECLARE v_loc_ros   INT DEFAULT 0;
  DECLARE v_dishes    INT DEFAULT 0;
  DECLARE v_ev_disc   INT DEFAULT 0;
  DECLARE v_ev_conv       INT DEFAULT 0;
  DECLARE v_audits        INT DEFAULT 0;
  DECLARE v_status        VARCHAR(20) DEFAULT 'HEALTHY';
  DECLARE v_checkpoint_id BIGINT DEFAULT 0;

  SELECT COUNT(*) INTO v_u_auth  FROM karta_node_auth.users_auth;
  SELECT COUNT(*) INTO v_u_prof  FROM karta_node_profile.users_profile;
  SELECT COUNT(*) INTO v_rest    FROM karta_coord.restaurants;
  SELECT COUNT(*) INTO v_loc_tj  FROM karta_node_tijuana.locations;
  SELECT COUNT(*) INTO v_loc_ros FROM karta_node_rosarito.locations;
  SELECT COUNT(*) INTO v_dishes  FROM karta_coord.dishes;
  SELECT COUNT(*) INTO v_ev_disc FROM karta_node_events_discovery.analytics_events;
  SELECT COUNT(*) INTO v_ev_conv FROM karta_node_events_conversion.analytics_events;
  SELECT COUNT(*) INTO v_audits  FROM karta_coord.audit_logs;

  IF v_u_auth <> v_u_prof THEN
    SET v_status = 'REQUIRES_RECOVERY';
  ELSEIF (v_loc_tj + v_loc_ros) <> v_rest THEN
    SET v_status = 'DEGRADED';
  END IF;

  INSERT INTO karta_coord.backup_checkpoints (
    checkpoint_label,
    total_users_auth,
    total_users_profile,
    total_restaurants,
    total_locations_tijuana,
    total_locations_rosarito,
    total_dishes,
    total_events_discovery,
    total_events_conversion,
    total_audit_logs,
    integrity_status,
    notes
  ) VALUES (
    p_label,
    v_u_auth,
    v_u_prof,
    v_rest,
    v_loc_tj,
    v_loc_ros,
    v_dishes,
    v_ev_disc,
    v_ev_conv,
    v_audits,
    v_status,
    p_notes
  );

  SET v_checkpoint_id = LAST_INSERT_ID();

  CALL karta_coord.sp_log_ddl_config_change(
    'SECURITY',
    'karta_coord.backup_checkpoints',
    CONCAT('Checkpoint de recuperación creado: ', p_label),
    NULL,
    CONCAT('status=', v_status, ', restaurants=', v_rest, ', locations=', (v_loc_tj + v_loc_ros))
  );

  SELECT *
  FROM karta_coord.backup_checkpoints
  WHERE id = v_checkpoint_id;
END//

DELIMITER ;

-- Al terminar el script, corremos de una vez el primer chequeo médico y
-- guardamos el primer punto de control (`baseline-clean-seed`) como referencia:
CALL karta_coord.sp_verify_cluster_integrity();
CALL karta_coord.sp_create_recovery_checkpoint(
  'baseline-clean-seed',
  'Baseline inicial limpio: catalogos sin acentos, 3 usuarios base y 0 restaurantes'
);


-- ============================================================================
-- MANUAL DE EMERGENCIA (SOLO REFERENCIA — NO SE CORRE DENTRO DE MARIADB)
-- ============================================================================
-- ¿Para qué está esto aquí al final?
--   Son los comandos de TERMINAL (Linux/macOS o PowerShell con MariaDB en el
--   PATH) que usaría un administrador para sacar respaldos fríos de los 8
--   esquemas y recuperar la base si un día se cae el servidor o alguien borra
--   datos por accidente (incluso regresando a un minuto exacto con PITR).
--
-- 1) CÓMO SACAR UN RESPALDO COMPLETO Y CONSISTENTE DE TODOS LOS NODOS:
--    DATE_TAG=$(date +%Y%m%d_%H%M%S)
--    mkdir -p /backups/karta/${DATE_TAG}
--
--    # Paso 1a: Respaldar el coordinador (`karta_coord`), incluyendo triggers,
--    # procedimientos, eventos y la posición exacta del binlog (`--master-data=2`):
--    mysqldump -u root -p \
--      --single-transaction --routines --triggers --events --master-data=2 \
--      --databases karta_coord > /backups/karta/${DATE_TAG}/01_karta_coord.sql
--
--    # Paso 1b: Respaldar uno por uno los 7 nodos (verticales, horizontales y réplica):
--    for DB in karta_node_auth karta_node_profile karta_node_tijuana karta_node_rosarito \
--              karta_node_events_discovery karta_node_events_conversion karta_node_replica; do
--      mysqldump -u root -p \
--        --single-transaction --routines --triggers --events --master-data=2 \
--        --databases "${DB}" > "/backups/karta/${DATE_TAG}/02_${DB}.sql"
--    done
--
--    # Paso 1c: Respaldar la "libreta de direcciones" SPIDER (`mysql.servers`):
--    mysqldump -u root -p mysql servers > /backups/karta/${DATE_TAG}/00_mysql_servers.sql
--
--    # Paso 1d: Sacar huella SHA-256 de cada archivo antes de guardarlo en NAS/S3
--    # (así sabes después si algún respaldo se corrompió):
--    sha256sum /backups/karta/${DATE_TAG}/*.sql > /backups/karta/${DATE_TAG}/SHA256SUMS
--
-- 2) CÓMO RESTAURAR TODO EN ORDEN SI HUBO UN DESASTRE (DR / Full Restore):
--    a) Confirmar que los archivos de respaldo están íntegros (sin corrupción):
--       cd /backups/karta/${DATE_TAG} && sha256sum -c SHA256SUMS
--    b) Volver a activar SPIDER y restaurar los contactos `mysql.servers`:
--       mariadb -u root -p < sql/01_spider_plugin_servers.sql
--       mariadb -u root -p mysql < 00_mysql_servers.sql
--    c) Restaurar PRIMERO los 7 nodos con los datos reales (auth, profile,
--       tijuana, rosarito, events y replica), antes de levantar los puentes:
--       for f in 02_karta_node_*.sql; do mariadb -u root -p < "$f"; done
--    d) Restaurar después el coordinador (`karta_coord`):
--       mariadb -u root -p < 01_karta_coord.sql
--    e) (Opcional - PITR) Reproducir los binlogs para recuperar los cambios que
--       ocurrieron entre el último respaldo y el segundo exacto antes de la falla:
--       mysqlbinlog \
--         --start-position=<POS_EN_MASTER_DATA> \
--         --stop-datetime="2026-12-04 14:29:59" \
--         /var/log/mysql/karta-bin.000001 /var/log/mysql/karta-bin.000002 \
--         | mariadb -u root -p
--    f) Correr el chequeo médico y guardar el checkpoint post-recuperación:
--       mariadb -u root -p -e "CALL karta_coord.sp_verify_cluster_integrity();"
--       mariadb -u root -p -e "CALL karta_coord.sp_create_recovery_checkpoint('post-pitr-recovery', 'Clúster restaurado y verificado');"
-- ============================================================================
