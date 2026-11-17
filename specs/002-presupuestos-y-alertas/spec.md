# Feature Specification: Presupuestos y alertas

**Feature Branch**: `002-presupuestos-y-alertas`

**Created**: 2026-11-16

**Status**: Draft

**Input**: Historias P1-03 y P1-04 del documento `FinanzasSmart_Historias_Usuario_Persona1_Persona2.pdf`.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - [P1-03] Crear presupuesto mensual (Priority: P1)

Como usuario con permiso de edición, quiero definir un límite de gasto mensual por categoría, para controlar cuánto gasto en cada rubro durante el mes.

**Origen**: CU-07 · **Estimación**: 5 pts · **Dependencias**: P1-01

**Why this priority**: Es la base de la planificación financiera del producto y habilita las alertas (P1-04). Sin presupuestos no hay control de gasto.

**Independent Test**: Desde la pantalla "Presupuestos", crear un presupuesto para una categoría en un mes sin presupuesto y comprobar que aparece con consumo 0 %; repetir la misma categoría/mes (debe rechazarse) y con límite 0 o negativo (debe rechazarse).

**Acceptance Scenarios**:

1. **Given** la pantalla "Presupuestos" sin presupuesto para "Alimentación" en noviembre, **When** se elige la categoría, se escribe un límite de $2,000 y se pulsa "Guardar", **Then** el sistema crea el presupuesto con consumo 0 % y umbral de alerta del 90 %.
2. **Given** un presupuesto existente de "Alimentación" para noviembre, **When** se intenta crear otro igual, **Then** el sistema lo rechaza e indica que ya existe uno para esa categoría y mes.
3. **Given** un límite de 0 o negativo, **When** se pulsa "Guardar", **Then** el sistema pide un monto mayor a cero.

---

### User Story 2 - [P1-04] Recibir alerta de presupuesto (Priority: P1)

Como usuario con presupuesto activo, quiero recibir una alerta cuando mi gasto se acerque o supere el límite, para corregir mis hábitos antes de excederme.

**Origen**: CU-08 · **Estimación**: 5 pts · **Dependencias**: P1-03, P2-01

**Why this priority**: Convierte el presupuesto en una herramienta activa de control; es una de las propuestas de valor centrales del producto. Depende del registro de gastos (P2-01) para dispararse.

**Independent Test**: Con un presupuesto de $1,000 y umbral 90 %, registrar un gasto que lleve el consumo a $920 (debe generar alerta de umbral) y otro que supere el 100 % (debe generar alerta de exceso); verificar que no se repita la alerta de umbral en el mismo mes sin cruzar el 100 %.

**Acceptance Scenarios**:

1. **Given** un presupuesto de "Entretenimiento" de $1,000 con umbral del 90 %, **When** se registra un gasto que lleva el consumo a $920, **Then** el sistema genera una alerta y la muestra en la campana y como notificación.
2. **Given** un consumo que ya superó el 100 %, **When** se registra otro gasto en esa categoría, **Then** el sistema registra la alerta de exceso en rojo y avisa a los usuarios del espacio.
3. **Given** una alerta de umbral ya recibida en el mes, **When** se registra otro gasto sin cruzar el 100 %, **Then** el sistema no envía una alerta duplicada.

### Edge Cases

- Gastos que cruzan el umbral y el 100 % en una misma operación.
- Presupuesto modificado (límite o umbral) con alertas ya generadas en el mes.
- Alertas en espacios familiares: ¿quién las recibe (todos los integrantes o solo el dueño/roles con permiso)?

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: El sistema DEBE permitir crear un presupuesto mensual por categoría con un límite monetario.
- **FR-002**: El sistema DEBE asignar un umbral de alerta por defecto del 90 % al crear un presupuesto.
- **FR-003**: El sistema DEBE rechazar presupuestos duplicados para la misma categoría y mes.
- **FR-004**: El sistema DEBE validar que el límite sea mayor a cero.
- **FR-005**: El sistema DEBE permitir actualizar el límite, el umbral o el estado de un presupuesto.
- **FR-006**: El sistema DEBE calcular el consumo del mes frente al límite.
- **FR-007**: El sistema DEBE generar una alerta al alcanzar el umbral y otra al superar el 100 %.
- **FR-008**: El sistema DEBE evitar alertas de umbral duplicadas dentro del mismo mes.
- **FR-009**: El sistema DEBE mostrar las alertas en la campana y como notificación, y permitir marcarlas como leídas.

### Key Entities *(include if feature involves data)*

- **Presupuesto**: límite mensual por categoría y espacio, umbral de alerta, periodo y estado.
- **Categoría**: rubro de gasto/ingreso asociado a un espacio.
- **Alerta de presupuesto**: aviso de umbral o exceso vinculado a un presupuesto.
- **Notificación**: mensaje entregado a un usuario (campana), con estado de lectura.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Un usuario crea un presupuesto en menos de 1 minuto.
- **SC-002**: El 100 % de los presupuestos duplicados (categoría + mes) son rechazados.
- **SC-003**: Toda operación que cruza el umbral o el 100 % genera exactamente una alerta (sin duplicados).
- **SC-004**: Las alertas son visibles en la campana en el momento en que se registra el gasto que las dispara.

## Assumptions

- Los gastos se registran a través del motor de movimientos (P2-01), que dispara el cálculo de alertas.
- En espacios familiares, las alertas de exceso se comunican a todos los usuarios del espacio (o según rol).
- El periodo presupuestal es mensual y coincide con el mes natural.

## Referencia técnica de origen (del documento de historias)

| Historia | Contrato de API | Tablas involucradas |
|---|---|---|
| P1-03 | `POST /presupuestos` · `GET /presupuestos` · `PATCH /presupuestos/{id}` | presupuesto, categoria, alerta_presupuesto |
| P1-04 | `GET /notificaciones` · `PATCH /notificaciones/{id}/leida` | alerta_presupuesto, notificacion, presupuesto |
