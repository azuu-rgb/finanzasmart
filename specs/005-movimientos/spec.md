# Feature Specification: Motor de movimientos

**Feature Branch**: `005-movimientos`

**Created**: 2026-11-16

**Status**: Draft

**Input**: Historias P2-01, P2-02, P2-03, P2-04 y P2-05 del documento `FinanzasSmart_Historias_Usuario_Persona1_Persona2.pdf`.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - [P2-01] Registrar un gasto (Priority: P1)

Como usuario con permiso de edición, quiero registrar un gasto con monto, categoría, cuenta y fecha, para saber en qué se va mi dinero.

**Origen**: CU-02 · **Estimación**: 5 pts · **Dependencias**: P1-01

**Why this priority**: Es la operación central del motor de transacciones; sin gastos no hay control, reportes ni proyecciones, y dispara las alertas de presupuesto (P1-04).

**Independent Test**: Desde el Dashboard, agregar un gasto de $400 en "Alimentación" con cuenta "Banco" (se descuenta el saldo y se confirma); guardar sin categoría (marca obligatorio y no guarda); registrar un gasto que lleva el presupuesto al umbral (genera alerta).

**Acceptance Scenarios**:

1. **Given** estar en el Dashboard, **When** se pulsa "+ Agregar movimiento", se elige Gasto, se escribe $400, categoría "Alimentación", cuenta "Banco" y se pulsa "Guardar", **Then** el sistema registra el gasto, descuenta el saldo de la cuenta y muestra la confirmación.
2. **Given** no haber elegido categoría, **When** se pulsa "Guardar", **Then** el sistema marca el campo obligatorio y no guarda.
3. **Given** un gasto que lleva el presupuesto al umbral, **When** se guarda, **Then** el sistema también genera la alerta de presupuesto.

---

### User Story 2 - [P2-02] Registrar un ingreso (Priority: P1)

Como usuario con permiso de edición, quiero registrar un ingreso con monto, fuente y fecha, para conocer mi dinero disponible y mis fuentes de ingreso.

**Origen**: CU-03 · **Estimación**: 3 pts · **Dependencias**: P1-01

**Why this priority**: Complementa el gasto para reflejar el saldo real y alimenta reportes y proyecciones; es esencial para que los saldos sean correctos.

**Independent Test**: En "Nuevo movimiento", elegir Ingreso, escribir $5,000 en "Salario" con cuenta "Banco" y guardar (suma al saldo y aparece en el historial); escribir monto 0 (mensaje de monto inválido).

**Acceptance Scenarios**:

1. **Given** el formulario "Nuevo movimiento", **When** se elige Ingreso, se escribe $5,000, categoría "Salario" y cuenta "Banco" y se pulsa "Guardar", **Then** el sistema suma el monto al saldo de la cuenta y lo muestra en el historial.
2. **Given** un monto de 0, **When** se pulsa "Guardar", **Then** el sistema muestra "El monto debe ser mayor a cero".

---

### User Story 3 - [P2-05] Consultar y filtrar el historial de movimientos (Priority: P1)

Como usuario autenticado, quiero consultar mis movimientos y filtrarlos por fecha, categoría, cuenta o tipo, para encontrar y revisar cualquier gasto o ingreso rápidamente.

**Origen**: CU-06 · **Estimación**: 5 pts · **Dependencias**: P2-01, P2-02

**Why this priority**: El historial es la vista principal del dinero y habilita la edición (P2-03), la eliminación (P2-04) y la analítica (P2-06/P2-07).

**Independent Test**: Con movimientos de varios meses, filtrar por categoría "Transporte" y rango del mes actual (ver solo esos, paginados y del más reciente al más antiguo); aplicar un filtro sin resultados (ver "No hay movimientos con estos filtros" y "Limpiar filtros").

**Acceptance Scenarios**:

1. **Given** movimientos de varios meses, **When** se filtra por categoría "Transporte" y el rango del mes actual, **Then** se ven solo esos movimientos, paginados y ordenados del más reciente al más antiguo.
2. **Given** que ningún movimiento cumple el filtro, **When** se aplica, **Then** se ve "No hay movimientos con estos filtros" y la opción "Limpiar filtros".

---

### User Story 4 - [P2-03] Editar un movimiento (Priority: P2)

Como usuario con permiso de edición, quiero corregir los datos de un movimiento ya registrado, para mantener mi historial correcto.

**Origen**: CU-04 · **Estimación**: 3 pts · **Dependencias**: P2-05

**Why this priority**: Mejora la exactitud del historial, pero requiere que exista la consulta (P2-05) para localizar el movimiento a editar.

**Independent Test**: Abrir el detalle de un gasto de $400, cambiarlo a $450 y guardar (se actualiza, incrementa su versión y se registra en la bitácora); simular una edición sobre un movimiento ya modificado por otro (avisa de conflicto y pide recargar).

**Acceptance Scenarios**:

1. **Given** el detalle de un gasto de $400, **When** se cambia el monto a $450 y se pulsa "Guardar", **Then** el sistema actualiza el movimiento, incrementa su versión y registra el cambio en la bitácora.
2. **Given** que otra persona modificó el movimiento antes, **When** se intenta guardar, **Then** el sistema avisa del conflicto y pide recargar.

---

### User Story 5 - [P2-04] Eliminar un movimiento (Priority: P2)

Como usuario con permiso de edición, quiero eliminar un movimiento registrado por error, para que mis saldos y reportes reflejen la realidad.

**Origen**: CU-05 · **Estimación**: 3 pts · **Dependencias**: P2-05

**Why this priority**: Mantiene la integridad de saldos y reportes ante errores, y depende de P2-05 para localizar el movimiento.

**Independent Test**: Abrir el detalle de un movimiento, pulsar "Eliminar" y confirmar (baja lógica, recalcula saldos y registra quién lo eliminó); pulsar "Eliminar" y luego "Cancelar" (permanece sin cambios).

**Acceptance Scenarios**:

1. **Given** el detalle de un movimiento, **When** se pulsa "Eliminar" y se confirma, **Then** el sistema lo da de baja (sin borrarlo físicamente), recalcula saldos y registra quién lo eliminó.
2. **Given** pulsar "Eliminar", **When** se elige "Cancelar" en la confirmación, **Then** el movimiento permanece sin cambios.

### Edge Cases

- Movimiento con monto que deja el saldo de la cuenta en negativo.
- Edición concurrente (control de versión / optimista).
- Eliminación de un movimiento vinculado a alertas o reportes ya generados.
- Paginación con filtros combinados y sin resultados.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: El sistema DEBE permitir registrar movimientos de tipo gasto e ingreso con monto, categoría, cuenta y fecha.
- **FR-002**: El sistema DEBE validar monto mayor a cero y categoría obligatoria.
- **FR-003**: El sistema DEBE actualizar el saldo de la cuenta al registrar un movimiento (suma en ingresos, resta en gastos).
- **FR-004**: El sistema DEBE listar los movimientos paginados y ordenados del más reciente al más antiguo.
- **FR-005**: El sistema DEBE permitir filtrar por fecha, categoría, cuenta y tipo.
- **FR-006**: El sistema DEBE mostrar un estado vacío y la opción de limpiar filtros cuando no hay resultados.
- **FR-007**: El sistema DEBE permitir editar un movimiento e incrementar su versión, registrando el cambio en la bitácora.
- **FR-008**: El sistema DEBE detectar conflictos de edición concurrente (control de versión).
- **FR-009**: El sistema DEBE permitir eliminar un movimiento mediante baja lógica con confirmación, recalculando saldos y registrando el autor de la baja.
- **FR-010**: El sistema DEBE registrar en auditoría quién registró, editó o eliminó cada movimiento.

### Key Entities *(include if feature involves data)*

- **Movimiento**: registro de gasto/ingreso con monto, tipo, fecha, categoría, cuenta y versión.
- **Categoría**: rubro al que se asigna el movimiento.
- **Cuenta financiera**: cuenta con saldo afectado por los movimientos.
- **Auditoría**: bitácora de creación, edición y baja de movimientos.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Un usuario registra un gasto o ingreso en menos de 1 minuto.
- **SC-002**: Los saldos de cuenta reflejan los movimientos inmediatamente tras cada operación.
- **SC-003**: El historial muestra resultados paginados y ordenados con filtros combinados en menos de 2 segundos.
- **SC-004**: El 100 % de las ediciones concurrentes se detectan y avisan del conflicto.
- **SC-005**: Toda eliminación queda registrada y el movimiento no se borra físicamente.

## Assumptions

- La edición usa control de concurrencia optimista (campo de versión).
- La eliminación es lógica (soft delete) para preservar trazabilidad.
- Los permisos de edición se rigen por el rol del usuario en el espacio.

## Referencia técnica de origen (del documento de historias)

| Historia | Contrato de API | Tablas involucradas |
|---|---|---|
| P2-01 | `POST /movimientos` (tipo GASTO) | movimiento, categoria, cuenta_financiera, auditoria |
| P2-02 | `POST /movimientos` (tipo INGRESO) | movimiento, categoria, cuenta_financiera |
| P2-03 | `PATCH /movimientos/{id}` (con versión) | movimiento, auditoria |
| P2-04 | `DELETE /movimientos/{id}` (baja lógica) | movimiento, auditoria |
| P2-05 | `GET /movimientos?categoria=&tipo=&desde=&hasta=&pagina=` | movimiento, categoria, cuenta_financiera |
