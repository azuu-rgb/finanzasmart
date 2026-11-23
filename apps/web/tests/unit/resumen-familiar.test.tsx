import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../src/shared/http/client';
import type { Espacio } from '../../src/features/auth/api';
import type { ResumenFamiliar } from '../../src/features/familia/api';

const mocks = vi.hoisted(() => ({
  obtenerResumenFamiliar: vi.fn(),
  useAuth: vi.fn(),
}));

vi.mock('../../src/features/familia/api', () => ({
  obtenerResumenFamiliar: mocks.obtenerResumenFamiliar,
}));
vi.mock('../../src/features/auth/AuthContext', () => ({ useAuth: mocks.useAuth }));

import ResumenFamiliarPage from '../../src/features/familia/ResumenFamiliarPage';

const espacioFamiliar: Espacio = {
  id: 'espacio-familia', tipo: 'FAMILIAR', moneda: 'MXN',
  familia_id: 'familia-id', familia_nombre: 'Familia Rodríguez', rol: 'ADMIN', codigo_familia: null,
};

const resumen: ResumenFamiliar = {
  mes: '2026-11', monedaCodigo: 'MXN', nombre: 'Familia Rodríguez',
  saldo: 1200, ingresos: 2000, gastos: 800, aportes: 1000,
  presupuestos: [{ id: 'p1', categoriaId: 'c1', categoriaNombre: 'Alimentación', limite: 1000, gastado: 500, porcentajeConsumo: 50 }],
  porIntegrante: [],
};

const resumenVacio: ResumenFamiliar = {
  mes: '2026-11', monedaCodigo: 'MXN', nombre: 'Familia Rodríguez',
  saldo: 0, ingresos: 0, gastos: 0, aportes: 0, presupuestos: [], porIntegrante: [],
};

function montar() {
  mocks.useAuth.mockReturnValue({
    contexto: {
      usuario: { id: 'usuario-1', correo: 'ana@correo.mx', nombres: 'Ana', apellidos: 'Pérez', telefono: null },
      espacios: [espacioFamiliar],
    },
  });
  return render(
    <MemoryRouter initialEntries={['/familia/familia-id/resumen']}>
      <Routes>
        <Route path="/familia/:id/resumen" element={<ResumenFamiliarPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.obtenerResumenFamiliar.mockResolvedValue(resumen);
});

describe('ResumenFamiliarPage', () => {
  it('muestra saldo, ingresos/gastos, presupuestos y aportes', async () => {
    montar();
    expect(await screen.findByRole('heading', { name: 'Saldo del hogar' })).toBeInTheDocument();
    expect(mocks.obtenerResumenFamiliar).toHaveBeenCalledWith('familia-id');
    expect(screen.getByRole('heading', { name: 'Ingresos y gastos' })).toBeInTheDocument();
    expect(screen.getByText('Alimentación')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Presupuestos del mes' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Aportes a metas' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver movimientos' }))
      .toHaveAttribute('href', '/movimientos?espacioId=espacio-familia');
  });

  it('muestra el estado vacío cuando no hay movimientos', async () => {
    mocks.obtenerResumenFamiliar.mockResolvedValue(resumenVacio);
    montar();
    expect(await screen.findByText(/Aún no hay movimientos este mes/)).toBeInTheDocument();
    expect(screen.getByText('No hay presupuestos este mes')).toBeInTheDocument();
  });

  it('muestra el error cuando no se tiene acceso', async () => {
    mocks.obtenerResumenFamiliar.mockRejectedValue(new ApiError(404, 'FAMILIA_NO_ENCONTRADA', 'No encontramos la familia'));
    montar();
    expect(await screen.findByRole('alert')).toHaveTextContent('No encontramos la familia');
  });
});
