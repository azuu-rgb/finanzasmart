# ADR-0012: Entorno local: kind + Makefile; IaC en la nube diferida

- **Estado:** Aceptada
- **Fecha:** 2026-11-10
- **Decide:** Arquitectura (rol Software Architect / Tech Lead)

## Contexto
El laboratorio se ejecuta en macOS con Docker y kind. El costo y la complejidad de la nube no aportan al aprendizaje inicial.

## Opciones evaluadas
- minikube / k3d / **kind** (elegida, ya instalada y cercana a upstream).
- Cloud desde el inicio (EKS/GKE): costo y fricción prematuros.
- Tilt/Skaffold para el bucle interno: se evalúan en Fase 1 si el ciclo es lento.

## Decisión
Clúster kind de 3 nodos (1 control-plane + 2 workers) con puertos mapeados para el Gateway; `make` como interfaz única (`make cluster-up`, `make bootstrap`...). OpenTofu y un clúster gestionado quedan en la Fase 7; la elección del proveedor se decidirá por costo en ese momento (YAGNI deliberado).

## Consecuencias
+ Cero costo, reproducible.
− kind no reproduce balanceadores ni redes de nube; se documentan las diferencias.
