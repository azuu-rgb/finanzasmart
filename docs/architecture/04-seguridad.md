# Seguridad y cadena de suministro

| Capa | Control | Herramienta |
|---|---|---|
| Código | Escaneo de secretos (pre-commit y CI), SAST básico | gitleaks, CodeQL |
| Dependencias | Actualizaciones automáticas, auditoría | Renovate, `pnpm audit` |
| Imagen | Base mínima, usuario no root, escaneo, SBOM | Trivy, Syft |
| Artefacto | Firma keyless con identidad de CI | Cosign (OIDC de GitHub) |
| Admisión | Solo imágenes firmadas, sin `latest`, sin root | Kyverno (primero en `audit`) |
| Pods | Pod Security Standards `restricted`, `readOnlyRootFilesystem`, sin privilegios | PSS + manifiestos |
| Red | NetworkPolicy *default deny* + reglas explícitas | NetworkPolicy |
| Transporte | TLS en el Gateway, certificados automáticos | cert-manager |
| Secretos | Cifrados en Git, rotación documentada | Sealed Secrets (→ External Secrets) |
| Identidad app | Contraseñas con Argon2id, JWT de vida corta + refresh, rate limiting | NestJS |
| Acceso | Principio de mínimo privilegio; RBAC de Argo CD por proyecto | Argo CD AppProjects |

**Datos financieros:** minimización de datos, cifrado en reposo en la BD, logs sin información sensible, borrado de cuenta como requisito futuro.

**Modelo de amenazas:** se elabora en la Fase 5 con STRIDE sobre el diagrama de contenedores.
