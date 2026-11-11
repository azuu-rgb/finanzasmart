# ADR-0008: Feature flags: OpenFeature + flagd

- **Estado:** Aceptada
- **Fecha:** 2026-11-10
- **Decide:** Arquitectura (rol Software Architect / Tech Lead)

## Contexto
Debemos separar *deploy* de *release* y poder inyectar fallos controlados para ejercitar rollbacks.

## Opciones evaluadas
- LaunchDarkly / Statsig: SaaS potentes, costo y dependencia de proveedor.
- Unleash / Flagsmith: self-hosted con UI; más componentes que operar.
- **OpenFeature (estándar CNCF) + flagd** (elegida): sin vendor lock-in, flags declarativos en Git (CRD `FeatureFlag` con OpenFeature Operator).

## Decisión
SDK OpenFeature en web y api, flagd como proveedor. Las definiciones viven en `finanzasmart-gitops/flags/<env>/`. Convención de nombres `<dominio>.<nombre>` y ciclo de vida: crear (OFF) → targeting progresivo → 100 % → limpiar. Flags operativos `chaos.error-rate` y `chaos.latency-ms` permiten provocar fallos en el canary.

## Consecuencias
+ Cambiar un flag es un commit en Git (auditable), sin redeploy.
− Sin UI de producto; aceptable para el laboratorio (Unleash se puede evaluar después).
