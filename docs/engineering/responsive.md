# Diseño responsivo de la aplicación web

## Breakpoints

Los cuatro límites viven como variables CSS en `apps/web/src/shared/ui/estilos.css`. El hook `useMediaQuery` de `apps/web/src/shared/ui/useMediaQuery.ts` lee esas variables y crea las consultas `matchMedia`; el layout activo se refleja en `data-breakpoint` en el elemento raíz.

| Diseño | Ancho |
| --- | --- |
| Móvil | Menos de 640 px |
| Tableta | 640–1023 px |
| Escritorio | Desde 1024 px |
| Escritorio ancho | Desde 1440 px |

El contenido se mantiene en una columna centrada de hasta 480 px en móvil. Tableta usa dos columnas cuando la pantalla lo permite y conserva la navegación inferior. En escritorio se muestra una barra lateral fija de 240 px, y el contenido usa una rejilla de 12 columnas con ancho máximo de 1120 px. En escritorio ancho, las metas pueden ocupar tres columnas.

## Navegación y formularios

La navegación inferior muestra Inicio, Presupuestos, Metas y Familia en móvil y tableta. En Inicio, el botón de perfil del encabezado abre las opciones para modificar el perfil o cerrar sesión. Desde 1024 px cambia a una barra lateral con los cuatro destinos principales, Mi perfil y Cerrar sesión, anclado al pie del menú. La ruta actual se marca con `aria-current="page"`.

Los formularios que se presentan como diálogos usan `<dialog>`: hoja inferior en móvil y diálogo centrado de hasta 520 px en pantallas mayores. Se puede cerrar con Escape, el foco inicial va al primer control y el foco de teclado se mantiene dentro del diálogo. En navegadores sin `showModal()`, se conserva el comportamiento modal con control de foco y Escape.

## Cómo probar

1. Instala dependencias con `npx --yes pnpm@10.28.0 install` si aún no existen.
2. Ejecuta `npx --yes pnpm@10.28.0 --filter @finanzasmart/web dev`.
3. En las herramientas de desarrollo del navegador, prueba anchos de 390 × 844, 768 × 1024, 1280 × 800 y 1440 × 900. Comprueba también un ancho de 320 px y zoom del navegador al 200 %.
4. Recorre las pantallas con teclado: usa «Saltar al contenido», Tab/Mayús+Tab, confirma `aria-current` en la navegación y cierra cada diálogo con Escape.
5. Para dispositivos reales, abre el servidor desde la misma red local y prueba Safari en iPhone/iPad y Chrome en Android, incluyendo la navegación con áreas seguras y los formularios numéricos.
6. Ejecuta las pruebas y la compilación con `npx --yes pnpm@10.28.0 --filter @finanzasmart/web test`, `typecheck` y `build`.

El proyecto no incluye Playwright; las verificaciones automatizadas de breakpoints y diálogos se realizan con Vitest y un `matchMedia` simulado. Las pruebas unitarias no sustituyen la comprobación en dispositivos y navegadores reales.
