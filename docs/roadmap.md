# Roadmap inicial

Regla: no se avanza de fase sin dejar documentada la anterior ([definition of done](engineering/convenciones.md#definition-of-done)).

| Fase | Nombre | Entregables clave | Ejercicios |
|---|---|---|---|
| **0** | Fundaciones *(actual)* | Arquitectura, ADRs, estructura de repos, estrategia Git, README, toolchain | — |
| **1** | Walking skeleton | `web` y `api` mínimos (healthz, version), Dockerfiles, CI, clúster kind, Argo CD, Gateway, PostgreSQL, despliegue con Rolling Update | E1, E9 |
| **2** | Observabilidad | OTel en api/web, Collector, Prometheus, Grafana, Loki, Tempo, dashboards y SLOs | — |
| **3** | Entrega progresiva | Argo Rollouts, canary en api, blue-green en web, plugin Gateway API, dark launch por cabecera, migraciones expand/contract | E2, E4, E6, E7, E10 |
| **4** | Feature flags y rollback automático | OpenFeature + flagd, chaos knobs, `AnalysisTemplate`s, notificaciones | E3, E5, E8 |
| **5** | Supply chain y políticas | Trivy, SBOM, Cosign, Kyverno, NetworkPolicies, modelo de amenazas | E11 |
| **6** | Producto MVP | Funcionalidades de FinanzasSmart (por orden de casos de uso), servicio `insights` | — |
| **7** | Escala y nube *(opcional)* | Service mesh, canary este-oeste, Flux+Flagger, OpenTofu y clúster gestionado, External Secrets | E12, E13 |

**Siguiente paso concreto (Fase 1):** `make cluster-up` (kind de 3 nodos), instalación de Argo CD y primer `web` + `api` desplegados vía GitOps.
