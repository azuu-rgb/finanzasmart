# ADR-0002: Trunk-based development, Conventional Commits y Release Please

- **Estado:** Aceptada
- **Fecha:** 2026-11-10
- **Decide:** Arquitectura (rol Software Architect / Tech Lead)

## Contexto
El despliegue progresivo requiere integrar cambios pequeños y frecuentes; las ramas largas (GitFlow) retrasan el feedback y complican los rollbacks.

## Opciones evaluadas
- **GitFlow**: demasiadas ramas de larga vida, pensado para releases en caja.
- **GitHub Flow / trunk-based** (elegida): `main` siempre desplegable, ramas cortas.
- Versionado manual vs automático: Release Please automatiza SemVer y changelog a partir de commits convencionales y soporta monorepo.

## Decisión
Trunk-based con ramas de vida corta (< 2 días), squash merge, Conventional Commits validados con commitlint y versionado SemVer por componente con Release Please (tags `web-vX.Y.Z`, `api-vX.Y.Z`).

## Consecuencias
+ `main` es la única fuente de verdad; los riesgos se gestionan con feature flags, no con ramas.
+ Changelog y tags automáticos.
− Exige disciplina: tests rápidos y flags para trabajo incompleto.
