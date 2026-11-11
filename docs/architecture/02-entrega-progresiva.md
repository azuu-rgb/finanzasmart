# Entrega progresiva (Progressive Delivery)

Este documento define **cómo se despliega** y qué componentes existen *desde el inicio* para practicarlo.

## 1. Tres palancas independientes

| Palanca | Qué controla | Herramienta | Cambia con |
|---|---|---|---|
| **Despliegue** | Qué versión del binario corre | Argo CD + Argo Rollouts | Commit en `finanzasmart-gitops` |
| **Tráfico** | Qué % o qué usuarios llegan a cada versión | Gateway API (Envoy Gateway) | Rollout (pesos/cabeceras) |
| **Liberación** | Qué funcionalidad está activa | OpenFeature + flagd | Commit de flag en `flags/` |

## 2. Estrategias por componente

### `web` → Blue-Green
- Dos ReplicaSets (blue = activo, green = nuevo) y dos Services: `web-active` y `web-preview`.
- `autoPromotionEnabled: false`: QA valida el preview y la promoción es manual (`kubectl argo rollouts promote`).
- `scaleDownDelaySeconds` mantiene la versión anterior viva unos minutos para rollback instantáneo.
- Pre-promoción: un `AnalysisRun` con smoke test (Job que pide `/` y `/config.json` al preview).

### `api` → Canary con análisis
```text
setWeight 5   → pausa 2m  + análisis
setWeight 25  → pausa 5m  + análisis
setWeight 50  → pausa 5m  + análisis
setWeight 100 → promoción
```
- Tráfico dividido por el plugin de Gateway API de Argo Rollouts sobre un `HTTPRoute` con backends `api-stable` y `api-canary`.
- **Dark launch** por cabecera (`x-canary: always`, opt-in del plugin): el equipo prueba el canary sin exponer usuarios.
- `AnalysisTemplate` en segundo plano durante todo el rollout, con `failureLimit` bajo.

## 3. Análisis automático (qué decide un rollback)

| Métrica | Umbral inicial (laboratorio) | Fuente |
|---|---|---|
| Tasa de éxito (no 5xx) de la versión canary | ≥ 99 % | Prometheus |
| Latencia p95 de la versión canary | < 300 ms | Prometheus |
| Reinicios de contenedor / `readyz` fallando | 0 | kube-state-metrics |
| Smoke test post-despliegue | Job exitoso | Job en `AnalysisTemplate` |

Ejemplo **ilustrativo** (los nombres exactos de métricas y labels se validan en la Fase 2, cuando exista la instrumentación real):

```promql
sum(rate(http_server_request_duration_seconds_count{service_version="{{args.canary-version}}",http_response_status_code!~"5.."}[2m]))
/
sum(rate(http_server_request_duration_seconds_count{service_version="{{args.canary-version}}"}[2m]))
```

Comportamiento ante fallo: `AnalysisRun` en `Failed` → el Rollout pasa a `Degraded`/aborta → el peso del canary vuelve a 0 → alerta por Argo CD Notifications. El caso "Prometheus no responde" es un ejercicio explícito (E8): se decide `inconclusive` vs `failed`.

## 4. Feature flags

- **Proveedor:** flagd; **SDK:** OpenFeature (web y api).
- **Fuente de verdad:** `finanzasmart-gitops/flags/<env>/*.yaml` (CRD `FeatureFlag`).
- **Tipos:** *release* (corta vida), *experiment*, *ops/kill-switch* (larga vida), *permission*.
- **Convención de nombre:** `<dominio>.<nombre>` → `budgets.smart-alerts`, `chaos.error-rate`.
- **Ciclo de vida:** crear en OFF → activar para el equipo → % progresivo → 100 % → **eliminar el flag y el código muerto** (se revisa en cada release).
- **Evaluación con contexto:** `userId`, `familyId`, `appVersion`, `environment` para targeting.

### Chaos knobs (para provocar rollbacks)
| Flag | Efecto |
|---|---|
| `chaos.error-rate` (0–1) | Fracción de peticiones que responden 500 |
| `chaos.latency-ms` | Latencia añadida a cada petición |
| `chaos.crash-on-start` | La versión falla al arrancar (prueba readiness) |

Los flags se evalúan por versión (`appVersion`), de modo que solo el **canary** se vuelve defectuoso mientras `stable` sigue sano.

## 5. Base de datos y compatibilidad

Regla: **versiones N y N+1 deben funcionar con el mismo esquema**.
1. *Expand:* añadir columna/tabla nullable (release A).
2. *Migrate:* escribir en ambas, backfill (release B).
3. *Contract:* eliminar lo antiguo (release C), solo cuando ninguna versión desplegada lo use.

Las migraciones corren como hook `PreSync` de Argo CD y nunca dentro del arranque de la app.

## 6. Rollback: cuatro niveles

| Nivel | Cuándo | Cómo |
|---|---|---|
| Automático | Análisis falla durante el canary | `AnalysisRun` → abort |
| Operativo | Problema detectado tras la promoción | `kubectl argo rollouts undo` / pausar y retroceder el Rollout |
| GitOps (definitivo) | Cualquier regresión | `git revert` del commit en `finanzasmart-gitops` |
| Funcional | Bug en una funcionalidad con flag | Poner el flag en OFF (sin redeploy) |

## 7. Catálogo de ejercicios del laboratorio

| # | Ejercicio | Fase | Aprende |
|---|---|---|---|
| E1 | Rolling update clásico y sus límites | 1 | `maxSurge`, `maxUnavailable`, probes |
| E2 | Canary manual con pausas | 3 | Pesos, `promote`, `abort` |
| E3 | Canary con análisis y rollback automático (chaos) | 4 | `AnalysisTemplate`, métricas por versión |
| E4 | Blue-Green con preview y promoción manual | 3 | Servicios active/preview, `scaleDownDelay` |
| E5 | Liberación progresiva por flag, sin redeploy | 4 | Deploy ≠ release, targeting |
| E6 | Dark launch por cabecera | 3 | Header routing |
| E7 | Cambio de esquema expand/contract en un canary | 3–4 | Compatibilidad N/N+1 |
| E8 | Falla del proveedor de métricas durante el rollout | 4 | Failure policies, `inconclusive` |
| E9 | Drift y self-heal en Argo CD | 1 | GitOps, `ignoreDifferences` |
| E10 | Rollback por `git revert` vs `undo` | 3 | Fuente de verdad |
| E11 | Admisión: imagen sin firmar rechazada | 5 | Cosign, Kyverno |
| E12 | Canary este-oeste (api → insights) con mesh | 7 | Istio/Linkerd, tráfico interno |
| E13 | Comparar con Flux + Flagger | 7 | Trade-offs de herramientas |
