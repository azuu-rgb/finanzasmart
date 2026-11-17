# Specs de FinanzasSmart

Especificaciones de las 17 historias de usuario (`FinanzasSmart_Historias_Usuario_Persona1_Persona2.pdf`), generadas con [GitHub Spec Kit](https://github.com/github/spec-kit) (SDD).

Las 17 historias están agrupadas en 6 features. Cada `spec.md` sigue la plantilla de Spec Kit (User Scenarios & Testing, Requirements, Key Entities, Success Criteria, Assumptions) y conserva al final la referencia técnica de origen (contrato de API y tablas del documento).

## Índice de features

| # | Feature | Historias | Estado |
|---|---|---|---|
| 001 | [Cuentas y autenticación](001-cuentas-y-autenticacion/spec.md) | P1-01, P1-02 | ✅ Implementadas |
| 002 | [Presupuestos y alertas](002-presupuestos-y-alertas/spec.md) | P1-03, P1-04 | ⚠️ P1-03 hecha, P1-04 pendiente |
| 003 | [Metas de ahorro](003-metas-de-ahorro/spec.md) | P1-05, P1-06 | ✅ Implementadas |
| 004 | [Familia e invitaciones](004-familia-e-invitaciones/spec.md) | P1-07, P1-08, P1-09 | ⚠️ P1-07 hecha, P1-08/P1-09 pendientes |
| 005 | [Motor de movimientos](005-movimientos/spec.md) | P2-01…P2-05 | ⚠️ Pendientes |
| 006 | [Reportes y analítica](006-reportes-y-analitica/spec.md) | P2-06, P2-07, P2-08 | ⚠️ Pendientes |

Estado de implementación detallado y evidencia: [`../docs/product/verificacion-historias.md`](../docs/product/verificacion-historias.md).

## Cómo continuar (flujo Spec Kit)

Con Spec Kit instalado (integraciones `opencode` y `claude`), cada feature se puede llevar a plan y tareas:

```text
/speckit.plan     # plan técnico + contratos + modelo de datos
/speckit.tasks    # tareas accionables
/speckit.implement
/speckit.converge
```

Los comandos están disponibles en `.opencode/commands/` (OpenCode) y `.claude/skills/` (Claude Code). La constitución del proyecto está en `.specify/memory/constitution.md`.
