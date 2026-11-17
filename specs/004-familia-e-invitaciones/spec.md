# Feature Specification: Familia e invitaciones

**Feature Branch**: `004-familia-e-invitaciones`

**Created**: 2026-11-16

**Status**: Draft

**Input**: Historias P1-07, P1-08 y P1-09 del documento `FinanzasSmart_Historias_Usuario_Persona1_Persona2.pdf`.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - [P1-07] Invitar a un integrante (Priority: P1)

Como administrador de una familia, quiero invitar a otra persona a mi familia con un rol, para administrar las finanzas del hogar de forma colaborativa.

**Origen**: CU-15 · **Estimación**: 5 pts · **Dependencias**: P1-01

**Why this priority**: Habilita el modelo familiar (colaborativo) que diferencia al producto del ahorro individual; las historias P1-08 y P1-09 dependen de él.

**Independent Test**: Como ADMIN de "Rodríguez", invitar el correo de Miguel con rol EDITOR (se envía enlace de 7 días y, al aceptarlo, queda como integrante); abrir un enlace vencido (expira); intentar invitar con rol LECTOR (se impide por falta de permiso).

**Acceptance Scenarios**:

1. **Given** ser administrador de la familia "Rodríguez", **When** se escribe el correo de Miguel, se elige el rol EDITOR y se pulsa "Invitar", **Then** el sistema envía un enlace con vigencia de 7 días y, al aceptarlo, Miguel queda como integrante con ese rol.
2. **Given** un enlace con más de 7 días, **When** el invitado lo abre, **Then** el sistema muestra "La invitación expiró" y no lo agrega.
3. **Given** un rol LECTOR, **When** se intenta invitar a alguien, **Then** el sistema lo impide por falta de permiso.

---

### User Story 2 - [P1-08] Consultar resumen familiar (Priority: P2)

Como integrante de una familia, quiero ver el resumen financiero consolidado de la familia, para conocer la situación del hogar y decidir en conjunto.

**Origen**: CU-16 · **Estimación**: 5 pts · **Dependencias**: P1-07, P2-01, P2-02

**Why this priority**: Aporta la vista consolidada del hogar, pero requiere que ya existan miembros y movimientos registrados; por eso es posterior a P1-07 y a los movimientos.

**Independent Test**: Pertenecer a "Rodríguez" con movimientos registrados y abrir "Resumen familiar" (ver saldo, ingresos, gastos, presupuestos y aportes del mes); abrir el resumen sin movimientos (estado vacío); intentar abrirlo sin ser integrante (sin acceso).

**Acceptance Scenarios**:

1. **Given** pertenecer a la familia "Rodríguez" con movimientos registrados, **When** se abre "Resumen familiar", **Then** se ven saldo, ingresos, gastos, presupuestos y aportes del mes de todos los integrantes.
2. **Given** una familia sin movimientos, **When** se abre el resumen, **Then** se ve un estado vacío que invita a registrar el primero.
3. **Given** no ser integrante, **When** se intenta abrir el resumen, **Then** el sistema responde que no se tiene acceso.

---

### User Story 3 - [P1-09] Consultar movimientos como integrante (Priority: P2)

Como integrante de una familia, quiero consultar los movimientos del espacio familiar según mi rol, para dar seguimiento a los gastos del hogar con transparencia.

**Origen**: CU-17 · **Estimación**: 3 pts · **Dependencias**: P1-07, P2-05

**Why this priority**: Aporta transparencia sobre los movimientos del hogar, limitada por rol; depende de la consulta de movimientos (P2-05) y de la pertenencia familiar (P1-07).

**Independent Test**: Como EDITOR o LECTOR abrir los movimientos de la familia (ver lista con autor, fecha, categoría y monto); como LECTOR intentar editar o eliminar (solo se permite consultar).

**Acceptance Scenarios**:

1. **Given** ser integrante con rol EDITOR o LECTOR, **When** se abren los movimientos de la familia, **Then** se ve la lista con quién registró cada movimiento, fecha, categoría y monto.
2. **Given** un rol LECTOR, **When** se intenta editar o eliminar un movimiento, **Then** el sistema solo permite consultar.

### Edge Cases

- Invitación a un correo que ya pertenece a la familia o que no tiene cuenta.
- Roles que ven invitaciones pendientes frente a roles que no.
- Resumen familiar con presupuestos de varios meses o aportes sin movimientos asociados.
- Límite de miembros de la familia.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: El sistema DEBE permitir a un administrador crear una familia y convertirse en su primer integrante ADMIN.
- **FR-002**: El sistema DEBE permitir invitar a un correo con un rol (EDITOR o LECTOR) mediante un enlace de vigencia de 7 días.
- **FR-003**: El sistema DEBE impedir invitar a usuarios sin permiso (solo roles con permiso de invitación).
- **FR-004**: El sistema DEBE expirar las invitaciones no aceptadas tras 7 días.
- **FR-005**: El sistema DEBE permitir cancelar una invitación pendiente.
- **FR-006**: El sistema DEBE mostrar el resumen familiar consolidado (saldo, ingresos, gastos, presupuestos y aportes del mes).
- **FR-007**: El sistema DEBE mostrar un estado vacío cuando no hay movimientos.
- **FR-008**: El sistema DEBE restringir el resumen y los movimientos familiares a los integrantes del espacio.
- **FR-009**: El sistema DEBE limitar la edición/eliminación de movimientos según el rol del integrante.

### Key Entities *(include if feature involves data)*

- **Familia**: agrupación de usuarios con nombre y código de unión.
- **Miembro de familia**: vínculo usuario-familia con un rol (ADMIN/EDITOR/LECTOR).
- **Invitación de familia**: correo, rol, token y vencimiento de una invitación.
- **Espacio financiero**: espacio compartido (familiar) que agrupa cuentas, movimientos, presupuestos y metas.
- **Rol / permiso**: matriz de permisos (invitar, editar, consultar).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Un administrador invita a un integrante en menos de 1 minuto.
- **SC-002**: El 100 % de las invitaciones vencidas son rechazadas al abrir el enlace.
- **SC-003**: Ningún usuario sin permiso de invitación puede enviar invitaciones.
- **SC-004**: El resumen familiar refleja los movimientos del mes actual en tiempo real.
- **SC-005**: Los roles de solo lectura no pueden editar ni eliminar movimientos.

## Assumptions

- Los roles del espacio son ADMIN, EDITOR y LECTOR, con permisos definidos a nivel de producto.
- El resumen familiar consolida el mes natural actual.
- La invitación se acepta solo con la cuenta asociada al correo invitado.

## Referencia técnica de origen (del documento de historias)

| Historia | Contrato de API | Tablas involucradas |
|---|---|---|
| P1-07 | `POST /familias` · `POST /familias/{id}/invitaciones` · `POST /invitaciones/{token}/aceptar` | familia, miembro_familia, invitacion_familia, rol, espacio_financiero |
| P1-08 | `GET /familias/{id}/resumen` | espacio_financiero, movimiento, presupuesto, v_saldo_cuenta |
| P1-09 | `GET /familias/{id}/movimientos` | movimiento, miembro_familia, rol_permiso |
