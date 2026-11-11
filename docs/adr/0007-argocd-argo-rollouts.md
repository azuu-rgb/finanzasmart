# ADR-0007: Entrega progresiva: Argo CD + Argo Rollouts

- **Estado:** Aceptada
- **Fecha:** 2026-11-10
- **Decide:** Arquitectura (rol Software Architect / Tech Lead)

## Contexto
Se pide aprender herramientas reales de producción para GitOps, Canary y Blue-Green con rollback automático.

## Opciones evaluadas
- **Flux + Flagger**: combinación válida y muy usada; menos UI y el equipo prioriza Argo.
- **Argo CD + Argo Rollouts** (elegida): UI clara, `AnalysisTemplate` integradas con Prometheus, CRD `Rollout` que reemplaza a `Deployment` con estrategias canary/blueGreen.
- Despliegue con scripts de CI (push): descartado, no es GitOps.

## Decisión
Argo CD (app-of-apps + ApplicationSets por entorno) sincroniza el repo GitOps. Argo Rollouts gestiona web (Blue-Green) y api (Canary con análisis). Notificaciones con Argo CD Notifications. Flagger/Flux se mantienen como ejercicio comparativo posterior.

## Consecuencias
+ Rollback automático: `AnalysisRun` fallido → Rollout abortado → tráfico vuelve a `stable`.
− Argo CD y Rollouts compiten por ciertos campos; se resuelve con `ignoreDifferences` documentado.
