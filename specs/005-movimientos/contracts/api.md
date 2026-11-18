# Contracts: Motor de movimientos (005)

Base path: `/movimientos` (protegido con JWT; `Authorization: Bearer`). Todas las operaciones exigen acceso al `espacioId`.

## POST /movimientos — registrar gasto o ingreso

Body:

```json
{
  "espacioId": "uuid",
  "tipo": "GASTO",
  "monto": 400,
  "categoriaId": "uuid",
  "cuentaId": "uuid",
  "fechaOperacion": "2026-11-16",
  "descripcion": "Supermercado",
  "notas": "Compra semanal"
}
```

- `tipo`: `GASTO` | `INGRESO`.
- `cuentaId`: cuenta de origen (GASTO) o de destino (INGRESO).
- `fechaOperacion`, `descripcion`, `notas`: opcionales (fecha por defecto = hoy en `America/Mexico_City`).

Response `201 Created`:

```json
{
  "id": "uuid",
  "tipo": "GASTO",
  "monto": 400,
  "categoriaId": "uuid",
  "cuentaId": "uuid",
  "fechaOperacion": "2026-11-16",
  "version": 1,
  "saldoCuenta": 2600
}
```

Errores: `400 MONTO_INVALIDO` · `400 CATEGORIA_INVALIDA` · `400 CUENTA_INVALIDA` · `400 FECHA_INVALIDA` · `403 SIN_PERMISO` · `404 ESPACIO_NO_ENCONTRADO`.

## GET /movimientos — historial filtrado

Query: `espacioId` (obligatorio), `categoria`, `tipo`, `cuenta`, `desde`, `hasta`, `pagina` (base 1), `limite` (default 20, máx 100).

Response `200`:

```json
{
  "items": [
    {
      "id": "uuid",
      "tipo": "GASTO",
      "monto": 400,
      "fechaOperacion": "2026-11-16",
      "categoria": { "id": "uuid", "nombre": "Alimentación" },
      "cuenta": { "id": "uuid", "nombre": "Banco" },
      "integrante": "Azucena Rodríguez",
      "version": 2
    }
  ],
  "total": 42,
  "pagina": 1,
  "limite": 20
}
```

Orden: `fecha_operacion DESC, id DESC`. Sin resultados: `items: []`, `total: 0`.

Errores: `400 RANGO_FECHAS_INVALIDO` · `404 ESPACIO_NO_ENCONTRADO`.

## PATCH /movimientos/{id} — editar (con versión)

Body (al menos un campo editable + `version` obligatoria):

```json
{ "version": 1, "monto": 450, "descripcion": "Supermercado (actualizado)" }
```

Campos editables: `monto`, `categoriaId`, `cuentaId`, `fechaOperacion`, `descripcion`, `notas`.

Response `200`: movimiento actualizado con `version` incrementada.

Errores: `409 CONFLICTO_VERSION` (si `version` no coincide) · `409 MOVIMIENTO_ELIMINADO` · `404 MOVIMIENTO_NO_ENCONTRADO` · `403 SIN_PERMISO`.

## DELETE /movimientos/{id} — baja lógica

Response `200`:

```json
{ "id": "uuid", "eliminado": true }
```

Errores: `404 MOVIMIENTO_NO_ENCONTRADO` · `403 SIN_PERMISO` · `409 MOVIMIENTO_ELIMINADO`.

## Reglas de permiso

| Acción | Permiso requerido |
|---|---|
| Crear | `MOVIMIENTO_CREAR` (o dueño del espacio personal) |
| Editar / eliminar | `MOVIMIENTO_EDITAR_PROPIO` (propio) o `MOVIMIENTO_EDITAR_TODOS` (ajeno) |
| Ver historial | acceso al espacio (personal: dueño; familiar: miembro activo) |
