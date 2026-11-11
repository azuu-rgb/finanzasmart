# Contribuir

1. Toma una tarea de ClickUp y crea la rama: `git switch -c feat/CU-123-descripcion-corta`.
2. Commits con Conventional Commits (`feat(api): ...`); los hooks los validan.
3. Abre un PR *Draft* pronto; usa la plantilla y cumple el checklist (compatibilidad N/N+1, flags, tests, observabilidad, docs).
4. Necesitas CI verde y 1 aprobación. Se fusiona con *squash*.
5. Decisión técnica relevante → ADR en `docs/adr/`.

Reglas completas: [`docs/engineering/git-strategy.md`](docs/engineering/git-strategy.md) y [`docs/engineering/convenciones.md`](docs/engineering/convenciones.md).
