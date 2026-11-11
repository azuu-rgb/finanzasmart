# Estrategia Git

Decisión base: [ADR-0001](../adr/0001-repositorios.md) (dos repos) y [ADR-0002](../adr/0002-trunk-based-y-releases.md) (trunk-based).

## 1. Repositorios
| Repo | Contenido | Quién lo modifica |
|---|---|---|
| `finanzasmart` | Código (`apps/`, `packages/`), IaC y herramientas locales, tests, docs | Desarrolladores |
| `finanzasmart-gitops` | Estado deseado del clúster: manifiestos, overlays, flags, dashboards, políticas | CI (bumps) y plataforma |

## 2. Ramas
- **`main`**: única rama permanente; siempre compilable, probada y desplegable.
- **Ramas de trabajo** (vida < 2 días, derivadas de `main`): `<tipo>/<CU-id>-<slug>`
  - Tipos: `feat`, `fix`, `refactor`, `perf`, `test`, `docs`, `ci`, `chore`, `hotfix`.
  - Ejemplo: `feat/CU-142-budget-alert-threshold`.
- **No hay `develop` ni `release/*` permanentes.** Los entornos se representan con carpetas (`overlays/`) en el repo GitOps, no con ramas.
- El trabajo incompleto se integra a `main` **detrás de un feature flag** (OFF).

## 3. Commits (Conventional Commits 1.0)
```text
<tipo>(<scope>): <descripción en imperativo, minúsculas, sin punto>

[cuerpo opcional: por qué, no qué]

[BREAKING CHANGE: ...]  [Refs: CU-142]
```
- **Tipos:** `feat`, `fix`, `perf`, `refactor`, `test`, `docs`, `build`, `ci`, `chore`, `revert`.
- **Scopes permitidos:** `web`, `api`, `insights`, `contract`, `telemetry`, `infra`, `ci`, `docs`, `deps`, `deploy`, `repo` (validados por commitlint).
- Ejemplos: `feat(api): add budget threshold alert` · `fix(web): handle empty transactions list` · `ci(repo): cache pnpm store`.
- `feat` → versión *minor*; `fix`/`perf` → *patch*; `BREAKING CHANGE` o `!` → *major*.
- Hooks locales (lefthook): commitlint en `commit-msg`, gitleaks y lint en `pre-commit`.

## 4. Pull Requests
1. Abrir como **Draft** pronto; marcar *Ready* cuando pase CI.
2. El **título del PR** es el mensaje del squash: debe cumplir Conventional Commits.
3. Tamaño objetivo: < 400 líneas cambiadas; si es mayor, dividir.
4. Mínimo **1 aprobación** de otra persona (CODEOWNERS); el autor no aprueba su propio PR.
5. Comentarios resueltos y CI verde antes de fusionar.
6. **Squash and merge**, historial lineal, borrar la rama.
7. Plantilla: [`PULL_REQUEST_TEMPLATE.md`](../../.github/PULL_REQUEST_TEMPLATE.md) (incluye checklist de compatibilidad N/N+1).

## 5. Protección de `main` (repo `finanzasmart`)
- Requerir PR (sin push directo, **también para administradores**).
- ≥ 1 aprobación; descartar aprobaciones obsoletas al empujar nuevos commits.
- Checks obligatorios: `commitlint`, `lint`, `typecheck`, `test`, `build`, `trivy`, `gitleaks`.
- Requerir ramas actualizadas, conversaciones resueltas e historial lineal.
- Prohibido force-push y borrado. Commits firmados recomendados.
- Cuando el equipo crezca: *merge queue*.

**Repo `finanzasmart-gitops`:** mismas reglas, más: la carpeta `overlays/prod` y `flags/prod` requieren aprobación de **ambos** CODEOWNERS; el bot de CI solo puede abrir PRs hacia `dev` (con auto-merge si los checks pasan).

## 6. Versionado
- **SemVer por componente** (`web`, `api`, `insights`) con **Release Please** (modo monorepo, `separate-pull-requests`).
- Tags: `web-v1.2.0`, `api-v1.4.3`. Cada merge a `main` actualiza un *Release PR* con changelog; fusionarlo crea el tag y el GitHub Release.
- **Imágenes:** tag inmutable `sha-<commit>` en cada build y, en releases, tag adicional semver. Nunca `latest`.
- **Contrato de API:** versionado en la ruta (`/v1`); cambios incompatibles requieren `/v2` y convivencia.
- **Esquema de BD:** migraciones numeradas, independientes de SemVer, siempre compatibles hacia atrás (expand/contract).

## 7. Releases y promoción
| Paso | Disparador | Resultado |
|---|---|---|
| 1. Merge a `main` | PR aprobado | CI construye, prueba, escanea, firma imagen `sha-…` |
| 2. Deploy a dev | CI abre PR de bump → auto-merge | Argo CD sincroniza `fs-dev` (rollout canary/blue-green) |
| 3. Promoción a staging | PR automático si dev está saludable | Validación + carga con k6 |
| 4. Promoción a prod | PR manual con 2 aprobaciones | Canary con análisis automático |
| 5. Release formal | Merge del Release PR | Tag SemVer + changelog |

**Hotfix:** como la promoción usa artefactos inmutables, lo normal es un `fix` regular con revisión acelerada a `main`. Si `main` contiene cambios no liberados y arriesgados, se crea `hotfix/<id>` desde el tag en producción, se promueve la imagen resultante y se hace *cherry-pick* a `main`. Es una excepción documentada, no el flujo estándar.

**Rollback:** `git revert` en el repo GitOps (definitivo) o `argo rollouts undo` (inmediato); ver [entrega progresiva](../architecture/02-entrega-progresiva.md#6-rollback-cuatro-niveles).
