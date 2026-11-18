# Quickstart: Motor de movimientos (005)

## Prerrequisitos

- Entorno con contenedores: `docker compose up -d --build` (PostgreSQL 16 + API + web + Mailpit).
- Dependencias: `pnpm install`.

## Escenarios de validación (end-to-end)

### P2-01 — Registrar gasto
1. `POST /movimientos` tipo `GASTO` (categoría "Alimentación", cuenta "Banco", `$400`) → `201`, el saldo de la cuenta se descuenta.
2. Enviar sin `categoriaId` → error de validación, no guarda.

### P2-02 — Registrar ingreso
1. `POST /movimientos` tipo `INGRESO` (categoría "Salario", cuenta "Banco", `$5,000`) → `201`, el saldo se suma.

### P2-05 — Historial
1. `GET /movimientos?espacioId=...&tipo=GASTO&desde=2026-11-01&hasta=2026-11-30` → lista paginada, ordenada del más reciente al más antiguo.
2. Filtro sin coincidencias → `items: []`, `total: 0`.

### P2-03 — Editar
1. `PATCH /movimientos/{id}` con `version` correcta → `200`, `version` + 1.
2. `PATCH` con `version` desactualizada → `409 CONFLICTO_VERSION`.

### P2-04 — Eliminar
1. `DELETE /movimientos/{id}` → `200`, desaparece del historial y el saldo se recalcula.
2. Repetir el `DELETE` → `409 MOVIMIENTO_ELIMINADO`.

## Pruebas automatizadas

```bash
pnpm --filter @finanzasmart/api test            # toda la suite
pnpm --filter @finanzasmart/api test movimientos  # solo movimientos
```

## Comprobar auditoría

```sql
SELECT entidad, accion, usuario_id, datos_despues
FROM auditoria
WHERE entidad = 'movimiento'
ORDER BY ocurrido_en DESC
LIMIT 10;
```
