import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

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
    mostrarInicio();
    const selector = screen.getByLabelText('Mes');
    await screen.findByText('Calculado con tus límites y consumo de presupuestos');
    fireEvent.change(selector, { target: { value: '2026-03' } });

    expect(selector).toHaveValue('2026-03');
    await waitFor(() => expect(mocks.listarPresupuestos).toHaveBeenCalledWith('personal-1', '2026-03'));
    fireEvent.change(selector, { target: { value: '2026-02' } });
    expect(selector).toHaveValue('2026-02');
    await waitFor(() => expect(mocks.listarPresupuestos).toHaveBeenCalledWith('personal-1', '2026-02'));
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

  it('ignora el mes vacío', async () => {
    mostrarInicio();
    await screen.findByText('Calculado con tus límites y consumo de presupuestos');
    await waitFor(() => expect(mocks.listarPresupuestos).toHaveBeenCalledTimes(1));
    fireEvent.change(screen.getByLabelText('Mes'), { target: { value: '' } });
    expect(mocks.listarPresupuestos).not.toHaveBeenCalledWith('personal-1', '');
  });
});
