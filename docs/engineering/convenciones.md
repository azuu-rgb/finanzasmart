# Convenciones de ingeniería

## Código
- TypeScript en modo `strict`; sin `any` implícito. ESLint + Prettier compartidos en `packages/eslint-config`.
- Backend: capas `domain → application → infrastructure → presentation`; el dominio no importa frameworks. Un módulo solo usa a otro por su API pública.
- Configuración por variables de entorno validadas al arrancar (fallar rápido). Principio *12-factor*.
- Errores con tipo y código estable; nunca exponer trazas al cliente.
- Contratos: **OpenAPI es la fuente de verdad** (`packages/api-contract`); el cliente TypeScript del frontend se genera, no se escribe a mano.

## Testing (pirámide)
| Nivel | Herramienta | Dónde | Cuándo corre |
|---|---|---|---|
| Unitarias | Vitest/Jest | `apps/*/src/**.spec.ts` | Cada commit |
| Integración (BD real) | Testcontainers | `apps/api/test/integration` | Cada PR |
| Contrato | OpenAPI + pruebas de contrato | `apps/api/test/contract` | Cada PR |
| E2E | Playwright | `apps/web/tests/e2e` | PR y post-deploy en dev |
| Smoke post-deploy | Script/Job | `tests/smoke` | Dentro del `AnalysisTemplate` |
| Carga | k6 | `tests/load` | Staging y ejercicios de canary |
| Caos | Flags `chaos.*` | `tests/chaos` | Ejercicios E3, E8 |

Cobertura objetivo inicial: 80 % en dominio y aplicación; no se persigue un número global.

## Docker
- Multi-stage, base mínima con digest fijado, usuario no root, `readOnlyRootFilesystem`, `HEALTHCHECK` delegado a probes de Kubernetes.
- Un `.dockerignore` por app. Imágenes reproducibles y sin secretos.

## Kubernetes (obligatorio en cada workload)
`requests/limits`, `readinessProbe`/`livenessProbe`/`startupProbe`, `securityContext` restrictivo, `PodDisruptionBudget`, `topologySpreadConstraints`, `terminationGracePeriodSeconds` + `preStop` para vaciar conexiones, etiquetas estándar `app.kubernetes.io/*` y `version`.

## Documentación
- Toda decisión técnica relevante → ADR. Todo procedimiento operativo → `docs/runbooks/`.
- El README de cada carpeta principal explica su propósito en < 20 líneas.
- Etapa sin documentar = etapa no terminada (*definition of done*).

## Definition of Done
Código revisado · tests verdes · observabilidad incluida · compatible N/N+1 · flag si es riesgoso · documentación/ADR actualizados · desplegado en dev.
