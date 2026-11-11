# ADR-0010: Configuración declarativa: Kustomize para apps propias, Helm para terceros

- **Estado:** Aceptada
- **Fecha:** 2026-11-10
- **Decide:** Arquitectura (rol Software Architect / Tech Lead)

## Contexto
Necesitamos overlays por entorno claros y reutilizar charts oficiales para las herramientas de plataforma.

## Opciones evaluadas
- Solo Helm: templating potente pero opaco para manifiestos propios.
- Solo Kustomize: limitado para instalar plataformas complejas.
- **Kustomize (apps) + Helm (plataforma)** (elegida), ambos nativos en Argo CD.

## Decisión
`apps/<svc>/base` + `overlays/{dev,staging,prod}` con Kustomize; `platform/*` con values de Helm fijados por versión.

## Consecuencias
+ Diferencias entre entornos legibles en un diff.
− Dos herramientas; se documenta cuál usar en cada caso.
