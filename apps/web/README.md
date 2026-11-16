# web
SPA React + Vite + TypeScript. Imagen servida por nginx sin privilegios, configuración en runtime (`config.json`). Estrategia de despliegue: **Blue-Green**. Ver [ADR-0004](../../docs/adr/0004-frontend-react.md).

## Presupuestos

La ruta autenticada `/presupuestos` permite elegir espacio y mes, crear presupuestos por categoría de gasto, editar sus límites y consultar el consumo mensual. La barra cambia a advertencia al alcanzar el umbral configurado y a excedido al llegar al 100 %.
