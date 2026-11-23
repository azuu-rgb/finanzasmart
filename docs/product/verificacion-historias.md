# Verificación de historias — estado de implementación

**Fecha**: 2026-11-23 · **Método**: análisis estático de `main` y de las ramas remotas de `finanzasmart`.

Fuente de historias: `FinanzasSmart_Historias_Usuario_Persona1_Persona2.pdf` (17 historias, CU-01…CU-17).

## Resumen

| | Historias | Puntos |
|---|---|---|
| Implementadas | 17 / 17 | 77 / 77 |
| Pendientes | 0 / 17 | 0 / 77 |

## Estado por historia

| ID | Historia | Estado | Evidencia (en `main`) |
|---|---|---|---|
| P1-01 | Iniciar sesión | ✅ Implementada | `apps/api/src/modules/auth` (`POST /auth/login`, `/refresh`, `/logout`); tests `auth.login.spec.ts`; web `LoginPage`. Además incluye registro y verificación por código (prerrequisito no listado como historia aparte). |
| P1-02 | Actualizar perfil y contraseña | ✅ Implementada | `apps/api/src/modules/perfil` (`GET/PATCH /perfil`, `POST /perfil/contrasena`); tests `perfil.spec.ts`; web `PerfilPage`. |
| P1-03 | Crear presupuesto mensual | ✅ Implementada | `apps/api/src/modules/presupuestos` (`GET/POST /presupuestos`, `PATCH /presupuestos/{id}`, `GET /categorias`); tests `presupuestos.spec.ts`; web `PresupuestosPage`. |
| P1-04 | Recibir alerta de presupuesto | ✅ Implementada | `apps/api/src/modules/notificaciones` (`GET /notificaciones`, `PATCH /notificaciones/:id/leida`); se evalúan los presupuestos al registrar un GASTO (`movimientos.service.crear`) y se generan `alerta_presupuesto` (UMBRAL/EXCEDIDO) + `notificacion`; tests `notificaciones.spec.ts`; web `Campana` + `NotificacionesPage`. |
| P1-05 | Crear meta de ahorro | ✅ Implementada | `apps/api/src/modules/metas` (`GET/POST /metas`, `PATCH /metas/{id}`); tests `metas.spec.ts`; web `MetasPage`. |
| P1-06 | Registrar aporte a meta | ✅ Implementada | `apps/api/src/modules/metas` (`POST /metas/{id}/aportes`, `GET /metas/{id}`); tests `metas.spec.ts` (describe "P1-06 · Aportes a metas"). |
| P1-07 | Invitar a un integrante | ✅ Implementada | `apps/api/src/modules/familias` (`POST /familias`, `POST /familias/unirse` para unirse por código, `POST /familias/{id}/invitaciones`, `POST /invitaciones/{token}/aceptar`, cancelar, consultar); tests `familias.spec.ts` y `familias-unirse.spec.ts`; web `FamiliaPage`/`InvitacionPage`. |
| P1-08 | Consultar resumen familiar | ✅ Implementada | `apps/api/src/modules/familias` (`GET /familias/{id}/resumen`: saldo, ingresos, gastos, presupuestos y aportes del mes); tests `familias-resumen.spec.ts`; web `ResumenFamiliarPage` (`/familia/:id/resumen`). |
| P1-09 | Consultar movimientos como integrante | ✅ Implementada | Reutiliza el motor de movimientos (`GET /movimientos?espacioId=<familia>` con roles y `MOVIMIENTO_VER_TODOS`); enlace «Movimientos de la familia» desde `FamiliaPage`. |
| P2-01 | Registrar un gasto | ✅ Implementada | `apps/api/src/modules/movimientos` (`POST /movimientos`, tipo `GASTO`); tests `movimientos.spec.ts`; web `MovimientosPage`. |
| P2-02 | Registrar un ingreso | ✅ Implementada | Ídem (tipo `INGRESO`). |
| P2-03 | Editar un movimiento | ✅ Implementada | `PATCH /movimientos/{id}` con control de versión (conflicto 409). |
| P2-04 | Eliminar un movimiento | ✅ Implementada | `DELETE /movimientos/{id}` (baja lógica con `eliminado_en`/`eliminado_por`). |
| P2-05 | Consultar y filtrar historial | ✅ Implementada | `GET /movimientos` (paginación y filtros por categoría, tipo, cuenta y rango de fechas); visibilidad por rol. |
| P2-06 | Consultar reportes por categoría | ✅ Implementada | `apps/api/src/modules/reportes` (`GET /reportes/categorias`, `POST /reportes/exportar`); tests `reportes.spec.ts`; web `ReportesPage`. |
| P2-07 | Proyección de gastos futuros | ✅ Implementada | `apps/api/src/modules/analisis` (`GET /analisis/proyeccion`); tests `analisis.spec.ts`; web `AnalisisPage`. |
| P2-08 | Recibir recomendaciones inteligentes | ✅ Implementada | `apps/api/src/modules/analisis` (`GET /analisis/recomendaciones`, `PATCH /analisis/recomendaciones/:id/descartar`); web `AnalisisPage`. |

## Detalle técnico

Endpoints presentes hoy (controladores):

- `auth`: `registro`, `verificar`, `reenviar-codigo`, `login`, `refresh`, `logout`, `yo`
- `perfil`: `GET`, `PATCH`, `POST contrasena`
- `presupuestos`: `GET`, `POST`, `PATCH :id` · `categorias`: `GET`
- `metas`: `GET`, `GET :id`, `GET reportes`, `POST`, `PATCH :id`, `POST :id/aportes`
- `familias`: `POST`, `POST unirse`, `GET :id`, `GET :id/resumen`, `POST :id/invitaciones`, `POST :id/invitaciones/:invitacionId/cancelar` · `invitaciones`: `GET :token`, `POST :token/aceptar`
- `movimientos`: `GET`, `POST`, `PATCH :id`, `DELETE :id`
- `cuentas`: `GET`
- `reportes`: `GET categorias`, `POST exportar`
- `analisis`: `GET proyeccion`, `GET recomendaciones`, `PATCH recomendaciones/:id/descartar`
- `consejos`: `GET` (consejos de ahorro con IA vía Gemini, con respaldo por reglas; caché diaria en `consejo_ia`, migración 0005)
- `notificaciones`: `GET`, `PATCH :id/leida`
- plataforma: `healthz`, `readyz`, `version`

Base de datos: el esquema inicial (`apps/api/db/migrations/0001_esquema_inicial.sql`) define 25 tablas y las vistas `v_saldo_cuenta`, `v_consumo_presupuesto` y `v_progreso_meta`, que ya son utilizadas por presupuestos, metas, movimientos, reportes, análisis, notificaciones y el resumen familiar.

## Observaciones

- El código implementa **más** de lo que pide la historia P1-01 (añadió registro y verificación por correo como prerrequisito de "Iniciar sesión").
- P1-09 no añade un endpoint nuevo: reutiliza `GET /movimientos` (motor de P2-05) apuntando al espacio familiar, tal como se acordó en la planeación.
- Extra sobre P2-08: la sección "Consejos para ahorrar" de Análisis usa Gemini si existe `GEMINI_API_KEY`; si no, o si falla, muestra consejos calculados por reglas.
- P1-04 genera las alertas de forma síncrona dentro de la transacción del movimiento (sin job programado), suficiente para el MVP.
