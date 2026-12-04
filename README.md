# Karta Web Full-Stack (`karta_topicos`)

**Karta** es una plataforma web full-stack de descubrimiento gastronómico y gestión de restaurantes para Baja California, construida sobre **Next.js 15 (App Router)**, **React 19**, **TypeScript estricto** (cero `any` / `unknown`), **Radix Themes**, **Tailwind CSS v4**, **TanStack Query**, **Mapbox GL JS** con estética minimalista y una arquitectura de base de datos distribuida en **MariaDB 11 con motor SPIDER (`ha_spider.so`)**.

> **Documentación de Frontend y UI:** Consulta los detalles de componentes, hooks, estado, mapa y flujos por rol en [docs/FRONTEND_ARCHITECTURE.md](./docs/FRONTEND_ARCHITECTURE.md).

---

## 1. Topología Distribuida (MariaDB 11 + Motor SPIDER)

La aplicación se conecta **exclusivamente** al esquema coordinador `karta_coord`. El motor de almacenamiento **SPIDER** enruta de forma transparente las consultas hacia **7 nodos** registrados en `mysql.servers` (2 fragmentos verticales, 4 shards horizontales y 1 réplica de lectura).

### Resumen del Coordinador y los 7 Nodos

| Esquema / Nodo | Servidor Lógico (`mysql.servers`) | Tipo de Distribución | Tablas Alojadas |
| :--- | :--- | :--- | :--- |
| **`karta_coord`** | *(Coordinador Único / Primario)* | Catálogo Maestro + Proxy SPIDER + Auditoría | **Catálogo InnoDB:** `cuisines`, `dietary_tags`, `restaurants`, `business_hours`, `menu_categories`, `dishes`, `restaurant_cuisines`, `dish_dietary_tags`<br>**Operativas y Gobernanza:** `user_favorites_places`, `user_favorites_dishes`, `restaurant_audit_notices`, `audit_logs`, `ddl_config_audit`, `backup_checkpoints`<br>**Proxy/Particionadas SPIDER:** `users_auth_spider`, `users_profile_spider`, `locations`, `analytics_events`, `*_replica_spider`<br>**Vista:** `v_users_unified` |
| **`karta_node_auth`** | `srv_users_auth` | Fragmentación Vertical (Nodo 1) | `users_auth` (credenciales, `email`, `password_hash`, `role`) |
| **`karta_node_profile`** | `srv_users_profile` | Fragmentación Vertical (Nodo 2) | `users_profile` (`full_name`, `preferred_budget`, `avatar_initials`) |
| **`karta_node_tijuana`** | `srv_loc_tijuana` | Fragmentación Horizontal — `p_tijuana` (`'TIJUANA'`) | `locations` (restaurantes de Tijuana) |
| **`karta_node_rosarito`** | `srv_loc_rosarito` | Fragmentación Horizontal — `p_rosarito_costa` (`'ROSARITO'`, `'ENSENADA'`, `'OTROS'`) | `locations` (restaurantes de Rosarito, Ensenada y costa) |
| **`karta_node_events_discovery`** | `srv_events_discovery` | Fragmentación Horizontal — `p_discovery` (`'view_pin'`, `'view_menu'`) | `analytics_events` (impresiones en mapa y vistas de menú) |
| **`karta_node_events_conversion`** | `srv_events_conversion` | Fragmentación Horizontal — `p_conversion` (`'click_navigation'`, `'save'`) | `analytics_events` (clics de navegación y guardados) |
| **`karta_node_replica`** | `srv_catalog_replica` | Réplica de Lectura (Binlog / GTID, usuario `repl_karta`) | Espejo de solo lectura: `cuisines`, `dietary_tags`, `restaurants`, `business_hours`, `menu_categories`, `dishes`, `restaurant_cuisines`, `dish_dietary_tags` |

### Diagrama de Arquitectura Distribuida

```mermaid
flowchart LR
    APP["Next.js 15 App Router (Backend API)"] -->|"Conexión única mysql2"| COORD["karta_coord (Coordinador SPIDER + Catálogo Maestro)"]

    subgraph VERT["Fragmentación Vertical (users)"]
        AUTH["karta_node_auth (srv_users_auth · users_auth)"]
        PROF["karta_node_profile (srv_users_profile · users_profile)"]
    end

    subgraph HLOC["Fragmentación Horizontal (locations · region_key)"]
        TJ["karta_node_tijuana (srv_loc_tijuana · p_tijuana: TIJUANA)"]
        ROS["karta_node_rosarito (srv_loc_rosarito · p_rosarito_costa: ROSARITO/ENSENADA/OTROS)"]
    end

    subgraph HEVT["Fragmentación Horizontal (analytics_events · event_type)"]
        DISC["karta_node_events_discovery (srv_events_discovery · view_pin, view_menu)"]
        CONV["karta_node_events_conversion (srv_events_conversion · click_navigation, save)"]
    end

    subgraph REPL["Réplica de Lectura (Catálogo Gastronómico)"]
        RREP["karta_node_replica (srv_catalog_replica · Read-Only)"]
    end

    COORD -->|"users_auth_spider"| AUTH
    COORD -->|"users_profile_spider"| PROF
    COORD -->|"locations (LIST COLUMNS region_key)"| TJ
    COORD -->|"locations (LIST COLUMNS region_key)"| ROS
    COORD -->|"analytics_events (LIST COLUMNS event_type)"| DISC
    COORD -->|"analytics_events (LIST COLUMNS event_type)"| CONV
    COORD -->|"Binlog/GTID (repl_karta) + *_replica_spider"| RREP
```

### Estrategias de Distribución Implementadas

- **Fragmentación Vertical (`users`):** Divide los datos sensibles de autenticación (`karta_coord.users_auth_spider` → `srv_users_auth`) de los atributos de perfil de alta lectura (`karta_coord.users_profile_spider` → `srv_users_profile`). Ambos fragmentos se reconstruyen de forma transparente mediante la vista **`karta_coord.v_users_unified`**.
- **Fragmentación Horizontal (`locations` y `analytics_events`):**
  - `karta_coord.locations` utiliza `PARTITION BY LIST COLUMNS (region_key)` con PK compuesta `(restaurant_id, region_key)`: la partición `p_tijuana` (`'TIJUANA'`) escribe en `srv_loc_tijuana` y `p_rosarito_costa` (`'ROSARITO'`, `'ENSENADA'`, `'OTROS'`) escribe en `srv_loc_rosarito`.
  - `karta_coord.analytics_events` utiliza `PARTITION BY LIST COLUMNS (event_type)` con PK compuesta `(id, event_type)`: la partición `p_discovery` (`'view_pin'`, `'view_menu'`) escribe en `srv_events_discovery` y `p_conversion` (`'click_navigation'`, `'save'`) escribe en `srv_events_conversion`.
- **Réplica de Lectura (`*_replica_spider`):** Las 8 tablas espejo del catálogo (`cuisines_replica_spider`, `dietary_tags_replica_spider`, `restaurants_replica_spider`, `business_hours_replica_spider`, `menu_categories_replica_spider`, `dishes_replica_spider`, `restaurant_cuisines_replica_spider`, `dish_dietary_tags_replica_spider`) apuntan a `srv_catalog_replica` (`karta_node_replica`) para descargar lecturas de alto tráfico sin saturar el primario.

---

## 2. Despliegue Rápido en Docker (Copy-Paste)

> **Prerrequisito:** Tener Docker Desktop / Docker Engine en ejecución y ubicarse dentro de la carpeta `karta_topicos`.

### Paso a Paso

#### Paso 1: Levantar el contenedor oficial `mariadb:11` en el puerto `3307`

```bash
docker run -d \
  --name karta-mariadb-spider \
  -p 3307:3306 \
  -e MARIADB_ROOT_PASSWORD=Macaco (En mi caso)\
  mariadb:11 \
  --character-set-server=utf8mb4 \
  --collation-server=utf8mb4_unicode_ci
```

Espera ~10 segundos a que MariaDB termine su inicialización (puedes verificar con `docker exec karta-mariadb-spider healthcheck.sh --connect --innodb_initialized` o `docker logs karta-mariadb-spider`).

#### Paso 2: Instalar el paquete `mariadb-plugin-spider` dentro del contenedor

```bash
docker exec karta-mariadb-spider bash -c "apt-get update && apt-get install -y mariadb-plugin-spider"
```

#### Paso 3: Inyectar los 4 scripts SQL en orden estricto (`utf8mb4`)

**En PowerShell (Windows):**

```powershell
$scripts = @(
  "sql/01_spider_plugin_servers.sql",
  "sql/02_vertical_horizontal_frag.sql",
  "sql/03_replication_setup.sql",
  "sql/04_security_audit_backup.sql"
)

foreach ($script in $scripts) {
  Write-Host "Ejecutando $script..." -ForegroundColor Cyan
  Get-Content -Raw -Encoding UTF8 $script | docker exec -i karta-mariadb-spider mariadb -uroot -pMacaco --default-character-set=utf8mb4
}
```

**En Bash (Linux / macOS / Git Bash):**

```bash
for script in \
  sql/01_spider_plugin_servers.sql \
  sql/02_vertical_horizontal_frag.sql \
  sql/03_replication_setup.sql \
  sql/04_security_audit_backup.sql; do
  echo "Ejecutando $script..."
  docker exec -i karta-mariadb-spider mariadb -uroot -pMacaco --default-character-set=utf8mb4 < "$script"
done
```

#### Paso 4: Verificar salud del clúster y usuarios iniciales

```bash
docker exec -i karta-mariadb-spider mariadb -uroot -pMacaco --default-character-set=utf8mb4 -e "
  CALL karta_coord.sp_verify_cluster_integrity();
  SELECT checkpoint_label, total_users_auth, total_users_profile, total_restaurants, integrity_status
  FROM karta_coord.backup_checkpoints
  ORDER BY id DESC LIMIT 1;
  SELECT id, full_name, email, role
  FROM karta_coord.v_users_unified
  ORDER BY role;
"
```

**Resultado esperado:**
- `sp_verify_cluster_integrity()`: los 7 checks de huérfanos y drift en `0` anomalías (`status = OK`).
- `backup_checkpoints`: `integrity_status = HEALTHY`, `total_users_auth = 3`, `total_users_profile = 3`, `total_restaurants = 0`.
- `v_users_unified`: 3 usuarios semilla (`admin@karta.app`, `ava@karta.app`, `owner@karta.app`).

---

### Comando Combinado Todo-en-Uno

<details>
<summary><strong>PowerShell (Windows) — Levantar, instalar SPIDER, migrar y verificar</strong></summary>

```powershell
docker run -d --name karta-mariadb-spider -p 3307:3306 -e MARIADB_ROOT_PASSWORD=Macaco mariadb:11 --character-set-server=utf8mb4 --collation-server=utf8mb4_unicode_ci
Start-Sleep -Seconds 12
docker exec karta-mariadb-spider bash -c "apt-get update && apt-get install -y mariadb-plugin-spider"
foreach ($s in @("sql/01_spider_plugin_servers.sql","sql/02_vertical_horizontal_frag.sql","sql/03_replication_setup.sql","sql/04_security_audit_backup.sql")) {
  Get-Content -Raw -Encoding UTF8 $s | docker exec -i karta-mariadb-spider mariadb -uroot -pMacaco --default-character-set=utf8mb4
}
docker exec -i karta-mariadb-spider mariadb -uroot -pMacaco --default-character-set=utf8mb4 -e "CALL karta_coord.sp_verify_cluster_integrity(); SELECT checkpoint_label, total_users_auth, total_users_profile, total_restaurants, integrity_status FROM karta_coord.backup_checkpoints ORDER BY id DESC LIMIT 1; SELECT id, full_name, email, role FROM karta_coord.v_users_unified ORDER BY role;"
```

</details>

<details>
<summary><strong>Bash (Linux / macOS) — Levantar, instalar SPIDER, migrar y verificar</strong></summary>

```bash
docker run -d --name karta-mariadb-spider -p 3307:3306 -e MARIADB_ROOT_PASSWORD=Macaco mariadb:11 --character-set-server=utf8mb4 --collation-server=utf8mb4_unicode_ci \
  && sleep 12 \
  && docker exec karta-mariadb-spider bash -c "apt-get update && apt-get install -y mariadb-plugin-spider" \
  && docker exec -i karta-mariadb-spider mariadb -uroot -pMacaco --default-character-set=utf8mb4 < sql/01_spider_plugin_servers.sql \
  && docker exec -i karta-mariadb-spider mariadb -uroot -pMacaco --default-character-set=utf8mb4 < sql/02_vertical_horizontal_frag.sql \
  && docker exec -i karta-mariadb-spider mariadb -uroot -pMacaco --default-character-set=utf8mb4 < sql/03_replication_setup.sql \
  && docker exec -i karta-mariadb-spider mariadb -uroot -pMacaco --default-character-set=utf8mb4 < sql/04_security_audit_backup.sql \
  && docker exec -i karta-mariadb-spider mariadb -uroot -pMacaco --default-character-set=utf8mb4 -e "CALL karta_coord.sp_verify_cluster_integrity(); SELECT checkpoint_label, total_users_auth, total_users_profile, total_restaurants, integrity_status FROM karta_coord.backup_checkpoints ORDER BY id DESC LIMIT 1; SELECT id, full_name, email, role FROM karta_coord.v_users_unified ORDER BY role;"
```

</details>

---

## 3. Conexión del Backend (`pnpm`) y Reglas Críticas de Desarrollo

### Variables de Entorno (`.env.local`)

Crea el archivo `karta_topicos/.env.local` (puedes tomar como base `.env.example`):

```env
# Conexión principal única al Coordinador MariaDB 11 con motor SPIDER
DATABASE_URL="mysql://root:Macaco@127.0.0.1:3307/karta_coord"

# Secreto para firmar la cookie de sesión HTTP-only
SESSION_SECRET="karta-topicos-dev-session-secret-change-in-production"

# Referencia desglosada de conexión (para clientes SQL como DBeaver / scripts CLI)
DB_HOST=127.0.0.1
DB_PORT=3307
DB_USER=root
DB_PASSWORD=Macaco
DB_NAME=karta_coord
```

### Instalación y Comandos con `pnpm`

```bash
pnpm install      # Instala dependencias del proyecto
pnpm dev          # Inicia el servidor de desarrollo en http://localhost:3000
pnpm typecheck    # Valida TypeScript estricto (tsc --noEmit)
pnpm lint         # Ejecuta ESLint (next lint)
pnpm build        # Compila el build de producción
```

### Reglas Críticas de Desarrollo con SPIDER

1. **Conectar EXCLUSIVAMENTE a `karta_coord`:** Nunca abras conexiones ni ejecutes queries directos contra los esquemas `karta_node_*`. Todo el tráfico del backend debe entrar por `karta_coord` para que SPIDER resuelva el enrutamiento y las tablas proxy.
2. **Escritura vertical de usuarios en 2 pasos dentro de una misma transacción:** Al registrar o crear un usuario, inserta **primero** en `karta_coord.users_auth_spider` y **después** en `karta_coord.users_profile_spider` dentro de la misma transacción (el trigger `trg_users_profile_check_auth` rechaza perfiles sin fila previa en `users_auth`). Para lecturas, consulta siempre **`karta_coord.v_users_unified`**.
3. **Incluir siempre `region_key` en `locations`:** Toda inserción y consulta en `karta_coord.locations` debe enviar `region_key` (`'TIJUANA' | 'ROSARITO' | 'ENSENADA' | 'OTROS'`) e incluirlo en el filtro `WHERE` para activar *partition pruning* en SPIDER y evitar escaneos cross-shard innecesarios.
4. **Propagar el contexto del actor antes de mutaciones autenticadas:** Antes de ejecutar `INSERT`, `UPDATE` o `DELETE` en tablas auditadas, establece las variables de sesión en la **misma conexión** del pool:
   ```sql
   SET @karta_actor_id = '<uuid>', @karta_actor_role = '<explorer|owner|admin>';
   ```
   Así los triggers DML registran correctamente al responsable en `karta_coord.audit_logs`.

### Credenciales de los 3 Usuarios Iniciales

| Nombre | Correo | Rol | Contraseña | UUID |
| :--- | :--- | :--- | :--- | :--- |
| **Ava Morales** (`AM`) | `ava@karta.app` | `explorer` | `karta1234` | `aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1` |
| **Carlos Mendoza** (`CM`) | `owner@karta.app` | `owner` | `karta1234` | `bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb2` |
| **Admin Karta** (`AK`) | `admin@karta.app` | `admin` | `karta1234` | `cccccccc-cccc-cccc-cccc-ccccccccccc3` |

---

## 4. Plantilla Rápida de Coordenadas para Registrar Restaurantes

La base de datos arranca limpia con **`0` restaurantes** (solo catálogos de cocinas, etiquetas dietéticas y los 3 usuarios iniciales) para que puedas probar de extremo a extremo el wizard de alta, la auditoría de aprobación y el enrutamiento horizontal en SPIDER.

Copia y pega cualquiera de estas **4 ubicaciones reales en Baja California** al registrar restaurantes desde la cuenta `owner@karta.app`:

| # | Restaurante | `region_key` / Nodo SPIDER | Dirección (`address_line`) | Colonia | CP | Ciudad | Estado | Latitud | Longitud |
| :-: | :--- | :--- | :--- | :--- | :-: | :--- | :--- | :---: | :---: |
| 1 | **Tacos El Franc — Zona Río** | `TIJUANA` → `srv_loc_tijuana` | `Blvd. General Rodolfo Sanchez Taboada 9257` | `Zona Rio` | `22010` | `Tijuana` | `Baja California` | `32.5236` | `-117.0185` |
| 2 | **Cacho Green & Coffee** | `TIJUANA` → `srv_loc_tijuana` | `Av. Brasil 8920` | `Col. Cacho` | `22040` | `Tijuana` | `Baja California` | `32.5174` | `-117.0312` |
| 3 | **Mariscos Puerto Nuevo — Popotla** | `ROSARITO` → `srv_loc_rosarito` | `Carr. Libre Tijuana-Ensenada Km 33` | `Popotla` | `22710` | `Playas de Rosarito` | `Baja California` | `32.2889` | `-117.0321` |
| 4 | **Pasta & Brasa Rosarito** | `ROSARITO` → `srv_loc_rosarito` | `Blvd. Benito Juarez 2450` | `Centro` | `22700` | `Playas de Rosarito` | `Baja California` | `32.3642` | `-117.0587` |

Después de dar de alta restaurantes en ambas regiones, puedes comprobar la distribución física por shard con:

```sql
SELECT 'karta_node_tijuana.locations'  AS shard, COUNT(*) AS filas FROM karta_node_tijuana.locations
UNION ALL
SELECT 'karta_node_rosarito.locations' AS shard, COUNT(*) AS filas FROM karta_node_rosarito.locations;
```

---

## 5. Gobernanza, Seguridad y Auditoría

El script `sql/04_security_audit_backup.sql` habilita controles completos de integridad, trazabilidad, control de acceso y recuperación ante desastres:

### Auditoría DML (`audit_logs`) y Triggers

- **Tabla `karta_coord.audit_logs`:** Registra `actor_id`, `actor_role`, `action_type` (`INSERT`, `UPDATE`, `DELETE`, `LOGIN`, `REGISTER`, `ROLE_SWITCH`, `DDL_CONFIG`), `table_name`, `record_id`, `summary` y snapshots JSON `old_data` / `new_data`.
- **Triggers DML (`AFTER INSERT / UPDATE / DELETE`):** Activos sobre `karta_node_auth.users_auth` (excluyendo siempre `password_hash`), `karta_coord.restaurants`, `karta_coord.dishes` y `karta_coord.restaurant_audit_notices`.
- **Integridad Referencial Cross-Shard (`BEFORE INSERT`):** Los triggers `trg_locations_check_restaurant`, `trg_analytics_check_restaurant` y `trg_users_profile_check_auth` impiden violaciones de shard y registros huérfanos donde InnoDB no soporta llaves foráneas remotas.

### Auditoría de DDL y Configuración (`ddl_config_audit`)

- **Tabla `karta_coord.ddl_config_audit`** y procedimiento **`karta_coord.sp_log_ddl_config_change(categoria, objeto, resumen, valor_anterior, valor_nuevo)`**: documentan cambios de tipo `DDL`, `CONFIG`, `SECURITY` y `REPLICATION`, replicando el evento en `audit_logs`.
- Opcionalmente soporta la activación del plugin nativo `server_audit.so` de MariaDB (plantilla incluida en `sql/04_security_audit_backup.sql`).

### Roles RBAC de Base de Datos (Menor Privilegio)

| Rol DB | Alcance de Privilegios |
| :--- | :--- |
| **`karta_explorer_ro`** | `SELECT` en catálogo maestro, `locations` y tablas proxy `*_replica_spider`; `SELECT/INSERT/DELETE` en `user_favorites_places` y `user_favorites_dishes`; `INSERT` en `analytics_events`. |
| **`karta_owner_rw`** | Hereda `karta_explorer_ro` + `INSERT/UPDATE/DELETE` sobre `restaurants`, `business_hours`, `menu_categories`, `dishes`, `restaurant_cuisines`, `dish_dietary_tags` y `locations`; `SELECT` en `analytics_events` y `restaurant_audit_notices`. |
| **`karta_admin_all`** | `ALL PRIVILEGES` en `karta_coord.*`, `SELECT/UPDATE` en `karta_node_auth.*` y `karta_node_profile.*`, y `SELECT` de inspección en todos los shards horizontales y la réplica. |

### Checkpoints, Respaldo Offline (`mysqldump`) y Recuperación PITR (`mysqlbinlog`)

- **Verificación de consistencia y checkpoints:**
  ```sql
  -- Verificar huérfanos en fragmentos verticales/horizontales y drift de réplica:
  CALL karta_coord.sp_verify_cluster_integrity();

  -- Crear un checkpoint antes o después de respaldos/mantenimiento:
  CALL karta_coord.sp_create_recovery_checkpoint('pre-release-backup', 'Snapshot previo a despliegue');
  ```
- **Respaldo offline consistente:** Se ejecuta con `mysqldump --single-transaction --routines --triggers --events --master-data=2` respaldando `mysql.servers`, los 7 esquemas `karta_node_*` y el coordinador `karta_coord`, sellando los archivos con `sha256sum`.
- **Recuperación ante indisponibilidad prolongada (PITR):**
  1. Validar `SHA256SUMS`.
  2. Reinstalar SPIDER (`sql/01_spider_plugin_servers.sql`) y restaurar `mysql.servers`.
  3. Restaurar primero los 7 nodos `karta_node_*` y posteriormente `karta_coord`.
  4. Reproducir logs binarios hasta el instante previo al incidente con `mysqlbinlog --start-position=<POS> --stop-datetime="YYYY-MM-DD HH:MM:SS" ... | mariadb -uroot -p`.
  5. Ejecutar `CALL karta_coord.sp_verify_cluster_integrity();` y `CALL karta_coord.sp_create_recovery_checkpoint('post-pitr-recovery', 'Clúster restaurado');`.

---

## Documentación Relacionada

- **[Arquitectura Frontend, Mapa, Roles y Flujos UI (`docs/FRONTEND_ARCHITECTURE.md`)](./docs/FRONTEND_ARCHITECTURE.md)**
