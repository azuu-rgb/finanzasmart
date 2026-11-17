# Feature Specification: Cuentas y autenticación

**Feature Branch**: `001-cuentas-y-autenticacion`

**Created**: 2026-11-16

**Status**: Draft

**Input**: Historias P1-01 y P1-02 del documento `FinanzasSmart_Historias_Usuario_Persona1_Persona2.pdf`.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - [P1-01] Iniciar sesión (Priority: P1)

Como usuario registrado, quiero iniciar sesión con mi correo y contraseña, para acceder de forma segura a mis finanzas y a mi espacio personal o familiar.

**Origen**: CU-01 · **Estimación**: 5 pts · **Dependencias**: —

**Why this priority**: Es la puerta de entrada a todo el producto. Sin autenticación no se puede exponer ninguna otra funcionalidad, por lo que es el cimiento del MVP.

**Independent Test**: Con una cuenta activa, iniciar sesión con credenciales correctas muestra el Dashboard y crea una sesión; probar con credenciales incorrectas y con 5 fallos consecutivos cubre los caminos de error y bloqueo.

**Acceptance Scenarios**:

1. **Given** una cuenta activa con el correo "azu@correo.mx", **When** se escriben correo y contraseña correctos y se pulsa "Iniciar sesión", **Then** el sistema crea la sesión, registra el acceso en la bitácora y muestra el Dashboard.
2. **Given** la pantalla de inicio de sesión, **When** se escribe una contraseña incorrecta, **Then** el sistema muestra "Correo o contraseña incorrectos" sin indicar cuál falló y no inicia sesión.
3. **Given** 5 intentos consecutivos fallidos, **When** se intenta iniciar sesión por sexta vez, **Then** el sistema bloquea la cuenta 15 minutos e informa cuándo se podrá reintentar.

---

### User Story 2 - [P1-02] Actualizar perfil y contraseña (Priority: P2)

Como usuario autenticado, quiero editar mis datos personales y cambiar mi contraseña, para mantener mi información actualizada y proteger mi cuenta.

**Origen**: CU-14 · **Estimación**: 3 pts · **Dependencias**: P1-01

**Why this priority**: Aporta autogestión básica de la cuenta y seguridad, pero no es imprescindible para el primer uso del producto; se construye sobre la autenticación ya existente.

**Independent Test**: Con sesión iniciada, cambiar el nombre o la moneda preferida y guardar; cambiar la contraseña con la actual correcta (debe cerrar otras sesiones) y con la actual incorrecta (debe rechazarse).

**Acceptance Scenarios**:

1. **Given** la pantalla "Perfil", **When** se cambia el nombre o la moneda preferida y se pulsa "Guardar", **Then** el sistema guarda los cambios y muestra "Perfil actualizado".
2. **Given** la contraseña actual correcta y una nueva que cumple la política de seguridad, **When** se pulsa "Cambiar contraseña", **Then** el sistema guarda la nueva contraseña cifrada y cierra las otras sesiones activas.
3. **Given** una contraseña actual equivocada, **When** se pulsa "Cambiar contraseña", **Then** el sistema rechaza el cambio y mantiene la contraseña anterior.

### Edge Cases

- ¿Qué ocurre al usar un correo que no existe o una cuenta inactiva?
- ¿Qué sucede si el usuario se bloquea a sí mismo y solicita recuperar acceso (no hay historia de recuperación de contraseña en el alcance)?
- Cambio de contraseña concurrente en dos dispositivos.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: El sistema DEBE autenticar usuarios mediante correo y contraseña.
- **FR-002**: El sistema DEBE crear una sesión y registrar el acceso en la bitácora de auditoría al iniciar sesión.
- **FR-003**: El sistema DEBE responder de forma genérica ("Correo o contraseña incorrectos") sin revelar cuál de los dos campos falló.
- **FR-004**: El sistema DEBE bloquear la cuenta durante 15 minutos tras 5 intentos fallidos consecutivos e informar del momento de reintento.
- **FR-005**: El sistema DEBE permitir cerrar sesión (logout) y emitir tokens de refresco (refresh).
- **FR-006**: El sistema DEBE permitir al usuario autenticado editar sus datos personales (nombre, moneda preferida).
- **FR-007**: El sistema DEBE permitir cambiar la contraseña exigiendo la contraseña actual correcta y una nueva que cumpla la política de seguridad.
- **FR-008**: Al cambiar la contraseña, el sistema DEBE cerrar las demás sesiones activas y conservar la actual.
- **FR-009**: El sistema DEBE almacenar la contraseña de forma cifrada (nunca en claro).

### Key Entities *(include if feature involves data)*

- **Usuario**: cuenta de acceso (correo, contraseña cifrada, estado).
- **Perfil de usuario**: datos personales y moneda preferida asociados al usuario.
- **Sesión**: sesión activa de un usuario, con token de refresco y motivo de revocación.
- **Auditoría**: bitácora de eventos (accesos, cambios de perfil, cambios de contraseña).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Un usuario con credenciales válidas inicia sesión y ve el Dashboard en menos de 5 segundos.
- **SC-002**: El 100 % de los intentos con contraseña incorrecta muestran el mensaje genérico sin revelar el campo erróneo.
- **SC-003**: Tras 5 fallos consecutivos, el sexto intento queda bloqueado automáticamente.
- **SC-004**: El cambio de contraseña cierra el resto de sesiones activas en todos los casos.

## Assumptions

- Existe un flujo previo de registro y verificación de cuenta (no es una historia separada en el documento origen, pero es prerrequisito de P1-01).
- La política de seguridad de contraseña ya está definida a nivel de producto.
- La recuperación de contraseña queda fuera del alcance de esta fase.

## Referencia técnica de origen (del documento de historias)

| Historia | Contrato de API | Tablas involucradas |
|---|---|---|
| P1-01 | `POST /auth/login` · `POST /auth/refresh` · `POST /auth/logout` | usuario, sesion, auditoria |
| P1-02 | `PATCH /perfil` · `POST /perfil/contrasena` | perfil_usuario, usuario, sesion, auditoria |
