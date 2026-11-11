# Observabilidad y SLOs

## Señales y flujo
Aplicaciones (SDK OpenTelemetry) → **OTel Collector** → Prometheus (métricas), Tempo (trazas), Loki (logs) → Grafana. Alertmanager notifica por webhook.

## Atributos obligatorios en toda señal
`service.name`, `service.version` (= tag de la imagen), `deployment.environment`, `k8s.namespace.name`, `k8s.pod.name`; en logs y trazas, `trace_id` y `span_id`. Sin `service.version` no se puede comparar canary vs stable.

## Logging
JSON estructurado a stdout (sin archivos), nivel configurable, **sin datos personales ni financieros** (se redactan `email`, montos de usuario en INFO), correlación por `trace_id`.

## Métricas
- **RED por servicio:** tasa de peticiones, errores y duración (histograma).
- **Saturación:** CPU, memoria, throttling, conexiones a BD.
- **Entrega:** estado del Rollout, duración de rollouts, rollbacks por semana, *change failure rate*.
- **Negocio (Fase 6):** movimientos registrados/min, alertas de presupuesto disparadas.

## SLOs iniciales (laboratorio)
| Servicio | SLI | Objetivo (30 días) |
|---|---|---|
| api | Disponibilidad: peticiones no-5xx / totales | 99.5 % |
| api | Latencia: p95 de `POST/GET` | < 300 ms |
| web | Disponibilidad del servicio estático | 99.5 % |

Alertas por **burn rate** multiventana (rápida y lenta). Las reglas viven en `finanzasmart-gitops/observability/`.

## Dashboards como código
Versionados en `finanzasmart-gitops/observability/dashboards/`:
1. *Service overview* (RED por versión).
2. *Canary vs Stable* (el dashboard clave del laboratorio).
3. *Rollouts / Argo* (estado y duración).
4. *Platform* (nodos, Gateway, Collector).
