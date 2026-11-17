# Feature Specification: Reportes y analítica

**Feature Branch**: `006-reportes-y-analitica`

**Created**: 2026-11-16

**Status**: Draft

**Input**: Historias P2-06, P2-07 y P2-08 del documento `FinanzasSmart_Historias_Usuario_Persona1_Persona2.pdf`.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - [P2-06] Consultar reportes por categoría (Priority: P2)

Como usuario autenticado, quiero ver reportes de mis gastos e ingresos por categoría y periodo, para entender cómo se distribuye mi dinero.

**Origen**: CU-11 · **Estimación**: 5 pts · **Dependencias**: P2-01, P2-02

**Why this priority**: Aporta entendimiento agregado del gasto, y es base para las recomendaciones (P2-08); depende de que existan movimientos.

**Independent Test**: Con gastos en el periodo, elegir "Por categoría" y el mes actual (ver gráfico circular con distribución y porcentaje); pulsar "Exportar CSV" (descarga el archivo); generar reporte de un periodo sin datos (ver "Sin datos en el periodo").

**Acceptance Scenarios**:

1. **Given** gastos en el periodo, **When** se elige "Por categoría" y el mes actual, **Then** se ve un gráfico circular con la distribución y el porcentaje por categoría.
2. **Given** un reporte en pantalla, **When** se pulsa "Exportar CSV", **Then** se descarga un archivo con los mismos datos.
3. **Given** un periodo sin movimientos, **When** se genera el reporte, **Then** se ve "Sin datos en el periodo".

---

### User Story 2 - [P2-07] Proyección de gastos futuros (Priority: P3)

Como usuario con al menos un mes de historial, quiero ver una proyección de mis gastos de los próximos meses, para anticipar mi situación y planear mejor.

**Origen**: CU-12 · **Estimación**: 8 pts · **Dependencias**: P2-05

**Why this priority**: Es un diferenciador analítico, pero requiere historial suficiente y no es imprescindible para el valor básico del producto.

**Independent Test**: Con al menos 30 días de historial, abrir "Proyección" y elegir 3 meses (ver gráfico de línea con gasto proyectado y resumen en texto); con menos de 30 días (el sistema indica cuántos días faltan).

**Acceptance Scenarios**:

1. **Given** al menos 30 días de historial, **When** se abre la pestaña "Proyección" y se eligen 3 meses, **Then** se ve un gráfico de línea con el gasto proyectado y un resumen en texto.
2. **Given** menos de 30 días de datos, **When** se abre "Proyección", **Then** el sistema indica cuántos días faltan para poder proyectar.

---

### User Story 3 - [P2-08] Recibir recomendaciones inteligentes (Priority: P3)

Como usuario con al menos 30 días de movimientos, quiero recibir recomendaciones basadas en mis hábitos de gasto, para mejorar mis finanzas con consejos concretos.

**Origen**: CU-13 · **Estimación**: 8 pts · **Dependencias**: P2-05, P2-06

**Why this priority**: Es la capa de "inteligencia" del producto (valor aspiracional); depende de movimientos y reportes, y queda para el final del MVP.

**Independent Test**: Con un gasto en "Alimentación" que subió 25 % respecto al mes anterior, abrir "Recomendaciones" (ver tarjeta tipo "Reduce un 10 % tu gasto en Alimentación" con severidad); pulsar "Descartar" (desaparece de la lista pero queda guardada).

**Acceptance Scenarios**:

1. **Given** un gasto en "Alimentación" que subió 25 % respecto al mes anterior, **When** se abre "Recomendaciones", **Then** se ve una tarjeta como "Reduce un 10 % tu gasto en Alimentación" con su severidad.
2. **Given** una recomendación visible, **When** se pulsa "Descartar", **Then** desaparece de la lista pero queda guardada para trazabilidad.

### Edge Cases

- Reporte con mezcla de ingresos y gastos y categorías sin datos.
- Exportación de un reporte vacío o muy grande.
- Proyección con estacionalidad o datos atípicos.
- Recomendaciones duplicadas o descartadas que reaparecen.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: El sistema DEBE generar reportes de gastos e ingresos por categoría y periodo.
- **FR-002**: El sistema DEBE mostrar la distribución con porcentaje por categoría.
- **FR-003**: El sistema DEBE permitir exportar el reporte a CSV.
- **FR-004**: El sistema DEBE mostrar "Sin datos en el periodo" cuando no hay movimientos.
- **FR-005**: El sistema DEBE proyectar el gasto de los próximos meses a partir de al menos 30 días de historial.
- **FR-006**: El sistema DEBE indicar cuántos días faltan cuando el historial es insuficiente para proyectar.
- **FR-007**: El sistema DEBE generar recomendaciones basadas en hábitos de gasto con su severidad.
- **FR-008**: El sistema DEBE permitir descartar una recomendación manteniéndola guardada para trazabilidad.

### Key Entities *(include if feature involves data)*

- **Movimiento**: fuente de datos de reportes, proyecciones y recomendaciones.
- **Reporte generado**: reporte y exportación producidos para un periodo.
- **Recomendación**: consejo generado con severidad y estado (visible/descartada).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Un reporte por categoría se genera y muestra en menos de 2 segundos.
- **SC-002**: El CSV exportado contiene los mismos datos mostrados en pantalla.
- **SC-003**: La proyección se muestra cuando el historial supera 30 días y, en caso contrario, indica los días restantes.
- **SC-004**: Toda recomendación descartada queda registrada para trazabilidad.

## Assumptions

- Los reportes y la analítica usan los movimientos del espacio (personal o familiar) del usuario.
- La proyección y las recomendaciones requieren un mínimo de 30 días de historial.
- La analítica es descriptiva y basada en reglas en el MVP (la IA avanzada puede llegar después).

## Referencia técnica de origen (del documento de historias)

| Historia | Contrato de API | Tablas involucradas |
|---|---|---|
| P2-06 | `GET /reportes/categorias?desde=&hasta=` · `POST /reportes/exportar` | movimiento, mv_resumen_mensual, reporte_generado |
| P2-07 | `GET /analisis/proyeccion?meses=` | movimiento, recomendacion |
| P2-08 | `GET /analisis/recomendaciones` · `PATCH /analisis/recomendaciones/{id}/descartar` | recomendacion, movimiento |
