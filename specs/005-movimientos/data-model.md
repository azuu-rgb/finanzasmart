# Data Model: Motor de movimientos (005)

El modelo ya existe (migración `0001_esquema_inicial.sql`). Se documenta como referencia; **no hay cambios de esquema**.

## Movimiento (`movimiento`)

| Campo | Tipo | Reglas |
|---|---|---|
| `id` | uuid PK | `gen_random_uuid()` |
| `espacio_id` | uuid FK → `espacio_financiero` | obligatorio |
| `tipo` | varchar(13) | `INGRESO` \| `GASTO` \| `TRANSFERENCIA` |
| `monto` | numeric(14,2) | `> 0` |
| `moneda_codigo` | char(3) FK → `moneda` | obligatorio |
| `fecha_operacion` | date | obligatorio |
| `descripcion` | varchar(200) | opcional |
| `notas` | text | opcional |
| `categoria_id` | uuid FK → `categoria` | obligatorio en INGRESO/GASTO; NULL en TRANSFERENCIA |
| `cuenta_origen_id` | uuid FK → `cuenta_financiera` | obligatorio en GASTO |
| `cuenta_destino_id` | uuid FK → `cuenta_financiera` | obligatorio en INGRESO |
| `registrado_por` | uuid FK → `usuario` | obligatorio |
| `version` | integer | default 1; autoincrementada por `tg_movimiento_version` |
| `eliminado_en` / `eliminado_por` | timestamptz / uuid | baja lógica (ambos o ninguno, `ck_mov_baja`) |

**Restricción de estructura** (`ck_mov_estructura`):
- `INGRESO`: `cuenta_destino_id` sí, `cuenta_origen_id` no, `categoria_id` sí.
- `GASTO`: `cuenta_origen_id` sí, `cuenta_destino_id` no, `categoria_id` sí.
- `TRANSFERENCIA`: origen y destino distintos, sin categoría.

**Transiciones de estado**:
- Creación → activo (`version` = 1).
- Edición → `version` + 1 (trigger `fn_movimiento_version`; espacio y tipo inmutables).
- Eliminación → baja lógica (`eliminado_en` + `eliminado_por`).

**Integridad (FK compuestas)**: la categoría y las cuentas deben pertenecer al mismo `espacio_id` y `moneda_codigo` que el movimiento.

## Categoría (`categoria`)

`espacio_id`, `nombre` (único por espacio+tipo), `tipo` (`INGRESO`|`GASTO`), `categoria_padre_id`, `es_predeterminada`, `activa`. Las predeterminadas se siembran con `tg_espacio_categorias`.

## Cuenta financiera (`cuenta_financiera`)

`espacio_id`, `nombre` (único por espacio), `tipo` (`EFECTIVO`|`BANCARIA`|`TARJETA_CREDITO`|`AHORRO`|`BILLETERA_DIGITAL`), `moneda_codigo`, `saldo_inicial`, `activa`. Saldo actual derivado en `v_saldo_cuenta`.

## Auditoría (`auditoria`)

Particionada por mes, de solo inserción (`tg_auditoria_inmutable`). Captura `entidad`, `entidad_id`, `accion` (`CREAR`/`ACTUALIZAR`/`ELIMINAR`), `datos_antes`/`datos_despues`, `usuario_id` (vía `app.usuario_id`). El trigger `tg_aud_movimiento` registra automáticamente los cambios de `movimiento`.

## Vistas

- `v_saldo_cuenta`: `saldo_actual = saldo_inicial + Σ(destino: +monto, origen: −monto)` sobre movimientos no eliminados.

## Validación (capa de aplicación)

- `monto`: numérico, > 0, ≤ 999999999999.99, máx 2 decimales.
- `fechaOperacion`: `YYYY-MM-DD`, no futura.
- `categoriaId`: existente, activa, del mismo espacio, `tipo` coherente con el movimiento.
- `cuentaId`: existente, activa, del mismo espacio y moneda.
- `version`: obligatoria en PATCH; debe coincidir con la actual.
