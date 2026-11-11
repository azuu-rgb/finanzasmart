# Arquitectura de alto nivel

> Estado: v0.1 (Fase 0). Las decisiones se justifican en [`../adr`](../adr/README.md).

## 1. Principios de diseño

1. **Build once, deploy many.** Una imagen inmutable (`sha-<commit>`) recorre dev → staging → prod; la configuración varía por entorno, el artefacto no.
2. **Git es la fuente de verdad** del estado del clúster (GitOps). Nadie hace `kubectl apply` a mano fuera del laboratorio de exploración.
3. **Desplegar no es liberar.** El despliegue mueve binarios; los *feature flags* activan comportamiento.
4. **Toda versión debe poder convivir con la anterior** (API, esquema de BD, flags) para que el canary y el rollback sean seguros.
5. **Observabilidad antes que funcionalidad.** Si no se puede medir una versión, no se puede promover automáticamente.
6. **Diseñado para ser roto a propósito.** Hay *chaos knobs* para provocar fallos y ejercitar rollbacks.

## 2. Vista de contexto y contenedores

```mermaid
flowchart LR
  U([Usuario]) --> GW[Envoy Gateway<br/>Gateway API]
  subgraph K8s["Clúster Kubernetes (kind en local)"]
    GW -->|HTTPRoute /| WEB[web<br/>Rollout Blue-Green]
    GW -->|HTTPRoute /api| API[api<br/>Rollout Canary]
    API --> PG[(PostgreSQL<br/>CloudNativePG)]
    API -.->|OpenFeature| FLAGD[flagd]
    WEB -.->|OpenFeature| FLAGD
    API -->|Fase 6| INS[insights<br/>IA / recomendaciones]
    WEB & API & INS -->|OTLP| OTEL[OTel Collector]
    OTEL --> PROM[(Prometheus)]
    OTEL --> TEMPO[(Tempo)]
    OTEL --> LOKI[(Loki)]
    PROM --> GRAF[Grafana]
    TEMPO --> GRAF
    LOKI --> GRAF
    ROLL[Argo Rollouts<br/>AnalysisRun] -->|consulta| PROM
    ROLL -->|ajusta pesos| GW
    ACD[Argo CD] -->|sincroniza| WEB & API & ROLL
  end
  DEV([Developer]) -->|PR| REPO[(Repo finanzasmart)]
  REPO --> CI[GitHub Actions]
  CI -->|imagen firmada| GHCR[(GHCR)]
  CI -->|PR de bump| GITOPS[(Repo finanzasmart-gitops)]
  GITOPS --> ACD
```

## 3. Componentes de aplicación

| Componente | Responsabilidad | Despliegue | Estrategia |
|---|---|---|---|
| `web` | SPA React; configuración en runtime | Rollout | **Blue-Green** (preview + promoción manual) |
| `api` | Monolito modular NestJS (auth, transactions, budgets, goals, reports, accounts, notifications) | Rollout | **Canary** 5→25→50→100 % con análisis |
| `insights` (Fase 6) | Proyecciones y recomendaciones con IA | Rollout | Canary vía service mesh (Fase 7) |
| PostgreSQL | Persistencia | CloudNativePG | Migraciones expand/contract |

**Módulos del `api`** (carpetas vacías por ahora; ninguna funcionalidad de negocio en esta fase): `auth`, `transactions`, `budgets`, `goals`, `reports`, `accounts` (cuentas familiares), `notifications`. Cada módulo se organiza en `domain / application / infrastructure / presentation`.

**Endpoints de plataforma** (obligatorios desde el primer servicio, en `src/platform`):

| Endpoint | Uso |
|---|---|
| `GET /healthz` (liveness) y `GET /readyz` (readiness) | Probes de Kubernetes; el *readiness* gobierna cuándo entra tráfico al canary |
| `GET /version` y cabecera `X-App-Version` | Ver qué versión respondió; clave para ejercicios de canary |
| `/chaos/*` (solo si el flag `chaos.enabled` está ON y fuera de prod real) | Inyección de errores y latencia controlada por flags |

## 4. Entornos

| Entorno | Namespace | Propósito | Promoción |
|---|---|---|---|
| local | `fs-dev` en kind | Laboratorio principal | Automática desde `main` |
| staging | `fs-staging` | Validación previa, carga con k6 | PR automático tras dev saludable |
| prod | `fs-prod` | Simula producción; canary real con análisis | PR con aprobación de ambos |

En el laboratorio los tres namespaces viven en el mismo clúster; la estructura (`overlays/`, ApplicationSets) ya está lista para separarlos en clústeres distintos.

## 5. Flujo de entrega (de commit a producción)

```mermaid
sequenceDiagram
  actor Dev
  participant Repo as finanzasmart
  participant CI as GitHub Actions
  participant GHCR
  participant Ops as finanzasmart-gitops
  participant ACD as Argo CD
  participant Roll as Argo Rollouts
  participant Prom as Prometheus
  Dev->>Repo: PR (Conventional Commits) → squash a main
  Repo->>CI: build, test, scan, firmar
  CI->>GHCR: imagen sha-abc123 (Cosign)
  CI->>Ops: PR de bump de imagen (dev)
  Ops->>ACD: merge → detecta cambio
  ACD->>Roll: aplica nuevo Rollout
  loop pasos del canary (5, 25, 50 %)
    Roll->>Roll: setWeight + pausa
    Roll->>Prom: AnalysisRun (éxito, p95)
    Prom-->>Roll: métricas canary vs stable
  end
  alt análisis OK
    Roll->>Roll: promociona al 100 %
  else análisis falla
    Roll->>Roll: aborta y regresa a stable (rollback automático)
  end
```

## 6. Atributos de calidad

| Atributo | Cómo se aborda |
|---|---|
| Escalabilidad | Servicios stateless, HPA por CPU/RPS, BD con réplicas (CloudNativePG) |
| Alta disponibilidad | ≥ 2 réplicas, PodDisruptionBudget, `topologySpreadConstraints`, probes, `maxUnavailable: 0` |
| Seguridad | PSS restricted, NetworkPolicies, imágenes firmadas, secretos cifrados, mínimo privilegio ([detalle](04-seguridad.md)) |
| Observabilidad | OTel + Prometheus/Grafana/Loki/Tempo, SLOs ([detalle](03-observabilidad.md)) |
| Mantenibilidad | Monolito modular, contratos OpenAPI, ADRs, convenciones, tests por capa |
| Portabilidad | Gateway API y OpenTelemetry (estándares); sin dependencia de proveedor |
