# Feature Specification: Metas de ahorro

**Feature Branch**: `003-metas-de-ahorro`

**Created**: 2026-11-16

**Status**: Draft

**Input**: Historias P1-05 y P1-06 del documento `FinanzasSmart_Historias_Usuario_Persona1_Persona2.pdf`.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - [P1-05] Crear meta de ahorro (Priority: P2)

Como usuario con permiso de edición, quiero crear una meta con monto objetivo y fecha límite, para ahorrar con un propósito claro.

**Origen**: CU-09 · **Estimación**: 3 pts · **Dependencias**: P1-01

**Why this priority**: Aporta planificación a mediano plazo y motivación de ahorro, pero el producto sigue siendo útil sin ella; es complementaria al núcleo de presupuestos y movimientos.

**Independent Test**: Desde "Metas", crear "Laptop" con objetivo $10,000 y fecha futura (aparece en "Mis metas" con progreso 0 %); intentar con objetivo 0 o fecha pasada (debe mostrar errores y no crear).

**Acceptance Scenarios**:

1. **Given** la pantalla "Metas", **When** se escribe "Laptop", un objetivo de $10,000 y una fecha futura y se pulsa "Crear meta", **Then** el sistema la agrega a "Mis metas" con una barra de progreso en 0 %.
2. **Given** un objetivo de 0 o una fecha ya pasada, **When** se pulsa "Crear meta", **Then** el sistema muestra los errores y no crea la meta.

---

### User Story 2 - [P1-06] Registrar aporte a meta (Priority: P2)

Como usuario con una meta activa, quiero registrar aportes a mi meta de ahorro, para ver mi avance y mantener la motivación.

**Origen**: CU-10 · **Estimación**: 3 pts · **Dependencias**: P1-05

**Why this priority**: Da sentido a la meta (sin aportes no hay avance), y su valor depende de que exista P1-05.

**Independent Test**: Con la meta "Laptop" en 0 %, registrar un aporte de $2,500 (avance 25 % y falta $7,500); registrar el aporte final que completa el objetivo (se marca LOGRADA con felicitación); intentar un aporte de 0 (se rechaza).

**Acceptance Scenarios**:

1. **Given** una meta "Laptop" con avance de 0 %, **When** se registra un aporte de $2,500, **Then** el sistema actualiza el avance a 25 % y muestra lo que falta ($7,500).
2. **Given** que faltan $500 para el objetivo, **When** se registra un aporte de $500, **Then** el sistema marca la meta como LOGRADA y muestra un mensaje de felicitación.
3. **Given** un monto de 0, **When** se pulsa "Aportar", **Then** el sistema pide un monto mayor a cero.

### Edge Cases

- Aporte que supera el monto faltante (¿se registra el excedente o se recorta?).
- Aportes a una meta cancelada o lograda (debe ser de solo lectura).
- Múltiples aportes el mismo día.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: El sistema DEBE permitir crear una meta con nombre, monto objetivo y fecha límite futura.
- **FR-002**: El sistema DEBE rechazar metas con objetivo 0 o fecha límite pasada.
- **FR-003**: El sistema DEBE mostrar el progreso de cada meta como porcentaje y monto acumulado.
- **FR-004**: El sistema DEBE permitir registrar aportes a una meta activa.
- **FR-005**: El sistema DEBE rechazar aportes de monto 0 o negativo.
- **FR-006**: El sistema DEBE marcar la meta como LOGRADA al alcanzar o superar el objetivo.
- **FR-007**: El sistema DEBE impedir modificaciones o aportes a metas canceladas o logradas.
- **FR-008**: El sistema DEBE permitir pausar o cancelar una meta activa.

### Key Entities *(include if feature involves data)*

- **Meta de ahorro**: objetivo, fecha límite, estado (activa/pausada/cancelada/lograda) y espacio.
- **Aporte a meta**: monto, fecha y nota, asociado a una meta.
- **Cuenta financiera**: cuenta de la que se vincula el ahorro (referencia).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Un usuario crea una meta en menos de 1 minuto.
- **SC-002**: El avance mostrado coincide exactamente con la suma de aportes no anulados sobre el objetivo.
- **SC-003**: Toda meta que alcanza o supera el objetivo se marca LOGRADA automáticamente.
- **SC-004**: El 100 % de los aportes inválidos (≤ 0) son rechazados.

## Assumptions

- El aporte no crea ni enlaza un movimiento en el historial (según la definición del documento origen).
- La fecha por defecto de un aporte es el día actual en la zona horaria del usuario (`America/Mexico_City`).
- Las metas son por espacio (personal o familiar), con permisos de edición por rol.

## Referencia técnica de origen (del documento de historias)

| Historia | Contrato de API | Tablas involucradas |
|---|---|---|
| P1-05 | `POST /metas` · `GET /metas` · `PATCH /metas/{id}` | meta_ahorro, cuenta_financiera |
| P1-06 | `POST /metas/{id}/aportes` · `GET /metas/{id}` | aporte_meta, meta_ahorro |
