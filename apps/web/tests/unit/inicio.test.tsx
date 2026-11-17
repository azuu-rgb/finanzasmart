import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ salir: vi.fn(), listarPresupuestos: vi.fn(), listarMetas: vi.fn() }));
vi.mock('../../src/features/auth/AuthContext', () => ({
  useAuth: () => ({
    contexto: { usuario: { nombres: 'Ana' }, espacios: [] },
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
  });

  it('ofrece modificar el perfil y cierra el menú al navegar', () => {
    mostrarInicio();
    fireEvent.click(screen.getByRole('button', { name: 'Abrir opciones de perfil' }));
    fireEvent.click(screen.getByRole('link', { name: 'Modificar perfil' }));
    expect(screen.getByText('Perfil abierto')).toBeInTheDocument();
  });

  it('cierra las opciones con Escape', () => {
    mostrarInicio();
    fireEvent.click(screen.getByRole('button', { name: 'Abrir opciones de perfil' }));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('group', { name: 'Opciones de perfil' })).not.toBeInTheDocument();
  });

  it('cierra sesión y navega al acceso', async () => {
    mostrarInicio();
    fireEvent.click(screen.getByRole('button', { name: 'Abrir opciones de perfil' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }));
    expect(await screen.findByText('Sesión cerrada')).toBeInTheDocument();
    expect(mocks.salir).toHaveBeenCalledOnce();
  });
});
