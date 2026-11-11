# ADR-0004: Frontend: React + Vite + TypeScript, servido por nginx sin privilegios

- **Estado:** Aceptada
- **Fecha:** 2026-11-10
- **Decide:** Arquitectura (rol Software Architect / Tech Lead)

## Contexto
El frontend debe estar totalmente desacoplado del backend y ser un buen candidato para Blue-Green (assets estáticos inmutables).

## Opciones evaluadas
- **Next.js (SSR)**: añade un runtime de servidor que no necesitamos y complica el modelo de despliegue.
- **SPA React + Vite** (elegida): artefacto estático, build rápido.
- Angular/Vue: válidos; React maximiza el ecosistema (OpenFeature Web SDK, OTel Web).

## Decisión
SPA con React, Vite y TypeScript; imagen final basada en `nginx-unprivileged` con assets con hash y `index.html` sin caché; configuración en runtime mediante `config.json` (no variables embebidas en el build) para que la **misma imagen** sirva a todos los entornos.

## Consecuencias
+ Misma imagen en dev/staging/prod (build once, deploy many).
+ Blue-Green trivial: conmutar el Service activo.
− Sin SSR: el SEO no es requisito (es una app autenticada).
