# Herramientas necesarias

## 1. Prerrequisitos locales (macOS)
| Herramienta | Uso | Instalación sugerida |
|---|---|---|
| Docker Desktop o Colima | Contenedores | Ya instalado |
| kind | Clúster Kubernetes local | Ya instalado |
| kubectl | Cliente de Kubernetes | `brew install kubectl` |
| helm, kustomize | Plataforma y overlays | `brew install helm kustomize` |
| argocd CLI | Operar Argo CD | `brew install argocd` |
| kubectl-argo-rollouts | Operar Rollouts (`promote`, `undo`, dashboard) | `brew install argoproj/tap/kubectl-argo-rollouts` |
| k9s | Explorar el clúster | `brew install k9s` |
| Node.js 24 LTS + pnpm | Código | `fnm` o `nvm` (`.nvmrc`) + `corepack enable` |
| k6 | Pruebas de carga | `brew install k6` |
| trivy, syft, cosign | Seguridad de imágenes | `brew install trivy syft cosign` |
| gitleaks | Secretos en Git | `brew install gitleaks` |
| lefthook | Git hooks | vía `pnpm install` |
| kubeseal | Sealed Secrets | `brew install kubeseal` |
| yq, jq, gh | Utilidades | `brew install yq jq gh` |
| OpenTofu | IaC (Fase 7) | `brew install opentofu` |

Las versiones exactas se fijan en `.tool-versions`/`Makefile` en la Fase 1 y se actualizan con Renovate.

## 2. Plataforma en el clúster
| Componente | Rol | Fase |
|---|---|---|
| Argo CD | GitOps | 1 |
| Envoy Gateway + Gateway API CRDs | Entrada y división de tráfico | 1 |
| kube-prometheus-stack | Prometheus, Alertmanager, Grafana | 2 |
| OpenTelemetry Collector | Recolección OTLP | 2 |
| Loki, Tempo | Logs y trazas | 2 |
| Argo Rollouts (+ plugin Gateway API) | Canary y Blue-Green | 3 |
| OpenFeature Operator + flagd | Feature flags | 4 |
| cert-manager | TLS | 3 |
| CloudNativePG | PostgreSQL | 1 |
| Sealed Secrets | Secretos | 1 |
| Kyverno | Políticas de admisión | 5 |
| Istio o Linkerd (opcional) | Tráfico este-oeste | 7 |

## 3. Servicios SaaS (gratuitos)
GitHub (repos, Actions, GHCR, Projects), ClickUp (gestión de tareas, ya en uso).
