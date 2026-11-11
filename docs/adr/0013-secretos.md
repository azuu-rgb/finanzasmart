# ADR-0013: Gestión de secretos: Sealed Secrets (laboratorio), External Secrets en producción real

- **Estado:** Aceptada
- **Fecha:** 2026-11-10
- **Decide:** Arquitectura (rol Software Architect / Tech Lead)

## Contexto
GitOps exige que todo viva en Git, pero los secretos no pueden estar en claro.

## Opciones evaluadas
- SOPS+age: simple, requiere plugin en Argo CD.
- **Sealed Secrets** (elegida): cifrado asimétrico, una sola pieza en el clúster.
- External Secrets + Vault/Cloud KMS: la opción de producción; se añade en Fase 7.

## Decisión
Sealed Secrets en el laboratorio; la clave privada del controlador se respalda fuera de Git. Documentada la ruta de migración a External Secrets.

## Consecuencias
+ Secretos cifrados versionados en el repo GitOps.
− La rotación de la clave del controlador es un procedimiento manual (runbook).
