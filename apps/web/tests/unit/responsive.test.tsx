import { StrictMode } from 'react';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ salir: vi.fn() }));
vi.mock('../../src/features/auth/AuthContext', () => ({
  useAuth: () => ({ salir: mocks.salir }),
}));

import { NavegacionInferior } from '../../src/shared/ui/graficos';
import { DialogoResponsivo } from '../../src/shared/ui/DialogoResponsivo';
import { useMediaQuery } from '../../src/shared/ui/useMediaQuery';

let ancho = 390;
const oyentes = new Set<() => void>();

function cumple(consulta: string) {
  const min = consulta.match(/min-width:\s*(\d+)px/)?.[1];
  const max = consulta.match(/max-width:\s*(\d+)px/)?.[1];
  return (!min || ancho >= Number(min)) && (!max || ancho <= Number(max));
}

function configurarMediaQuery() {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: vi.fn((media: string): MediaQueryList => {
      const callbacks = new Map<EventListenerOrEventListenerObject, () => void>();
      return {
        media,
        get matches() { return cumple(media); },
        onchange: null,
        addEventListener: (_tipo: string, listener: EventListenerOrEventListenerObject) => {
          const notificar = () => {
            if (typeof listener === 'function') listener(new Event('change') as MediaQueryListEvent);
            else listener.handleEvent(new Event('change') as MediaQueryListEvent);
          };
          oyentes.add(notificar);
          callbacks.set(listener, notificar);
        },
        removeEventListener: (_tipo: string, listener: EventListenerOrEventListenerObject) => {
          const notificar = callbacks.get(listener);
          if (notificar) oyentes.delete(notificar);
          callbacks.delete(listener);
        },
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(() => true),
      };
    }),
  });
}

function cambiarAncho(nuevoAncho: number) {
  ancho = nuevoAncho;
  oyentes.forEach((notificar) => notificar());
}

beforeEach(() => {
  ancho = 390;
  oyentes.clear();
  mocks.salir.mockResolvedValue(undefined);
  document.documentElement.style.setProperty('--breakpoint-mobile-max', '639px');
  document.documentElement.style.setProperty('--breakpoint-tablet-min', '640px');
  document.documentElement.style.setProperty('--breakpoint-tablet-max', '1023px');
  document.documentElement.style.setProperty('--breakpoint-desktop-min', '1024px');
  document.documentElement.style.setProperty('--breakpoint-wide-min', '1440px');
  configurarMediaQuery();
});

describe('useMediaQuery', () => {
  it('responde a cambios de ancho usando los valores CSS de los breakpoints', async () => {
    const { result } = renderHook(() => useMediaQuery('tablet'));
    expect(result.current).toBe(false);
    act(() => cambiarAncho(768));
    await waitFor(() => expect(result.current).toBe(true));
    act(() => cambiarAncho(1024));
    await waitFor(() => expect(result.current).toBe(false));
    expect(window.matchMedia).toHaveBeenCalledWith('(min-width: 640px) and (max-width: 1023px)');
  });

  it.each([
    [390, 'mobile'],
    [639, 'mobile'],
    [640, 'tablet'],
    [768, 'tablet'],
    [1023, 'tablet'],
    [1024, 'desktop'],
    [1280, 'desktop'],
    [1439, 'desktop'],
    [1440, 'wide'],
  ])('selecciona la navegación adecuada a %ipx (%s)', async (viewport, layout) => {
    cambiarAncho(viewport);
    const { container } = render(<MemoryRouter><NavegacionInferior /></MemoryRouter>);
    await waitFor(() => expect(document.documentElement).toHaveAttribute('data-breakpoint', layout));
    if (viewport < 1024) {
      expect(container.querySelector('.navegacion-inferior')).toBeInTheDocument();
      expect(container.querySelector('.menu-lateral')).not.toBeInTheDocument();
      expect(screen.getAllByRole('link', { name: 'Familia' })).toHaveLength(1);
      expect(screen.queryByRole('link', { name: 'Perfil' })).not.toBeInTheDocument();
    } else {
      expect(container.querySelector('.menu-lateral')).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Mi perfil' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Cerrar sesión' })).toBeInTheDocument();
      expect(screen.queryByRole('link', { name: 'Perfil' })).not.toBeInTheDocument();
    }
  });
});

describe('DialogoResponsivo', () => {
  it('se abre como diálogo modal y Escape lo cierra', async () => {
    const alCerrar = vi.fn();
    render(<StrictMode><DialogoResponsivo abierto alCerrar={alCerrar} titulo="Crear elemento">
      <label htmlFor="modal-campo">Nombre</label><input id="modal-campo" />
    </DialogoResponsivo></StrictMode>);

    const dialogo = await screen.findByRole('dialog', { name: 'Crear elemento' });
    expect(dialogo).toHaveAttribute('aria-modal', 'true');
    fireEvent.keyDown(dialogo, { key: 'Escape' });
    expect(alCerrar).toHaveBeenCalledTimes(1);
  });

  it('mantiene el foco dentro del diálogo al tabular desde el último control', async () => {
    render(<StrictMode><DialogoResponsivo abierto alCerrar={vi.fn()} titulo="Crear elemento">
      <button type="button">Último control</button>
    </DialogoResponsivo></StrictMode>);
    const dialogo = await screen.findByRole('dialog', { name: 'Crear elemento' });
    const ultimo = screen.getByRole('button', { name: 'Último control' });
    ultimo.focus();
    fireEvent.keyDown(ultimo, { key: 'Tab' });
    expect(screen.getByRole('button', { name: 'Cerrar diálogo' })).toHaveFocus();
  });
});
