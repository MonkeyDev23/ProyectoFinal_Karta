-- ============================================================================
-- KARTA — Script 01: Preparar MariaDB, activar SPIDER y conectar los nodos
-- ============================================================================
-- ¿PARA QUÉ SIRVE ESTE ARCHIVO?
--   Es el primer paso para armar la base de datos distribuida de Karta.
--   Normalmente MariaDB guarda todo amontonado en una sola base de datos.
--   Aquí le instalamos el motor SPIDER, que funciona como un "recepcionista"
--   o "puente": recibe las consultas de tu app en un solo lugar (karta_coord)
--   y por detrás las reparte o junta desde varias bases de datos distintas
--   (llamadas nodos o shards) como si todo viviera junto.
--
-- ¿CÓMO Y CUÁNDO SE EJECUTA?
--   * Motor pensado  : MariaDB 10.6+ / 11.x con el motor SPIDER (ha_spider).
--   * Dónde correrlo : DBeaver, MySQL Workbench o terminal `mariadb`.
--   * Orden          : SIEMPRE corre este primero (como root/admin) ANTES
--                      de los scripts 02, 03 y 04.
--   * ¿Y si lo corro dos veces? No pasa nada, está hecho para que puedas
--     re-ejecutarlo sin romper ni borrar lo que ya existe.
--
-- OJO SI USAS DOCKER (`mariadb:11`):
--   La imagen oficial de `mariadb:11` viene sin el complemento de SPIDER
--   instalado. Antes de correr este SQL dentro del contenedor (o en tu
--   Dockerfile), instálalo en la terminal del contenedor con:
--     apt-get update && apt-get install -y mariadb-plugin-spider
--
-- ¿CÓMO SE REPARTE EL TRABAJO EN KARTA? (1 Coordinador + 7 Nodos)
--   * karta_coord                  -> La "oficina central": aquí se conecta la
--                                     app, viven las tablas puente SPIDER y el
--                                     catálogo principal de restaurantes.
--   * karta_node_auth              -> Nodo vertical 1: solo correos, roles y
--                                     contraseñas (datos delicados aislados).
--   * karta_node_profile           -> Nodo vertical 2: nombre, presupuesto y
--                                     avatar de los usuarios.
--   * karta_node_tijuana           -> Nodo horizontal 1: direcciones de Tijuana.
--   * karta_node_rosarito          -> Nodo horizontal 2: direcciones de Rosarito,
--                                     Ensenada y otras zonas.
--   * karta_node_events_discovery  -> Nodo horizontal 3: eventos de exploración
--                                     con mucho tráfico (ver pin, ver menú).
--   * karta_node_events_conversion -> Nodo horizontal 4: eventos clave de
--                                     conversión (ir a navegación, guardar).
--   * karta_node_replica           -> Copia de solo lectura del catálogo para
--                                     alivianar consultas sin frenar escrituras.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- PASO 1: Prender el motor SPIDER y revisar que sí quedó activo
-- ----------------------------------------------------------------------------
-- ¿Por qué meter esto a MariaDB?
--   Aunque el archivo `ha_spider.so` ya esté instalado en el servidor, MariaDB
--   no lo usa hasta que lo registras como plugin. Usamos `IF NOT EXISTS` para
--   que si ya estaba prendido (por ejemplo al arrancar el servidor con
--   `plugin-load-add=ha_spider.so`), simplemente siga adelante sin marcar error.
INSTALL PLUGIN IF NOT EXISTS spider SONAME 'ha_spider.so';

-- Revisamos la lista de motores disponibles: busca la fila "SPIDER" y
-- confirma que diga YES o SUPPORTED (si no aparece, falta instalar el paquete).
SHOW ENGINES;

-- Checamos el detalle técnico del plugin recién cargado (versión y estado ACTIVE):
SELECT
  PLUGIN_NAME,
  PLUGIN_VERSION,
  PLUGIN_STATUS,
  PLUGIN_TYPE,
  PLUGIN_LIBRARY
FROM information_schema.PLUGINS
WHERE PLUGIN_NAME LIKE 'SPIDER%';

-- Consultamos dos ajustes clave de SPIDER:
--   * spider_support_xa       -> si soporta transacciones distribuidas.
--   * spider_same_server_link -> si permite conectarse a su propia instancia.
SHOW VARIABLES LIKE 'spider_support_xa';
SHOW VARIABLES LIKE 'spider_same_server_link';

-- ¿Por qué activamos `spider_same_server_link = 1`?
--   En pruebas locales (un solo servidor o contenedor en 127.0.0.1), el
--   coordinador y los 7 nodos viven dentro del mismo MariaDB. Por defecto
--   SPIDER bloquea conectarse a sí mismo para evitar bucles infinitos; con
--   esto le decimos "tranquilo, sí te doy permiso de enlazarte a ti mismo".
SET GLOBAL spider_same_server_link = 1;


-- ----------------------------------------------------------------------------
-- PASO 2: Crear los "cuartos" (las 8 bases de datos del sistema)
-- ----------------------------------------------------------------------------
-- ¿Por qué crear 8 bases de datos en vez de una sola?
--   Cada base representa un nodo independiente con una responsabilidad clara.
--   Así, aunque en local estén en la misma computadora, la arquitectura ya
--   trabaja separada y mañana puedes mover cualquiera a otro servidor físico.
--   Todas usan `utf8mb4` para guardar bien acentos, eñes y hasta emojis.
CREATE DATABASE IF NOT EXISTS karta_coord
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE DATABASE IF NOT EXISTS karta_node_auth
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE DATABASE IF NOT EXISTS karta_node_profile
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE DATABASE IF NOT EXISTS karta_node_tijuana
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE DATABASE IF NOT EXISTS karta_node_rosarito
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE DATABASE IF NOT EXISTS karta_node_events_discovery
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE DATABASE IF NOT EXISTS karta_node_events_conversion
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE DATABASE IF NOT EXISTS karta_node_replica
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;


-- ----------------------------------------------------------------------------
-- PASO 3: Crear el usuario interno con el que SPIDER entra a cada nodo
-- ----------------------------------------------------------------------------
-- ¿Por qué necesitamos este usuario?
--   Cuando tu app hace una consulta en `karta_coord`, SPIDER abre por debajo
--   una conexión de red hacia el nodo que tiene los datos. Para que el nodo lo
--   deje pasar, SPIDER necesita un usuario y contraseña propios (`karta_spider`).
--   Creamos las 3 variantes (`127.0.0.1`, `localhost` y `%`) para que funcione
--   tanto en local como desde contenedores Docker.
--   (En producción real, cambia esta contraseña y restringe el host a tu red
--   privada, por ejemplo `'10.10.0.%'`).
CREATE USER IF NOT EXISTS 'karta_spider'@'127.0.0.1'
  IDENTIFIED BY 'KartaSpider#2026';

CREATE USER IF NOT EXISTS 'karta_spider'@'localhost'
  IDENTIFIED BY 'KartaSpider#2026';

CREATE USER IF NOT EXISTS 'karta_spider'@'%'
  IDENTIFIED BY 'KartaSpider#2026';

-- Le damos a `karta_spider` solo los permisos necesarios para leer, guardar,
-- editar y borrar datos en los 6 nodos operativos (sin darle poder de root):
GRANT SELECT, INSERT, UPDATE, DELETE, INDEX, ALTER, CREATE TEMPORARY TABLES
  ON karta_node_auth.* TO 'karta_spider'@'127.0.0.1', 'karta_spider'@'localhost', 'karta_spider'@'%';

GRANT SELECT, INSERT, UPDATE, DELETE, INDEX, ALTER, CREATE TEMPORARY TABLES
  ON karta_node_profile.* TO 'karta_spider'@'127.0.0.1', 'karta_spider'@'localhost', 'karta_spider'@'%';

GRANT SELECT, INSERT, UPDATE, DELETE, INDEX, ALTER, CREATE TEMPORARY TABLES
  ON karta_node_tijuana.* TO 'karta_spider'@'127.0.0.1', 'karta_spider'@'localhost', 'karta_spider'@'%';

GRANT SELECT, INSERT, UPDATE, DELETE, INDEX, ALTER, CREATE TEMPORARY TABLES
  ON karta_node_rosarito.* TO 'karta_spider'@'127.0.0.1', 'karta_spider'@'localhost', 'karta_spider'@'%';

GRANT SELECT, INSERT, UPDATE, DELETE, INDEX, ALTER, CREATE TEMPORARY TABLES
  ON karta_node_events_discovery.* TO 'karta_spider'@'127.0.0.1', 'karta_spider'@'localhost', 'karta_spider'@'%';

GRANT SELECT, INSERT, UPDATE, DELETE, INDEX, ALTER, CREATE TEMPORARY TABLES
  ON karta_node_events_conversion.* TO 'karta_spider'@'127.0.0.1', 'karta_spider'@'localhost', 'karta_spider'@'%';

-- Ojo aquí: en la réplica del catálogo solo le damos permiso de LECTURA (SELECT).
-- Así nos aseguramos de que el puente SPIDER nunca modifique la réplica por error:
GRANT SELECT
  ON karta_node_replica.* TO 'karta_spider'@'127.0.0.1', 'karta_spider'@'localhost', 'karta_spider'@'%';

-- Le avisamos a MariaDB que recargue los permisos para que apliquen de inmediato:
FLUSH PRIVILEGES;


-- ----------------------------------------------------------------------------
-- PASO 4: Guardar la "libreta de direcciones" de los 7 nodos (CREATE SERVER)
-- ----------------------------------------------------------------------------
-- ¿Para qué sirve `CREATE SERVER` y cómo trabaja?
--   Piensa en esto como guardar contactos en tu celular. En lugar de repetir
--   la IP, puerto, base de datos, usuario y contraseña en cada tabla SPIDER,
--   aquí le ponemos un apodo corto a cada nodo (ej. `srv_loc_tijuana`).
--   Después, en los scripts 02 y 03, las tablas solo dicen "conéctate con
--   srv_loc_tijuana".
--
--   Ventaja enorme: si mañana mueves un nodo a otro servidor o contenedor
--   distinto, solo cambias aquí su `HOST` y `PORT` (ej. `'10.10.0.11'`, 3307)
--   y todas tus tablas siguen trabajando igual sin tocarles nada.

-- 4.1 Contacto para el nodo de credenciales y roles de usuarios:
DROP SERVER IF EXISTS srv_users_auth;
CREATE SERVER srv_users_auth
  FOREIGN DATA WRAPPER mysql
  OPTIONS (
    HOST '127.0.0.1',
    DATABASE 'karta_node_auth',
    USER 'karta_spider',
    PASSWORD 'KartaSpider#2026',
    PORT 3306
  );

-- 4.2 Contacto para el nodo de perfil y presupuesto de usuarios:
DROP SERVER IF EXISTS srv_users_profile;
CREATE SERVER srv_users_profile
  FOREIGN DATA WRAPPER mysql
  OPTIONS (
    HOST '127.0.0.1',
    DATABASE 'karta_node_profile',
    USER 'karta_spider',
    PASSWORD 'KartaSpider#2026',
    PORT 3306
  );

-- 4.3 Contacto para el nodo de ubicaciones de Tijuana (`region_key = 'TIJUANA'`):
DROP SERVER IF EXISTS srv_loc_tijuana;
CREATE SERVER srv_loc_tijuana
  FOREIGN DATA WRAPPER mysql
  OPTIONS (
    HOST '127.0.0.1',
    DATABASE 'karta_node_tijuana',
    USER 'karta_spider',
    PASSWORD 'KartaSpider#2026',
    PORT 3306
  );

-- 4.4 Contacto para el nodo de ubicaciones de Rosarito, Ensenada y otras zonas:
DROP SERVER IF EXISTS srv_loc_rosarito;
CREATE SERVER srv_loc_rosarito
  FOREIGN DATA WRAPPER mysql
  OPTIONS (
    HOST '127.0.0.1',
    DATABASE 'karta_node_rosarito',
    USER 'karta_spider',
    PASSWORD 'KartaSpider#2026',
    PORT 3306
  );

-- 4.5 Contacto para el nodo de eventos de descubrimiento (view_pin, view_menu):
DROP SERVER IF EXISTS srv_events_discovery;
CREATE SERVER srv_events_discovery
  FOREIGN DATA WRAPPER mysql
  OPTIONS (
    HOST '127.0.0.1',
    DATABASE 'karta_node_events_discovery',
    USER 'karta_spider',
    PASSWORD 'KartaSpider#2026',
    PORT 3306
  );

-- 4.6 Contacto para el nodo de eventos de conversión (click_navigation, save):
DROP SERVER IF EXISTS srv_events_conversion;
CREATE SERVER srv_events_conversion
  FOREIGN DATA WRAPPER mysql
  OPTIONS (
    HOST '127.0.0.1',
    DATABASE 'karta_node_events_conversion',
    USER 'karta_spider',
    PASSWORD 'KartaSpider#2026',
    PORT 3306
  );

-- 4.7 Contacto para la réplica de solo lectura del catálogo gastronómico:
DROP SERVER IF EXISTS srv_catalog_replica;
CREATE SERVER srv_catalog_replica
  FOREIGN DATA WRAPPER mysql
  OPTIONS (
    HOST '127.0.0.1',
    DATABASE 'karta_node_replica',
    USER 'karta_spider',
    PASSWORD 'KartaSpider#2026',
    PORT 3306
  );


-- ----------------------------------------------------------------------------
-- PASO 5: Confirmar que los 7 nodos quedaron bien registrados
-- ----------------------------------------------------------------------------
-- Esta consulta lee la agenda interna de MariaDB (`mysql.servers`).
-- Si te devuelve exactamente 7 filas con sus nombres, bases y puertos bien
-- puestos, ya estás listo para pasar al Script 02.
SELECT
  Server_name,
  Host,
  Db,
  Username,
  Port,
  Wrapper
FROM mysql.servers
WHERE Server_name IN (
  'srv_users_auth',
  'srv_users_profile',
  'srv_loc_tijuana',
  'srv_loc_rosarito',
  'srv_events_discovery',
  'srv_events_conversion',
  'srv_catalog_replica'
)
ORDER BY Server_name;
