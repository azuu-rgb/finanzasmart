# Tasks: Motor de movimientos (005)

**Input**: `specs/005-movimientos/` (spec.md, plan.md, data-model.md, contracts/api.md, quickstart.md).

**Organización**: fases por user story (prioridad P1/P2). TDD en la API: pruebas de integración antes de implementar cada historia (convención del proyecto).

## Phase 1: Setup

- [ ] T001 [P] Verificar entorno: Node 24, PostgreSQL 16 (`docker compose up -d --build`) y `pnpm install` en la raíz.
- [ ] T002 [P] Revisar `apps/api/src/app.module.ts` para confirmar el patrón de registro de módulos (base para añadir `MovimientosModule`).

## Phase 2: Foundational (bloquea todas las historias)

- [ ] T003 Crear `apps/api/src/modules/movimientos/movimientos.module.ts` (importa `AuthModule`; declara `MovimientosController`, `MovimientosService`, `MovimientosRepository`).
- [ ] T004 Crear `apps/api/src/modules/movimientos/infrastructure/movimientos.repository.ts` con las interfaces `MovimientoRow` y `EspacioMov`, y el método `espacioAccesible` que devuelve los permisos del usuario (`puedeCrear`, `puedeEditarPropio`, `puedeEditarTodos`, `puedeVer`) consultando `rol_permiso` con los códigos `MOVIMIENTO_CREAR`, `MOVIMIENTO_EDITAR_PROPIO`, `MOVIMIENTO_EDITAR_TODOS`, `MOVIMIENTO_VER_TODOS`.
- [ ] T005 Crear `apps/api/src/modules/movimientos/application/dto.ts` con `CrearMovimientoDto`, `MovimientosQueryDto` y `ActualizarMovimientoDto` (class-validator: `monto` numérico > 0; `tipo` en `INGRESO|GASTO`; `espacioId`/`categoriaId`/`cuentaId` UUID; fechas `YYYY-MM-DD`; `pagina`/`limite` enteros).
- [ ] T006 Registrar `MovimientosModule` en `apps/api/src/app.module.ts`.

## Phase 3: User Story 1 — [P2-01] Registrar un gasto (Priority: P1) 🎯 MVP

**Goal**: registrar un gasto con monto, categoría, cuenta y fecha, descontando el saldo de la cuenta.

**Independent Test**: `POST /movimientos` tipo GASTO → 201 con saldo descontado; sin categoría → error.

- [ ] T007 [P] [US1] Escribir pruebas de integración de gasto en `apps/api/test/integration/movimientos.spec.ts` (gasto exitoso descuenta saldo; categoría faltante; monto 0/negativo; categoría de INGRESO con tipo GASTO; sin permiso).
- [ ] T008 [US1] Implementar `crear` (rama GASTO) en `apps/api/src/modules/movimientos/application/movimientos.service.ts`: validar monto, categoría de tipo GASTO y cuenta origen; ejecutar dentro de `db.tx(fn, usuarioId)`.
- [ ] T009 [US1] Implementar `insertarMovimiento` (INSERT en `movimiento` para GASTO con `cuenta_origen_id`) en `apps/api/src/modules/movimientos/infrastructure/movimientos.repository.ts`.
- [ ] T010 [US1] Implementar `POST /movimientos` en `apps/api/src/modules/movimientos/presentation/movimientos.controller.ts`.
- [ ] T011 [US1] Implementar `presentarMovimiento` y devolver `saldoCuenta` (desde `v_saldo_cuenta`) en la respuesta.

## Phase 4: User Story 2 — [P2-02] Registrar un ingreso (Priority: P1)

**Goal**: registrar un ingreso que suma al saldo de la cuenta destino.

**Independent Test**: `POST /movimientos` tipo INGRESO → 201 con saldo incrementado; monto 0 → error.

- [ ] T012 [P] [US2] Añadir pruebas de ingreso en `apps/api/test/integration/movimientos.spec.ts` (ingreso exitoso suma saldo; monto 0; categoría de GASTO con tipo INGRESO).
- [ ] T013 [US2] Ampliar `crear` con la rama INGRESO en `apps/api/src/modules/movimientos/application/movimientos.service.ts` (categoría de tipo INGRESO, cuenta destino).
- [ ] T014 [US2] Ampliar `insertarMovimiento` para soportar `cuenta_destino_id` en `apps/api/src/modules/movimientos/infrastructure/movimientos.repository.ts`.

## Phase 5: User Story 3 — [P2-05] Consultar y filtrar el historial (Priority: P1)

**Goal**: listar movimientos con filtros por fecha, categoría, cuenta o tipo, paginados y ordenados.

**Independent Test**: `GET /movimientos` con filtros → items paginados; filtro sin resultados → `items: []`.

- [ ] T015 [P] [US3] Añadir pruebas de historial en `apps/api/test/integration/movimientos.spec.ts` (filtro por categoría/tipo/rango; paginación; sin resultados).
- [ ] T016 [US3] Implementar `listar` en `apps/api/src/modules/movimientos/application/movimientos.service.ts` (verificar acceso, validar rango de fechas, resolver `pagina`/`limite`).
- [ ] T017 [US3] Implementar `listar` (SELECT con filtros + COUNT de total, orden `fecha_operacion DESC, id DESC`) en `apps/api/src/modules/movimientos/infrastructure/movimientos.repository.ts`.
- [ ] T018 [US3] Implementar `GET /movimientos` en `apps/api/src/modules/movimientos/presentation/movimientos.controller.ts`.

## Phase 6: User Story 4 — [P2-03] Editar un movimiento (Priority: P2)

**Goal**: corregir datos de un movimiento con control de concurrencia por versión.

**Independent Test**: `PATCH /movimientos/{id}` con versión correcta → 200 y versión +1; versión desactualizada → 409.

- [ ] T019 [P] [US4] Añadir pruebas de edición en `apps/api/test/integration/movimientos.spec.ts` (editar monto; conflicto de versión → 409; editar movimiento ajeno según permiso).
- [ ] T020 [US4] Implementar `actualizar` en `apps/api/src/modules/movimientos/application/movimientos.service.ts` (permiso propios/todos, validar campos, comparar `version`, lanzar `CONFLICTO_VERSION` si difiere).
- [ ] T021 [US4] Implementar `actualizar` (UPDATE con `WHERE id = $1 AND version = $2`; si no afecta filas → conflicto) en `apps/api/src/modules/movimientos/infrastructure/movimientos.repository.ts`.
- [ ] T022 [US4] Implementar `PATCH /movimientos/{id}` en `apps/api/src/modules/movimientos/presentation/movimientos.controller.ts`.

## Phase 7: User Story 5 — [P2-04] Eliminar un movimiento (Priority: P2)

**Goal**: dar de baja lógica un movimiento, recalculando saldos y registrando el autor.

**Independent Test**: `DELETE /movimientos/{id}` → 200 y desaparece del historial; repetir → 409.

- [ ] T023 [P] [US5] Añadir pruebas de baja en `apps/api/test/integration/movimientos.spec.ts` (baja lógica recalcula saldo; ya eliminado → 409; permiso).
- [ ] T024 [US5] Implementar `eliminar` en `apps/api/src/modules/movimientos/application/movimientos.service.ts` (permiso, marcar `eliminado_en`/`eliminado_por` dentro de `db.tx`).
- [ ] T025 [US5] Implementar `eliminar` (UPDATE de baja lógica) en `apps/api/src/modules/movimientos/infrastructure/movimientos.repository.ts`.
- [ ] T026 [US5] Implementar `DELETE /movimientos/{id}` en `apps/api/src/modules/movimientos/presentation/movimientos.controller.ts`.

## Phase 8: Polish & Cross-Cutting Concerns

- [ ] T027 [P] Ejecutar `pnpm --filter @finanzasmart/api typecheck` y `pnpm run lint` y corregir hallazgos.
- [ ] T028 [P] Crear cliente `apps/web/src/features/movimientos/api.ts` y `validacion.ts` (schemas Zod, monto > 0).
- [ ] T029 [P] Crear `apps/web/src/features/movimientos/NuevoMovimientoPage.tsx` (alta gasto/ingreso) y `MovimientosPage.tsx` (historial con filtros), y registrarlas en `apps/web/src/app/App.tsx`.
- [ ] T030 [P] Documentar el módulo `movimientos` (endpoints y reglas) en `apps/api/README.md`.

## Dependencies & Execution Order

- **Setup (F1)** → **Foundational (F2)** → bloquea todas las historias.
- **US1 (P2-01)** y **US2 (P2-02)**: ambas dependen de F2; son independientes entre sí (comparten `POST /movimientos`, ramas por `tipo`).
- **US3 (P2-05)**: depende de F2; independiente de US1/US2 (consume datos existentes).
- **US4 (P2-03)** y **US5 (P2-04)**: dependen de US3 (necesitan localizar el movimiento).
- **Polish (F8)**: tras completar las historias deseadas.

### Parallel opportunities

- F1 y las tareas marcadas `[P]` dentro de cada fase pueden ejecutarse en paralelo.
- Una vez terminada F2, US1, US2 y US3 pueden avanzar en paralelo.
- US4 y US5 comparten el patrón de permiso/versión; pueden ir en paralelo entre sí tras US3.

## Implementation Strategy

- **MVP**: completar F2 + US1 (gasto) y validarlo de forma independiente; es el primer incremento desplegable del motor.
- **Incremental**: añadir US2 (ingreso), US3 (historial), US4 (editar) y US5 (eliminar), validando cada una de forma independiente.
- **Nota de alcance**: la generación de alertas de presupuesto (escenario "Dispara alerta" de P2-01) queda fuera de esta feature; es responsabilidad de P1-04.
