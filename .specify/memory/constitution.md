# FinanzasSmart Constitution

## Core Principles

### I. Build once, deploy many
Cada cambio se empaqueta una única vez en un artefacto inmutable (imagen con tag `sha-<commit>` o semver, nunca `latest`) que recorre los entornos sin reconstruirse. La configuración varía por entorno; el artefacto no.

### II. Git es la fuente de verdad
Todo el estado deseado de los clústeres vive en Git y lo aplica Argo CD (GitOps). Nadie hace cambios a mano en producción; todo cambio es un commit/PR revisable y auditable. Rollback definitivo = `git revert`.

### III. Desplegar no es liberar
El despliegue mueve binarios; la liberación de comportamiento se controla con feature flags (OpenFeature + flagd) independientes del deploy. El trabajo incompleto o riesgoso entra a `main` detrás de un flag en OFF.

### IV. Compatibilidad N y N+1
Toda versión nueva debe poder convivir con la anterior durante un rollout (API, esquema de base de datos y flags). El esquema de base de datos evoluciona con el patrón expand/contract, nunca con cambios destructivos inmediatos.

### V. Observabilidad antes que funcionalidad
Nada se promueve si no se puede medir. Todo servicio expone OpenTelemetry, métricas, logs y trazas con atributo `service.version`, y el análisis (Argo Rollouts) decide la promoción sobre métricas reales, no sobre sensaciones.

### VI. Seguridad como parte del pipeline
Imágenes firmadas (Cosign), análisis de vulnerabilidades (Trivy), políticas de admisión (Kyverno), secretos cifrados (SealedSecret) y mínimo privilegio en cada workload. Ningún secreto viaja en claro ni se versiona.

### VII. Etapa sin documentar = etapa no terminada
Toda decisión técnica relevante se registra como ADR; todo procedimiento operativo como runbook. La documentación forma parte de la *Definition of Done* de cualquier historia o fase.

## Additional Constraints

- **Stack**: Node.js 24 LTS + NestJS (monolito modular) en `api`; React + Vite + TypeScript en `web`; PostgreSQL como base de datos; contrato de API en OpenAPI como fuente de verdad.
- **Código**: TypeScript en modo `strict`, sin `any` implícito. En el backend se respetan las capas `domain → application → infrastructure → presentation`; el dominio no importa frameworks.
- **Configuración**: variables de entorno validadas al arranque (fallar rápido), principio 12-factor.
- **Pruebas**: pirámide unitaria → integración (BD real) → contrato → E2E → carga/caos. Cobertura objetivo ≥ 80 % en dominio y aplicación.
- **Compatibilidad**: todo cambio funciona con la versión anterior (API, BD, flags).
- **Idioma**: documentación y mensajes de usuario en español; código e identificadores técnicos en español donde sea natural.

## Development Workflow

- **Git**: trunk-based sobre `main` (siempre desplegable); ramas cortas `<tipo>/<CU-id>-<slug>`; commits Conventional Commits con scopes validados (`web`, `api`, `infra`, `ci`, `docs`, `repo`, `deploy`); PR con CI verde y 1 aprobación; squash merge; historial lineal.
- **Repos**: monorepo de código (`finanzasmart`) separado del estado desplegado (`finanzasmart-gitops`). Los bump de imagen los abre el CI hacia `overlays/dev`; staging/prod requieren PR explícito (prod con doble aprobación).
- **Versionado**: SemVer por componente (`web`, `api`, `insights`) con Release Please; contrato versionado en la ruta (`/v1`); migraciones numeradas independientes del SemVer.
- **Tareas**: ClickUp; el id de tarea viaja en la rama (`feat/CU-142-...`) y en el PR.

## Governance

Esta constitución prevalece sobre prácticas puntuales. Todo PR debe verificar el cumplimiento de los principios anteriores (compatibilidad N/N+1, flags cuando aplica, observabilidad, documentación). La complejidad se justifica explícitamente; ante la duda se elige la opción más simple (YAGNI). Las modificaciones a esta constitución se documentan con versión y fecha.

**Version**: 1.0.0 | **Ratified**: 2026-11-16 | **Last Amended**: 2026-11-16
