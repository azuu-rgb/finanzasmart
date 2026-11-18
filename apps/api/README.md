# api
Monolito modular NestJS. Módulos de negocio en `src/modules`; endpoints de plataforma (`/healthz`, `/readyz`, `/version`, chaos) en `src/platform`. Migraciones SQL en `db/migrations` (solo expand/contract). Estrategia de despliegue: **Canary con análisis**. Ver [ADR-0003](../../docs/adr/0003-backend-nestjs.md) y [ADR-0005](../../docs/adr/0005-postgres-expand-contract.md).

## Desarrollo local

```bash
pnpm install
cp apps/api/.env.example apps/api/.env      # ajustar valores
docker run -d -p 1025:1025 -p 8025:8025 axllent/mailpit   # correos de prueba en http://localhost:8025
pnpm --filter @finanzasmart/api build
pnpm --filter @finanzasmart/api migrate     # aplica db/migrations
pnpm --filter @finanzasmart/api start:dev
```

Pruebas (requieren PostgreSQL 16; usan `TEST_DATABASE_URL` o `postgres://finanzas:finanzas@localhost:5432/finanzasmart_test`, que **se reinicia en cada corrida**):

```bash
pnpm --filter @finanzasmart/api test
```

## Módulo `auth` (HU P1-01)

| Endpoint | Descripción |
|---|---|
| `POST /auth/registro` | Datos personales + plan `INDIVIDUAL`/`FAMILIAR`; envía un código alfanumérico de 8 caracteres al correo (vigencia 10 min, 5 intentos) |
| `POST /auth/verificar` | Valida el código **una sola vez**: activa la cuenta, crea espacio personal y, según el plan, crea la familia (ADMIN + código `FAM-XXXX-XXXX` para compartir) o une al usuario con el código recibido (EDITOR). Inicia sesión |
| `POST /auth/reenviar-codigo` | Código nuevo (espera de 60 s; respuesta genérica) |
| `POST /auth/login` | Solo correo y contraseña (Argon2id). 5 fallos → bloqueo de 15 min (423) |
| `POST /auth/refresh` · `POST /auth/logout` | Rotación del refresh token (cookie httpOnly, hash en `sesion`); reutilizar uno viejo revoca todas las sesiones |
| `GET /auth/yo` | Usuario, espacios y, si es ADMIN, el código de familia (requiere `Authorization: Bearer`) |

Decisiones: el access token (JWT, 15 min) viaja en el cuerpo y vive en memoria del cliente; el refresh token solo en cookie `httpOnly`/`SameSite=Strict`. Los códigos se guardan como HMAC con pimienta del servidor (`CODE_PEPPER`), nunca en claro. Migración `0002` agrega `intentos`/`datos` a `token_seguridad` y el código de unión a `familia`.

## Módulo `presupuestos` (HU P1-03)

| Endpoint | Descripción |
|---|---|
| `GET /categorias?espacioId=<uuid>&tipo=GASTO\|INGRESO` | Consulta categorías activas de un espacio accesible |
| `GET /presupuestos?espacioId=<uuid>&periodo=YYYY-MM` | Lista presupuestos del mes (por defecto, el actual) con consumo |
| `POST /presupuestos` | Crea un presupuesto mensual para una categoría de gasto |
| `PATCH /presupuestos/:id` | Actualiza el límite, umbral o estado de un presupuesto |

El dueño administra su espacio personal. En espacios familiares solo pueden crear o modificar presupuestos los miembros cuyo rol tenga `PRESUPUESTO_GESTIONAR`. La migración `0004` y la creación de espacios siembran las categorías predeterminadas de gasto e ingreso; los cambios de presupuestos se auditan mediante el trigger de base de datos.

## Módulo `metas` (HU P1-05)

| Endpoint | Descripción |
|---|---|
| `GET /metas?espacioId=<uuid>` | Lista metas no eliminadas con aportaciones y progreso |
| `GET /metas/reportes?espacioId=<uuid>&metaId=&desde=&hasta=&estado=&limite=` | Reporte por meta con resumen, integrantes y auditoría; `estado` acepta `ACTIVAS`, `LOGRADAS` o `TODAS`, `limite` devuelve hasta 200 eventos por meta (20 por defecto) |
| `GET /metas/:id` | Consulta una meta con progreso y aportes no anulados |
| `POST /metas` | Crea una meta de ahorro con fecha límite futura |
| `PATCH /metas/:id` | Actualiza una meta activa o pausada; metas canceladas o logradas son de solo lectura |
| `POST /metas/:id/aportes` | Registra un aporte a una meta activa; al alcanzar o superar el objetivo, la marca como lograda |

Todos los miembros activos del espacio pueden consultar sus metas. En espacios familiares pueden crearlas y editarlas los roles con `META_GESTIONAR` (ADMIN y EDITOR); el dueño siempre puede gestionar su espacio personal. La auditoría se registra mediante el trigger de base de datos.

Para registrar un aporte, `POST /metas/:id/aportes` recibe `{ "monto": 2500, "fechaAporte": "2026-11-16", "nota": "Ahorro" }`; `fechaAporte` y `nota` son opcionales, y la fecha por defecto corresponde al día actual en `America/Mexico_City`. El aporte no crea ni enlaza un movimiento. `GET /metas/:id` incluye los aportes no anulados y el progreso actualizado. En ambos endpoints se aplican los permisos de lectura y gestión del espacio.

## Módulo `familias` (HU P1-07)

| Endpoint | Descripción |
|---|---|
| `POST /familias` | Crea una familia, agrega al usuario como ADMIN y crea su espacio financiero familiar |
| `GET /familias/:id` | Consulta familia y miembros activos; solo los roles con `FAMILIA_INVITAR` ven invitaciones pendientes |
| `POST /familias/:id/invitaciones` | Envía una invitación a un correo con rol EDITOR o LECTOR (10 solicitudes por minuto) |
| `POST /familias/:id/invitaciones/:invitacionId/cancelar` | Cancela una invitación pendiente |
| `GET /invitaciones/:token` | Consulta públicamente la familia, rol, estado, vencimiento y correo enmascarado (20 solicitudes por minuto) |
| `POST /invitaciones/:token/aceptar` | Acepta una invitación vigente para la cuenta asociada al correo invitado |

Crear familia e invitar requieren ser miembro activo con permiso `FAMILIA_INVITAR`; aceptar requiere iniciar sesión con el correo invitado. La invitación vence en siete días y la base almacena únicamente el hash SHA-256 del token. Los enlaces usan `WEB_BASE_URL` (por defecto `http://localhost:8080`). Si falla el envío del correo, la invitación se conserva y la respuesta incluye `correoEnviado: false`.
