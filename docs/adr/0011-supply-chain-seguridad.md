# ADR-0011: Seguridad de la cadena de suministro y política

- **Estado:** Aceptada
- **Fecha:** 2026-11-10
- **Decide:** Arquitectura (rol Software Architect / Tech Lead)

## Contexto
Un despliegue progresivo seguro también debe garantizar *qué* se despliega.

## Opciones evaluadas
- Solo escaneo en CI vs escaneo + firma + verificación en admisión (elegida).

## Decisión
Trivy (imágenes, IaC), Syft (SBOM), Cosign con firma keyless en CI y Kyverno para rechazar en el clúster imágenes sin firma, con tag `latest` o que corran como root. Pod Security Standards `restricted`, NetworkPolicies default-deny, gitleaks en pre-commit y CI, Renovate para dependencias.

## Consecuencias
+ Control de punta a punta: build → firma → admisión.
− Las políticas pueden bloquear despliegues legítimos; se introducen primero en modo `audit`.
