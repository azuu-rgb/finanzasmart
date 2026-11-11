# api
Monolito modular NestJS. Módulos de negocio en `src/modules`; endpoints de plataforma (`/healthz`, `/readyz`, `/version`, chaos) en `src/platform`. Migraciones SQL en `db/migrations` (solo expand/contract). Estrategia de despliegue: **Canary con análisis**. Ver [ADR-0003](../../docs/adr/0003-backend-nestjs.md) y [ADR-0005](../../docs/adr/0005-postgres-expand-contract.md).
