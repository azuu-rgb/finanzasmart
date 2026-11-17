import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ salir: vi.fn(), listarPresupuestos: vi.fn(), listarMetas: vi.fn() }));
vi.mock('../../src/features/auth/AuthContext', () => ({
  useAuth: () => ({
    contexto: {
      usuario: { nombres: 'Ana' },
      espacios: [{ id: 'personal-1', tipo: 'PERSONAL', moneda: 'MXN' }],
    },
    salir: mocks.salir,
  }),
}));
vi.mock('../../src/features/presupuestos/api', () => ({ listarPresupuestos: mocks.listarPresupuestos }));
vi.mock('../../src/features/metas/api', () => ({ listarMetas: mocks.listarMetas }));

import InicioPage from '../../src/features/auth/pages/InicioPage';

function mostrarInicio() {
  return render(
    <MemoryRouter initialEntries={['/inicio']}>
      <Routes>
        <Route path="/inicio" element={<InicioPage />} />
        <Route path="/perfil" element={<p>Perfil abierto</p>} />
        <Route path="/login" element={<p>Sesión cerrada</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('InicioPage: menú de perfil', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.salir.mockResolvedValue(undefined);
    mocks.listarPresupuestos.mockResolvedValue([]);
    mocks.listarMetas.mockResolvedValue([]);
  });

  it('ofrece modificar el perfil y cierra el menú al navegar', async () => {
    mostrarInicio();
    await screen.findByRole('heading', { name: 'Tus metas' });
    fireEvent.click(screen.getByRole('button', { name: 'Abrir opciones de perfil' }));
    fireEvent.click(screen.getByRole('link', { name: 'Modificar perfil' }));
    expect(screen.getByText('Perfil abierto')).toBeInTheDocument();
  });

  it('cierra las opciones con Escape', async () => {
    mostrarInicio();
    await screen.findByRole('heading', { name: 'Tus metas' });
    fireEvent.click(screen.getByRole('button', { name: 'Abrir opciones de perfil' }));
    act(() => fireEvent.keyDown(document, { key: 'Escape' }));
    expect(screen.queryByRole('group', { name: 'Opciones de perfil' })).not.toBeInTheDocument();
  });

  it('cierra sesión y navega al acceso', async () => {
    mostrarInicio();
    fireEvent.click(screen.getByRole('button', { name: 'Abrir opciones de perfil' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }));
    expect(await screen.findByText('Sesión cerrada')).toBeInTheDocument();
    expect(mocks.salir).toHaveBeenCalledOnce();
  });

  it('cambia el mes desde el selector y recarga el presupuesto del período', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 10, 17, 10));
    mostrarInicio();
    await screen.findByRole('heading', { name: 'Tus metas' });
    const selector = screen.getByLabelText('Mes');
    fireEvent.click(selector);
    fireEvent.click(screen.getByRole('button', { name: 'Marzo 2026' }));

    expect(selector).toHaveTextContent('Marzo 2026');
    await waitFor(() => expect(mocks.listarPresupuestos).toHaveBeenCalledWith('personal-1', '2026-03'));
    fireEvent.click(screen.getByRole('button', { name: 'Mes anterior: Febrero 2026' }));
    expect(selector).toHaveTextContent('Febrero 2026');
    await waitFor(() => expect(mocks.listarPresupuestos).toHaveBeenCalledWith('personal-1', '2026-02'));
    await screen.findByRole('heading', { name: 'Tus metas' });
    vi.useRealTimers();
  });
});

describe('InicioPage: controles', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.listarPresupuestos.mockResolvedValue([]);
    mocks.listarMetas.mockResolvedValue([]);
  });

  it('cerrar sesión no se dispara dos veces', async () => {
    mocks.salir.mockReturnValue(new Promise(() => {}));
    mostrarInicio();
    await screen.findByRole('heading', { name: 'Tus metas' });
    fireEvent.click(screen.getByRole('button', { name: 'Abrir opciones de perfil' }));
    const boton = screen.getByRole('button', { name: 'Cerrar sesión' });
    fireEvent.click(boton);
    fireEvent.click(screen.getByRole('button', { name: 'Cerrando sesión…' }));
    expect(mocks.salir).toHaveBeenCalledTimes(1);
  });

  it('las flechas del mes nunca piden un periodo vacío o inválido', async () => {
    mostrarInicio();
    await screen.findByRole('heading', { name: 'Tus metas' });
    fireEvent.click(screen.getByRole('button', { name: /^Mes siguiente/ }));
    fireEvent.click(screen.getByRole('button', { name: /^Mes anterior/ }));
    await screen.findByRole('heading', { name: 'Tus metas' });
    for (const [, periodo] of mocks.listarPresupuestos.mock.calls) expect(periodo).toMatch(/^\d{4}-(0[1-9]|1[0-2])$/);
  });
});

describe('InicioPage: selector de mes legible', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 10, 17, 10));
    mocks.listarPresupuestos.mockResolvedValue([]);
    mocks.listarMetas.mockResolvedValue([]);
  });
  afterEach(() => vi.useRealTimers());

  it('muestra "Noviembre 2026" en el encabezado oscuro', async () => {
    mostrarInicio();
    await screen.findByRole('heading', { name: 'Tus metas' });
    const selector = screen.getByLabelText('Mes');
    expect(selector).toHaveTextContent('Noviembre 2026');
    expect(selector).toHaveAccessibleName('Mes Noviembre 2026');
    expect(selector.closest('.selector-mes')).toHaveClass('selector-mes--sobre-oscuro');
    expect(mocks.listarPresupuestos).toHaveBeenCalledWith('personal-1', '2026-11');
  });
});
