# Registro de decisiones de arquitectura (ADR)

Cada decisión relevante se documenta aquí **antes** de implementarse. Para cambiar una decisión se crea un ADR nuevo que reemplaza al anterior; nunca se reescribe la historia.

| ADR | Decisión |
|---|---|
| [0001](0001-repositorios.md) | Dos repositorios: monorepo de código + repo GitOps separado |
| [0002](0002-trunk-based-y-releases.md) | Trunk-based development, Conventional Commits y Release Please |
| [0003](0003-backend-nestjs.md) | Backend: Node.js 24 LTS + NestJS + TypeScript como monolito modular |
| [0004](0004-frontend-react.md) | Frontend: React + Vite + TypeScript, servido por nginx sin privilegios |
| [0005](0005-postgres-expand-contract.md) | Datos: PostgreSQL, Drizzle y migraciones expand/contract |
| [0006](0006-gateway-api-envoy.md) | Tráfico: Gateway API con Envoy Gateway (no ingress-nginx) |
| [0007](0007-argocd-argo-rollouts.md) | Entrega progresiva: Argo CD + Argo Rollouts |
| [0008](0008-feature-flags-openfeature.md) | Feature flags: OpenFeature + flagd |
| [0009](0009-observabilidad-otel.md) | Observabilidad: OpenTelemetry + Prometheus + Grafana + Loki + Tempo |
| [0010](0010-kustomize-helm.md) | Configuración declarativa: Kustomize para apps propias, Helm para terceros |
| [0011](0011-supply-chain-seguridad.md) | Seguridad de la cadena de suministro y política |
| [0012](0012-entorno-local-kind.md) | Entorno local: kind + Makefile; IaC en la nube diferida |
| [0013](0013-secretos.md) | Gestión de secretos: Sealed Secrets (laboratorio), External Secrets en producción real |
| [0014](0014-ci-github-actions.md) | CI: GitHub Actions con builds por componente y registro GHCR |

Plantilla: [0000-plantilla.md](0000-plantilla.md)
