# Research: Motor de movimientos (005)

Decisiones técnicas que resuelven los puntos abiertos del Technical Context.

## R1 — Sin migración nueva

- **Decision**: usar el esquema existente (`movimiento`, `categoria`, `cuenta_financiera`, `auditoria`) de `0001_esquema_inicial.sql`. No se añade migración.
- **Rationale**: el esquema ya modela gastos/ingresos, versionado, baja lógica y auditoría.
- **Alternatives considered**: crear tablas propias → descartado (duplicaría el modelo y rompería la fuente de verdad).

## R2 — Nombre del módulo: `movimientos` (no `transactions`)

- **Decision**: carpeta `apps/api/src/modules/movimientos`, endpoint `/movimientos`.
- **Rationale**: coincide con el contrato del PDF (`/movimientos`) y con la convención en español de los módulos implementados (`metas`, `presupuestos`, `familias`).
- **Alternatives considered**: `transactions` (placeholder vacío del ADR-0003) → descartado por inconsistencia.

## R3 — Permisos por rol

- **Decision**:
  - Crear: `MOVIMIENTO_CREAR` (o dueño en espacio personal).
  - Editar/eliminar: `MOVIMIENTO_EDITAR_PROPIO` (propios) o `MOVIMIENTO_EDITAR_TODOS` (ajenos).
  - Ver historial: acceso al espacio (personal: dueño; familiar: miembro activo).
- **Rationale**: los códigos ya están sembrados en `0001` (`permiso`/`rol_permiso`: EDITOR tiene `MOVIMIENTO_CREAR` y `MOVIMIENTO_EDITAR_PROPIO`; LECTOR tiene `MOVIMIENTO_VER_TODOS`). Reutiliza el patrón `espacioAccesible` de `metas`.
- **Alternatives considered**: permisos propios → innecesario.

## R4 — Concurrencia optimista con `version`

- **Decision**: `PATCH /movimientos/{id}` exige `version`; el trigger `fn_movimiento_version` la incrementa. Si no coincide, 409.
- **Rationale**: el esquema ya lo soporta; resuelve el escenario P2-03 "Conflicto de edición".

## R5 — Baja lógica

- **Decision**: `DELETE /movimientos/{id}` setea `eliminado_en` y `eliminado_por`; nunca borra físicamente.
- **Rationale**: preserva trazabilidad y permite recalcular saldos/reportes (escenario P2-04).

## R6 — Saldo derivado, no almacenado

- **Decision**: el saldo se calcula con `v_saldo_cuenta`; no se hace `UPDATE` explícito del saldo al registrar/editar/eliminar.
- **Rationale**: evita inconsistencias; el esquema ya lo define como dato derivado.

## R7 — Auditoría automática

- **Decision**: crear/editar/eliminar dentro de `db.tx(fn, usuarioId)` para que `fn_auditar` capture el autor vía `app.usuario_id`.
- **Rationale**: mecanismo ya usado por `metas` y exigido por la tabla `auditoria` ("registra quién lo eliminó").

## R8 — Validación monetaria

- **Decision**: `monto` numérico > 0, ≤ `999999999999.99`, máx 2 decimales (igual que `metas`).
- **Rationale**: coincide con `numeric(14,2)` y las validaciones existentes.

## R9 — Fecha de operación

- **Decision**: `fechaOperacion` opcional; por defecto el día actual en `America/Mexico_City` (patrón `fechaHoyMexico` de `metas`).
- **Rationale**: consistencia de zona horaria con el resto del proyecto.

## R10 — "Dispara alerta" (escenario P2-01)

- **Decision**: fuera del alcance de 005. El punto de integración es la creación de un `GASTO`; la generación de alertas es responsabilidad de P1-04.
- **Rationale**: mantiene las features desacopladas; P1-04 consumirá los movimientos creados aquí.

## R11 — Filtros y paginación

- **Decision**: `GET /movimientos` con `categoria`, `tipo`, `cuenta`, `desde`, `hasta`, `pagina` (base 1), `limite` (default 20, máx 100). Orden `fecha_operacion DESC, id DESC`. Respuesta `{ items, total, pagina, limite }`.
- **Rationale**: índices existentes (`ix_mov_espacio_fecha`, `ix_mov_categoria_fecha`, `ix_mov_origen`, `ix_mov_destino`). El story menciona filtro por cuenta aunque el contrato del PDF lo omite; se incluye por completitud.
