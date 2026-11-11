# ADR-0005: Datos: PostgreSQL, Drizzle y migraciones expand/contract

- **Estado:** Aceptada
- **Fecha:** 2026-11-10
- **Decide:** Arquitectura (rol Software Architect / Tech Lead)

## Contexto
Durante un canary conviven versiones N y N+1 del código sobre la **misma** base de datos. Un cambio de esquema incompatible rompe el rollback.

## Opciones evaluadas
- ORM: Prisma (migraciones propias, menos control del SQL), TypeORM (más legado), **Drizzle** con migraciones SQL explícitas (elegida).
- Operación de la BD: StatefulSet manual vs operador **CloudNativePG** (elegida) vs servicio gestionado (fase cloud).

## Decisión
PostgreSQL con CloudNativePG en Kubernetes (y Docker Compose en local). Migraciones SQL versionadas ejecutadas como hook PreSync de Argo CD y **solo compatibles hacia atrás** (expand → migrate → contract en despliegues distintos).

## Consecuencias
+ El rollback de código siempre es seguro.
+ Material de ejercicio real (E7 del catálogo).
− Cambios de esquema requieren 2–3 releases; se documenta en el runbook.
