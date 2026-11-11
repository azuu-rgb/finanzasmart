# ADR-0006: Tráfico: Gateway API con Envoy Gateway (no ingress-nginx)

- **Estado:** Aceptada
- **Fecha:** 2026-11-10
- **Decide:** Arquitectura (rol Software Architect / Tech Lead)

## Contexto
Canary y Blue-Green necesitan dividir tráfico por peso o cabecera. El proyecto comunitario Ingress NGINX fue retirado en marzo de 2026, por lo que no se adopta en plataformas nuevas.

## Opciones evaluadas
- **Ingress NGINX**: retirado; descartado.
- **Istio**: cubre tráfico este-oeste, pero es pesado para un clúster kind y no se justifica solo para pesos en el borde.
- **Gateway API + Envoy Gateway** (elegida): estándar neutral, ligero, integrado con el plugin de Gateway API de Argo Rollouts.
- Traefik / Cilium / NGINX Gateway Fabric: alternativas válidas, menos referencias con Rollouts.

## Decisión
Gateway API (GatewayClass, Gateway, HTTPRoute) con Envoy Gateway como implementación. Argo Rollouts manipula los pesos del `HTTPRoute` mediante su plugin de Gateway API. El enrutamiento por cabecera (dark launch) se habilita como opt-in del plugin. Un service mesh (Istio o Linkerd) queda como módulo opcional de la Fase 7 para canary este-oeste (api → insights).

## Consecuencias
+ Sin deuda técnica por tecnología retirada.
− El sistema de plugins de Rollouts está documentado como alpha: se fija versión y checksum del plugin y se valida con secuencia de pesos 0/5/50/100 y caída del controlador (ejercicio E8).
