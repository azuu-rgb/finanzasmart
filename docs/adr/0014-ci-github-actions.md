# ADR-0014: CI: GitHub Actions con builds por componente y registro GHCR

- **Estado:** Aceptada
- **Fecha:** 2026-11-10
- **Decide:** Arquitectura (rol Software Architect / Tech Lead)

## Contexto
Un monorepo no debe reconstruir todo en cada cambio.

## Opciones evaluadas
- GitHub Actions (elegida): integración nativa con PRs, OIDC para firma keyless, GHCR gratuito para el proyecto.
- GitLab CI / Jenkins: válidos, más operación.

## Decisión
Workflows por componente con `paths` + Turborepo para caché, workflows reutilizables, imágenes inmutables `sha-<commit>`, firma con Cosign y apertura automática del PR de bump en `finanzasmart-gitops`.

## Consecuencias
+ CI proporcional al cambio.
− Los workflows reutilizables añaden una capa de indirección.
