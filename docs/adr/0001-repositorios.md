# ADR-0001: Dos repositorios: monorepo de código + repo GitOps separado

- **Estado:** Aceptada
- **Fecha:** 2026-11-10
- **Decide:** Arquitectura (rol Software Architect / Tech Lead)

## Contexto
Necesitamos versionar frontend, backend, contratos e infraestructura, y a la vez practicar GitOps real (el estado deseado del clúster vive en Git, no en el pipeline de CI).

## Opciones evaluadas
- **Monorepo único** (código + manifiestos): simple, pero cada bump de imagen dispara CI de nuevo (bucles), mezcla ritmos de cambio y no permite permisos distintos para producción.
- **Multirepo por componente** (web, api, infra...): aislamiento total, pero cambios transversales (contrato API, observabilidad) exigen PRs coordinados; demasiada sobrecarga para 2 personas.
- **Monorepo de código + repo GitOps** (elegida).

## Decisión
Repo `finanzasmart` (apps, packages, infraestructura local/IaC, docs) y repo `finanzasmart-gitops` (manifiestos, overlays por entorno, flags, dashboards, políticas). Es el patrón que recomienda la documentación de Argo CD: separar el código de la configuración desplegada.

## Consecuencias
+ El ciclo CI → PR al repo GitOps → Argo CD es en sí un ejercicio de Progressive Delivery.
+ Promoción entre entornos = PR revisable y auditable; rollback = `git revert`.
+ Permisos distintos: producción exige aprobación de ambos.
− Dos repos que mantener; se mitiga con automatización (CI abre el PR de bump).
