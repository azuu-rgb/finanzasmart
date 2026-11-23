# FinanzasSmart — contexto del proyecto

## Quién y cómo trabajar
- Proyecto escolar (ITLalaguna, Ing. en Sistemas Computacionales) de dos personas: Azucena "Azu" Rodríguez Flores (GitHub `azuu-rgb`) y Miguel Álvarez Mallen (`MiguelAm14`).
- Responde en español, conciso y directo. Sin explicaciones de más. Si algo no está claro, pregunta una sola cosa.
- Nunca hagas commit ni push sin que te lo pida. Nunca uses `--no-verify`. Nunca imprimas ni pidas pegar secretos.
- Azu trabaja en la rama `azu/dev`; Miguel en `miguel/dev`. `main` es la rama estable. Render despliega `azu/dev`: cada push a esa rama sale a producción (https://finanzasmart.onrender.com).

## App
App de finanzas personales y familiares. Monorepo pnpm (pnpm 10.28.0; si no está instalado, usa `npx --yes pnpm@10.28.0 ...`; Node 24):
- `apps/api`: NestJS 11, SQL crudo con `pg` (sin ORM), Postgres 16.
- `apps/web`: React 18 + Vite + TypeScript.
- `apps/insights`, `packages/*`, `docs/` (ADR en `docs/adr`, guías en `docs/engineering`), `infrastructure/`.
- Local: `docker compose` (Postgres, Mailpit, api, web con nginx). Pruebas: jest (api) y vitest + Testing Library (web).

## Reglas de código
- Commits convencionales; scopes permitidos: web, api, insights, contract, telemetry, infra, ci, docs, deps, deploy, repo. Mensaje en una sola línea, en español. Hooks de lefthook: gitleaks, lint, commitlint.
- Migraciones en `apps/api/db/migrations`, numeradas; nunca edites una ya aplicada, crea la siguiente. Existen 0001 a 0004 o más; revisa antes de numerar.
- Permisos en la base: tablas `rol`, `permiso`, `rol_permiso`. ADMIN todo; EDITOR crea movimientos, edita los propios y gestiona metas; LECTOR solo ve. Presupuestos y family-invite son solo ADMIN. En espacio personal, el dueño puede todo.
- Espacios financieros: PERSONAL o FAMILIAR. Familia: código `FAM-XXXX-XXXX` (entra como EDITOR) más invitaciones por correo (7 días, token guardado como sha256).
- Toda escritura va en una transacción con `set_config('app.usuario_id', ...)` para que los triggers de auditoría registren al usuario.
- Errores de la API: código estable + mensaje en español (p. ej. `PRESUPUESTO_DUPLICADO`, `CATEGORIA_INVALIDA`). Validación con class-validator.
- Auth: Argon2id, JWT HS256 (access 15 min, claim `sid`), refresh en cookie httpOnly `fs_refresh` (SameSite=Strict, path configurable con `COOKIE_PATH`), rotación con detección de reutilización.
- Web: estilos en `shared/ui/estilos.css` y `shared/ui/graficos`; gráficos propios en SVG, sin librerías. Tokens: tinta `#12262a`, muted `#5b6b6e`, línea `#dfe5e5`, fondo `#f4f6f6`, dorado `#b98a3e` (solo rellenos) y `#8a5a12` (texto), éxito `#1f7a4d`, error `#b3261e`. Estado nunca solo por color; accesibilidad y mobile-first.
- Antes de dar algo por hecho: typecheck, test y build de api y web, y `git diff --check`.

## Historias (Azu = Persona 1)
Hechas: P1-01 login, P1-02 perfil y contraseña, P1-03 presupuestos, P1-05 metas, P1-06 aportes, P1-07 invitar integrantes. Pendientes: P1-04 alertas (depende de P2-01), P1-08 resumen familiar (P2-01, P2-02), P1-09 movimientos familiares (P2-05).
En curso: rediseño con gráficos y versión responsiva, y reportes por meta (página `/metas/reportes`).
Miguel (Persona 2): P2-01 registrar gasto, P2-02 ingreso, P2-03/04 editar y eliminar movimientos, P2-05 historial, P2-06 reportes, P2-07/08 análisis.

## Despliegue (gratis, sin Kubernetes por ahora)
- Render despliega la rama `azu/dev` (no `main`). Plan free, un solo servicio Docker (`Dockerfile.render` + `render.yaml`) que sirve la web y la API bajo `/api` con `SERVE_WEB=1`; Postgres en Neon (conexión directa, `sslmode=require`); correos por la API HTTPS de Brevo (`MAIL_DRIVER=brevo`).
- Variables (solo nombres; los valores van únicamente en el panel de Render): `DATABASE_URL`, `JWT_SECRET`, `CODE_PEPPER`, `BREVO_API_KEY`, `MAIL_FROM_EMAIL`, `MAIL_FROM_NAME`, `WEB_BASE_URL`, más `COOKIE_PATH=/api/auth`, `TRUST_PROXY=1`, `COOKIE_SECURE=true`.
- Limitaciones: la instancia duerme a los 15 min y tarda cerca de un minuto en despertar; Render bloquea SMTP, por eso Brevo. La clave de Brevo debe tener acceso completo y el bloqueo de IP estar desactivado.
- Guía: `docs/engineering/despliegue-render.md`.
- Kubernetes, Argo CD y GitOps (ADR en `docs/adr`) quedan para una fase posterior.

## Seguridad
- Nunca subas `.env`, `.env.local` ni claves. `.env.example` solo lleva valores de ejemplo. Ya hubo una fuga de contraseña SMTP en `.env.example` que se rotó: no se repite.