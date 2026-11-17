# Verificación de historias — estado de implementación

**Fecha**: 2026-11-16 · **Método**: análisis estático de `main` y de las ramas remotas de `finanzasmart` y `finanzasmart-gitops`.

Fuente de historias: `FinanzasSmart_Historias_Usuario_Persona1_Persona2.pdf` (17 historias, CU-01…CU-17).

## Resumen

| | Historias | Puntos |
|---|---|---|
| Implementadas | 6 / 17 | 24 / 77 |
| Pendientes | 11 / 17 | 53 / 77 |

## Estado por historia

| ID | Historia | Estado | Evidencia (en `main`) |
|---|---|---|---|
| P1-01 | Iniciar sesión | ✅ Implementada | `apps/api/src/modules/auth` (`POST /auth/login`, `/refresh`, `/logout`); tests `auth.login.spec.ts`; web `LoginPage`. Además incluye registro y verificación por código (prerrequisito no listado como historia aparte). |
| P1-02 | Actualizar perfil y contraseña | ✅ Implementada | `apps/api/src/modules/perfil` (`GET/PATCH /perfil`, `POST /perfil/contrasena`); tests `perfil.spec.ts`; web `PerfilPage`. |
| P1-03 | Crear presupuesto mensual | ✅ Implementada | `apps/api/src/modules/presupuestos` (`GET/POST /presupuestos`, `PATCH /presupuestos/{id}`, `GET /categorias`); tests `presupuestos.spec.ts`; web `PresupuestosPage`. |
| P1-04 | Recibir alerta de presupuesto | ⚠️ Pendiente | No hay endpoint `/notificaciones` ni generación de alertas. Solo existe el campo `umbral_alerta_pct` en presupuestos. |
| P1-05 | Crear meta de ahorro | ✅ Implementada | `apps/api/src/modules/metas` (`GET/POST /metas`, `PATCH /metas/{id}`); tests `metas.spec.ts`; web `MetasPage`. |
| P1-06 | Registrar aporte a meta | ✅ Implementada | `apps/api/src/modules/metas` (`POST /metas/{id}/aportes`, `GET /metas/{id}`); tests `metas.spec.ts` (describe "P1-06 · Aportes a metas"). |
| P1-07 | Invitar a un integrante | ✅ Implementada | `apps/api/src/modules/familias` (`POST /familias`, `POST /familias/{id}/invitaciones`, `POST /invitaciones/{token}/aceptar`, cancelar, consultar); tests `familias.spec.ts`; web `FamiliaPage`/`InvitacionPage`. |
| P1-08 | Consultar resumen familiar | ⚠️ Pendiente | No existe `GET /familias/{id}/resumen`. |
| P1-09 | Consultar movimientos como integrante | ⚠️ Pendiente | No existe `GET /familias/{id}/movimientos` ni motor de movimientos. |
| P2-01 | Registrar un gasto | ⚠️ Pendiente | No existe `POST /movimientos`. La tabla `movimiento` sí está en la migración `0001`, pero sin módulo ni endpoints. |
| P2-02 | Registrar un ingreso | ⚠️ Pendiente | Ídem (tipo INGRESO). |
| P2-03 | Editar un movimiento | ⚠️ Pendiente | No existe `PATCH /movimientos/{id}`. |
| P2-04 | Eliminar un movimiento | ⚠️ Pendiente | No existe `DELETE /movimientos/{id}`. |
| P2-05 | Consultar y filtrar historial | ⚠️ Pendiente | No existe `GET /movimientos`. |
| P2-06 | Consultar reportes por categoría | ⚠️ Pendiente | No existe `GET /reportes/categorias`. |
| P2-07 | Proyección de gastos futuros | ⚠️ Pendiente | No existe `GET /analisis/proyeccion`. |
| P2-08 | Recibir recomendaciones inteligentes | ⚠️ Pendiente | No existe `GET /analisis/recomendaciones`. |

## Detalle técnico

Endpoints presentes hoy (controladores):

- `auth`: `registro`, `verificar`, `reenviar-codigo`, `login`, `refresh`, `logout`, `yo`
- `perfil`: `GET`, `PATCH`, `POST contrasena`
- `presupuestos`: `GET`, `POST`, `PATCH :id` · `categorias`: `GET`
- `metas`: `GET`, `GET :id`, `POST`, `PATCH :id`, `POST :id/aportes`
- `familias`: `POST`, `GET :id`, `POST :id/invitaciones`, `POST :id/invitaciones/:invitacionId/cancelar` · `invitaciones`: `GET :token`, `POST :token/aceptar`
- plataforma: `healthz`, `readyz`, `version`

No hay controladores ni rutas para: `movimientos`, `reportes`, `notificaciones`, `resumen`, `analisis` (proyección/recomendaciones).

Base de datos: el esquema inicial (`apps/api/db/migrations/0001_esquema_inicial.sql`) ya define 25 tablas, incluidas `movimiento`, `notificacion`, `alerta_presupuesto`, `reporte_generado`, `recomendacion` y la vista `v_saldo_cuenta`. Es decir, el modelo de datos está preparado, pero no hay código que lo use para las historias pendientes.

## Revisión de ramas

Ramas remotas de `finanzasmart`:

| Rama | Estado frente a `main` |
|---|---|
| `main` | Todas las historias de Persona 1 ya fusionadas (P1-01…P1-07). |
| `origin/azu/dev` | 1 commit adelante: `11a3bf0 fix(api): registrar motivo de error de Brevo` (no es una historia). |
| `origin/feat/p1-01-auth`, `feat/p1-01-auth-web`, `feat/compose-local`, `feat/smtp-real`, `chore/codeowners` | Ya fusionadas a `main` (sin contenido nuevo). |

`finanzasmart-gitops`: solo `main` (+ rama `chore/codeowners` fusionada). Sin trabajo de Persona 2 en ningún lado.

**Conclusión de ramas**: no existe ninguna rama con trabajo de Persona 2 (P2-01…P2-08). Las historias pendientes no se han iniciado en ninguna rama.

## Observaciones

- El código implementa **más** de lo que pide la historia P1-01 (añadió registro y verificación por correo como prerrequisito de "Iniciar sesión").
- P1-06 está cubierta dentro del módulo de metas, aunque el README de la API la documenta agrupada con P1-05.
- El README/roadmap del repositorio siguen declarando "Fase 0", lo cual no refleja el avance real de producto (6 historias implementadas).
