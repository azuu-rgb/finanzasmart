# Implementation Plan: Motor de movimientos

**Branch**: `005-movimientos` | **Date**: 2026-11-17 | **Spec**: [spec.md](./spec.md)

**Input**: Especificación de `specs/005-movimientos/spec.md` (P2-01, P2-02, P2-05, P2-03, P2-04).

## Summary

Implementar el motor de transacciones de FinanzasSmart: registrar gastos e ingresos, consultar y filtrar el historial, y editar/eliminar movimientos. Es el cimiento del resto de Persona 2 (reportes y analítica) y de las historias pendientes de Persona 1 (alerta de presupuesto, resumen familiar, movimientos como integrante).

Enfoque técnico: un único módulo NestJS `movimientos` (capas application/infrastructure/presentation), sobre el esquema PostgreSQL ya existente (migración `0001`), sin nuevas migraciones. Saldo de cuentas derivado (vista `v_saldo_cuenta`), concurrencia optimista (`version`), baja lógica (`eliminado_en`), auditoría automática (`fn_auditar`).

## Technical Context

**Language/Version**: Node.js 24 LTS + TypeScript (strict)

**Primary Dependencies**: NestJS 11, `pg` (sin ORM), class-validator / class-transformer

**Storage**: PostgreSQL 16 (tablas ya existentes: `movimiento`, `categoria`, `cuenta_financiera`, `auditoria`)

**Testing**: Jest + Supertest (integración contra PostgreSQL real)

**Target Platform**: API web (NestJS) + SPA React (web)

**Project Type**: web-service (monorepo pnpm: `apps/api` + `apps/web`)

**Performance Goals**: historial con filtros < 2 s (índices ya existentes)

**Constraints**: montos `numeric(14,2)` > 0, máx 2 decimales; compatibilidad N/N+1 (sin cambios de esquema)

**Scale/Scope**: un espacio personal/familiar por usuario; cuentas, categorías y movimientos

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principio | Cumple | Notas |
|---|---|---|
| I. Build once, deploy many | ✅ | No cambia el pipeline; es código de aplicación |
| II. Git como fuente de verdad | ✅ | Código en `finanzasmart`; sin cambios manuales de clúster |
| III. Desplegar no es liberar | ✅ | No añade comportamiento que requiera feature flag |
| IV. Compatibilidad N/N+1 | ✅ | Sin cambios de esquema; el modelo ya existe |
| V. Observabilidad antes que funcionalidad | ⚠️ | La API hereda `healthz`/`version`; OTel a nivel repo aún no está instrumentado (no bloqueante para esta feature) |
| VI. Seguridad | ✅ | Permisos por rol (`MOVIMIENTO_*`), auditoría, sin secretos nuevos |
| VII. Documentación | ✅ | spec + plan + tasks + quickstart |

## Project Structure

### Documentation (this feature)

```text
specs/005-movimientos/
├── plan.md              # este archivo
├── research.md          # decisiones (Phase 0)
├── data-model.md        # entidades (Phase 1)
├── quickstart.md        # escenarios de validación (Phase 1)
├── contracts/
│   └── api.md           # contratos de endpoints (Phase 1)
└── tasks.md             # tareas (/speckit.tasks)
```

### Source Code (repository root)

```text
apps/api/src/modules/movimientos/
├── movimientos.module.ts
├── application/
│   ├── movimientos.service.ts
│   └── dto.ts
├── infrastructure/
│   └── movimientos.repository.ts
└── presentation/
    └── movimientos.controller.ts

apps/api/test/integration/
└── movimientos.spec.ts

apps/web/src/features/movimientos/
├── api.ts
├── validacion.ts
├── MovimientosPage.tsx          # historial (P2-05)
└── NuevoMovimientoPage.tsx      # alta gasto/ingreso (P2-01/P2-02)
```

**Structure Decision**: módulo `movimientos` en español (alineado con `metas`, `presupuestos`, `familias`), que reemplaza al placeholder vacío `transactions`. Mismo patrón de capas que `metas`: `application` (service + dto) / `infrastructure` (repository) / `presentation` (controller).

## Complexity Tracking

> Sin violaciones que justificar.
