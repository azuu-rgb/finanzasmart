# ADR-0003: Backend: Node.js 24 LTS + NestJS + TypeScript como monolito modular

- **Estado:** Aceptada
- **Fecha:** 2026-11-10
- **Decide:** Arquitectura (rol Software Architect / Tech Lead)

## Contexto
Se requiere un backend mantenible por un equipo pequeño que ya trabaja en TypeScript, con soporte de primer nivel para OpenTelemetry.

## Opciones evaluadas
- **Go**: excelente para cloud native, pero el equipo no lo domina y duplicaría lenguajes.
- **Spring Boot**: robusto, imagen y arranque más pesados para un laboratorio local.
- **NestJS (TypeScript)** (elegida): estructura modular opinada, DI, OpenAPI integrado, instrumentación OTel madura.
- Microservicios desde el día 1: complejidad operativa sin necesidad de negocio.

## Decisión
Un monolito modular (módulos: auth, transactions, budgets, goals, reports, accounts, notifications) desplegado como un servicio `api`, más un servicio `insights` (IA/recomendaciones) en la Fase 6 para tener un segundo servicio y practicar dependencias entre versiones. Arquitectura por capas dentro de cada módulo (domain / application / infrastructure / presentation).

## Consecuencias
+ Un lenguaje para web, api y contratos compartidos.
+ Dos servicios bastan para ejercicios de canary con dependencias sin pagar el costo de 10 microservicios.
− Node consume más memoria que Go; aceptable en el laboratorio.
