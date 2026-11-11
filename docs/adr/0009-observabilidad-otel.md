# ADR-0009: Observabilidad: OpenTelemetry + Prometheus + Grafana + Loki + Tempo

- **Estado:** Aceptada
- **Fecha:** 2026-11-10
- **Decide:** Arquitectura (rol Software Architect / Tech Lead)

## Contexto
El análisis automático de un canary solo es tan bueno como las métricas que lo alimentan; además necesitamos correlacionar métricas, logs y trazas por versión.

## Opciones evaluadas
- Vendor SaaS (Datadog, New Relic): costo y opacidad.
- **Stack Grafana OSS + OpenTelemetry** (elegida): estándar abierto y reproducible en local.
- Exporters propietarios por servicio: descartado por acoplamiento.

## Decisión
Las apps emiten OTLP (métricas, trazas, logs estructurados JSON con `trace_id`) a un OTel Collector. Prometheus (kube-prometheus-stack) para métricas y alertas, Tempo para trazas, Loki para logs, Grafana para visualización. Todas las señales llevan `service.version` y `deployment.environment` para comparar canary vs stable.

## Consecuencias
+ Un solo punto de instrumentación; backends intercambiables.
− Consumo de recursos en kind; se ajustan retenciones y límites.
