# FinanzasSmart

> Aplicación web de finanzas personales y familiares con recomendaciones de IA, construida como **laboratorio práctico de Progressive Delivery**: Blue-Green, Canary, Feature Flags, rollbacks automáticos, observabilidad y GitOps con herramientas reales de producción.

![Estado](https://img.shields.io/badge/estado-MVP%20funcional%20·%2017%2F17%20historias-success) ![Licencia](https://img.shields.io/badge/uso-académico-lightgrey)

**Equipo:** Azucena Rodríguez Flores · Miguel Álvarez Mallen — ITLalaguna, Ingeniería en Sistemas Computacionales.

---

## 1. Visión

FinanzasSmart ayuda a personas y familias a registrar ingresos y gastos, controlar presupuestos, alcanzar metas de ahorro y recibir recomendaciones inteligentes. El producto es el *vehículo*; el objetivo técnico del repositorio es que **cada decisión de arquitectura facilite practicar entrega progresiva** en condiciones parecidas a las de empresas de gran escala.

## 2. Objetivos

| # | Objetivo | Cómo se verifica |
|---|---|---|
| 1 | Desplegar sin interrumpir el servicio | Rollouts Blue-Green y Canary con `maxUnavailable: 0` |
| 2 | Liberar gradualmente y con seguridad | Pesos de tráfico + feature flags independientes del deploy |
| 3 | Revertir automáticamente ante regresiones | `AnalysisRun` sobre métricas de Prometheus → abort |
| 4 | Operar con GitOps | Todo cambio de clúster es un commit/PR en `finanzasmart-gitops` |
| 5 | Medir todo | OpenTelemetry + Prometheus + Grafana + Loki + Tempo, con comparación por versión |
| 6 | Tratar la seguridad como parte del pipeline | Imágenes firmadas, políticas de admisión, secretos cifrados |
| 7 | Aprender con ejercicios reproducibles | [Catálogo E1–E13](docs/architecture/02-entrega-progresiva.md#7-catálogo-de-ejercicios-del-laboratorio) |

> **Estado actual:** el MVP de producto ya está implementado (17/17 historias, ver [`docs/product/verificacion-historias.md`](docs/product/verificacion-historias.md)). El foco técnico sigue siendo el laboratorio de entrega progresiva (Fases 1–5); por ahora se despliega con un servicio Docker sencillo en Render.

## 3. Arquitectura general

```mermaid
flowchart LR
  U([Usuario]) --> GW[Envoy Gateway<br/>Gateway API]
  subgraph K8s["Kubernetes"]
    GW --> WEB[web · Blue-Green]
    GW --> API[api · Canary]
    API --> PG[(PostgreSQL)]
    API -.-> FLAGD[flagd]
    WEB & API -->|OTLP| OTEL[OTel Collector] --> OBS[(Prometheus · Loki · Tempo)] --> GRAF[Grafana]
    ROLL[Argo Rollouts] -->|análisis| OBS
    ROLL -->|pesos| GW
    ACD[Argo CD]
  end
  CI[GitHub Actions] -->|imagen firmada| GHCR[(GHCR)]
  CI -->|PR bump| GITOPS[(finanzasmart-gitops)] --> ACD
```

Principios: *build once, deploy many* · Git como fuente de verdad · desplegar ≠ liberar · versiones N y N+1 siempre compatibles · observabilidad antes que funcionalidad. Detalle completo en [`docs/architecture`](docs/architecture/01-vision-general.md).

## 4. Tecnologías seleccionadas

| Área | Elección | Por qué (resumen) | ADR |
|---|---|---|---|
| Frontend | React + Vite + TypeScript, nginx-unprivileged | Artefacto estático inmutable → ideal para Blue-Green | [0004](docs/adr/0004-frontend-react.md) |
| Backend | Node.js 24 LTS + NestJS (monolito modular) | Un lenguaje, estructura opinada, OTel maduro | [0003](docs/adr/0003-backend-nestjs.md) |
| Datos | PostgreSQL (CloudNativePG) + Drizzle | Migraciones SQL explícitas, expand/contract | [0005](docs/adr/0005-postgres-expand-contract.md) |
| Tráfico | Gateway API + Envoy Gateway | Estándar neutral; ingress-nginx fue retirado en 2026 | [0006](docs/adr/0006-gateway-api-envoy.md) |
| Entrega | Argo CD + Argo Rollouts | GitOps y estrategias progresivas con análisis | [0007](docs/adr/0007-argocd-argo-rollouts.md) |
| Flags | OpenFeature + flagd | Estándar CNCF, flags versionados en Git | [0008](docs/adr/0008-feature-flags-openfeature.md) |
| Observabilidad | OpenTelemetry, Prometheus, Grafana, Loki, Tempo | Estándar abierto, comparación por versión | [0009](docs/adr/0009-observabilidad-otel.md) |
| Config | Kustomize (apps) + Helm (plataforma) | Overlays legibles + charts oficiales | [0010](docs/adr/0010-kustomize-helm.md) |
| Seguridad | Trivy, Syft, Cosign, Kyverno, Sealed Secrets | Control build → firma → admisión | [0011](docs/adr/0011-supply-chain-seguridad.md), [0013](docs/adr/0013-secretos.md) |
| Local / IaC | kind + Makefile; OpenTofu (Fase 7) | Costo cero, reproducible | [0012](docs/adr/0012-entorno-local-kind.md) |
| CI | GitHub Actions + GHCR | Builds por componente, firma keyless | [0014](docs/adr/0014-ci-github-actions.md) |
| Repos | Monorepo de código + repo GitOps | Separa código de estado desplegado | [0001](docs/adr/0001-repositorios.md) |

Registro completo: [`docs/adr`](docs/adr/README.md).

## 5. Estructura de carpetas

Se modificó la estructura propuesta (`frontend/`, `backend/`) por la convención de monorepo con workspaces (`apps/` desplegables + `packages/` compartidos). Frontend y backend siguen **totalmente separados**: solo comparten el contrato OpenAPI generado. Además, el estado de despliegue vive en un **segundo repositorio**.

```text
finanzasmart/                      # repo de código
├── apps/
│   ├── web/                       # SPA React (Blue-Green)
│   ├── api/                       # NestJS (Canary)
│   │   ├── src/modules/           #   auth · transactions · budgets · goals · reports · accounts · notifications
│   │   ├── src/platform/          #   health · version · chaos · feature-flags
│   │   └── db/migrations/         #   SQL expand/contract
│   └── insights/                  # IA / recomendaciones (Fase 6)
├── packages/
│   ├── api-contract/              # OpenAPI + cliente generado
│   ├── telemetry/                 # bootstrap OpenTelemetry
│   ├── eslint-config/  tsconfig/
├── infrastructure/
│   ├── local/                     # kind, compose, scripts
│   └── tofu/                      # IaC nube (Fase 7)
├── tests/                         # load (k6) · smoke · chaos
├── docs/                          # architecture · adr · engineering · runbooks · lab · roadmap
└── .github/                       # workflows, CODEOWNERS, plantillas

finanzasmart-gitops/               # repo de estado deseado
├── bootstrap/                     # instalación de Argo CD y app-of-apps
├── clusters/                      # local-kind · staging · prod (ApplicationSets)
├── platform/                      # Argo Rollouts, Envoy Gateway, Prometheus, Loki, Tempo, OTel, flagd, CNPG, Kyverno...
├── apps/{web,api,insights}/       # base + overlays/{dev,staging,prod}
├── rollouts/                      # AnalysisTemplates y estrategias reutilizables
├── flags/{dev,staging,prod}/      # definiciones de feature flags
├── policies/                      # Kyverno y NetworkPolicies
└── observability/                 # dashboards, alertas, SLOs
```

## 6. Guía de instalación

> Esta fase deja la base documentada. Los comandos `make` se implementan en la **Fase 1**; los prerrequisitos ya pueden instalarse.

**Requisitos (macOS):** Docker Desktop o Colima, kind, kubectl, helm, kustomize, Node.js 24 LTS con pnpm, git, gh. Lista completa con comandos `brew`: [herramientas](docs/engineering/herramientas.md).

```bash
git clone <url>/finanzasmart.git
git clone <url>/finanzasmart-gitops.git
cd finanzasmart
corepack enable && pnpm install     # instala dependencias y hooks (lefthook)
```

## 7. Guía de desarrollo local *(disponible desde la Fase 1)*

```bash
make cluster-up      # kind de 3 nodos con puertos del Gateway
make bootstrap       # Argo CD + plataforma base desde finanzasmart-gitops
make dev             # despliega web y api en fs-dev
make obs-open        # abre Grafana, Argo CD y el dashboard de Rollouts
make cluster-down    # destruye el clúster
```

Sin Kubernetes: `docker compose -f infrastructure/local/compose/docker-compose.yml up` (api + PostgreSQL + web).
Ejercicios del laboratorio: [`docs/lab`](docs/lab/README.md).

## 8. Convenciones del equipo

- **Commits:** Conventional Commits con scopes validados (`feat(api): ...`). Ver [estrategia Git](docs/engineering/git-strategy.md#3-commits-conventional-commits-10).
- **Código:** TypeScript estricto, capas por módulo, contrato OpenAPI como fuente de verdad. Ver [convenciones](docs/engineering/convenciones.md).
- **Tests:** pirámide unitaria → integración → contrato → E2E → carga/caos.
- **Compatibilidad:** todo cambio debe funcionar con la versión anterior (API, BD, flags).
- **Documentación:** decisión relevante → ADR; procedimiento → runbook. Etapa sin documentar = etapa incompleta.
- **Tareas:** ClickUp; el id de tarea viaja en la rama (`feat/CU-142-...`) y en el PR.

## 9. Flujo Git

Trunk-based: `main` protegido y siempre desplegable; ramas cortas `<tipo>/<CU-id>-<slug>`; PR con CI verde y 1 aprobación; **squash merge**; versionado SemVer por componente con Release Please. Detalle, protección de ramas y hotfixes: [`git-strategy.md`](docs/engineering/git-strategy.md).

## 10. Estrategia de despliegue

| Componente | Estrategia | Decide la promoción |
|---|---|---|
| `web` | **Blue-Green** con preview | Humano (QA) tras smoke test |
| `api` | **Canary** 5→25→50→100 % | `AnalysisRun` automático (éxito ≥ 99 %, p95 < 300 ms) |
| Funcionalidades | **Feature flags** (flagd) | Commit de flag, sin redeploy |
| Esquema de BD | **Expand/contract** | Revisión humana, 3 releases |

Rollback en 4 niveles: automático (análisis) · operativo (`undo`) · GitOps (`git revert`) · funcional (flag OFF). Detalle: [entrega progresiva](docs/architecture/02-entrega-progresiva.md).

## 11. Roadmap inicial

| Fase | Foco |
|---|---|
| **0 · Fundaciones** *(hecha)* | Arquitectura, ADRs, repos, Git, documentación |
| 1 *(siguiente)* | Walking skeleton: web+api mínimos, CI, kind, Argo CD, Gateway, PostgreSQL |
| 2 | Observabilidad: OTel, Prometheus, Grafana, Loki, Tempo, SLOs |
| 3 | Argo Rollouts: canary, blue-green, dark launch, expand/contract |
| 4 | Feature flags, chaos knobs, rollback automático |
| 5 | Supply chain y políticas |
| 6 | Producto MVP + servicio `insights` *(hecha: 17/17 historias)* |
| 7 | Service mesh, nube e IaC *(opcional)* |

Roadmap completo con ejercicios por fase: [`docs/roadmap.md`](docs/roadmap.md).

## 12. Documentación

[Arquitectura](docs/architecture/01-vision-general.md) · [Entrega progresiva](docs/architecture/02-entrega-progresiva.md) · [Observabilidad](docs/architecture/03-observabilidad.md) · [Seguridad](docs/architecture/04-seguridad.md) · [ADRs](docs/adr/README.md) · [Git](docs/engineering/git-strategy.md) · [Convenciones](docs/engineering/convenciones.md) · [Herramientas](docs/engineering/herramientas.md) · [Roadmap](docs/roadmap.md)

---
*Uso académico y de aprendizaje. Confidencial — uso exclusivo para evaluación académica y de proyecto.*


## Ejecutar en local con Docker
Ver [docs/engineering/ejecutar-con-docker.md](docs/engineering/ejecutar-con-docker.md): `docker compose up -d --build` levanta PostgreSQL (volumen persistente), API y web.
