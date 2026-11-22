import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Espacio } from '../../src/features/auth/api';

const mocks = vi.hoisted(() => ({
  obtenerReporteCategorias: vi.fn(),
  exportarReporte: vi.fn(),
  useAuth: vi.fn(),
}));

vi.mock('../../src/features/reportes/api', () => ({
  obtenerReporteCategorias: mocks.obtenerReporteCategorias,
  exportarReporte: mocks.exportarReporte,
}));
vi.mock('../../src/features/auth/AuthContext', () => ({ useAuth: mocks.useAuth }));

import ReportesPage from '../../src/features/reportes/ReportesPage';

const espacioPersonal: Espacio = {
  id: 'espacio-personal', tipo: 'PERSONAL', moneda: 'MXN',
  familia_nombre: null, rol: null, codigo_familia: null,
};

const reporte = {
  desde: '2026-11-01', hasta: '2026-11-30', tipo: 'GASTO' as const, total: 500,
  categorias: [
    { categoriaId: 'cat-alimentos', categoriaNombre: 'Alimentación', total: 400, porcentaje: 80 },
    { categoriaId: 'cat-transporte', categoriaNombre: 'Transporte', total: 100, porcentaje: 20 },
  ],
};

function montar(datos = reporte) {
  mocks.useAuth.mockReturnValue({
    contexto: {
      usuario: { id: 'usuario-1', correo: 'ana@correo.mx', nombres: 'Ana', apellidos: 'Pérez', telefono: null },
      espacios: [espacioPersonal],
    },
  });
  mocks.obtenerReporteCategorias.mockResolvedValue(datos);
  return render(<MemoryRouter><ReportesPage /></MemoryRouter>);
}

const clickEnlace = vi.fn();
let createObjectURL: ReturnType<typeof vi.fn>;
let revokeObjectURL: ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 10, 15, 10));
  vi.clearAllMocks();
  createObjectURL = vi.fn(() => 'blob:reporte');
  revokeObjectURL = vi.fn();
  vi.stubGlobal('URL', { ...URL, createObjectURL, revokeObjectURL });
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(clickEnlace);
  mocks.exportarReporte.mockResolvedValue({
    nombreArchivo: 'reporte-gasto.csv',
    contenido: 'Categoría,Total\n"Alimentación",400.00',
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('ReportesPage', () => {
  it('muestra la distribución por categoría con porcentajes', async () => {
    montar();
    const lista = await screen.findByRole('list', { name: 'Distribución por categoría' });
    expect(within(lista).getByText('Alimentación')).toBeInTheDocument();
    expect(within(lista).getByText(/\$400 · 80%/)).toBeInTheDocument();
    expect(within(lista).getByText('Transporte')).toBeInTheDocument();
    expect(within(lista).getByText(/\$100 · 20%/)).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /80% Alimentación; 2 categorías/ })).toBeInTheDocument();
  });

  it('muestra el estado vacío cuando no hay datos', async () => {
    montar({ ...reporte, total: 0, categorias: [] });
    expect(await screen.findByText('Sin datos en el periodo')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Exportar CSV' })).toBeDisabled();
  });

  it('consulta el reporte de ingresos al cambiar el tipo', async () => {
    montar();
    await screen.findByRole('list', { name: 'Distribución por categoría' });
    await userEvent.selectOptions(screen.getByLabelText('Tipo'), 'INGRESO');
    await waitFor(() => expect(mocks.obtenerReporteCategorias).toHaveBeenLastCalledWith(
      expect.objectContaining({ espacioId: 'espacio-personal', tipo: 'INGRESO' }),
    ));
  });

  it('exporta el CSV con los filtros actuales', async () => {
    montar();
    await screen.findByRole('list', { name: 'Distribución por categoría' });
    await userEvent.click(screen.getByRole('button', { name: 'Exportar CSV' }));

    await waitFor(() => expect(mocks.exportarReporte).toHaveBeenCalledWith(expect.objectContaining({
      espacioId: 'espacio-personal', desde: '2026-11-01', hasta: '2026-11-30', tipo: 'GASTO',
    })));
    expect(createObjectURL).toHaveBeenCalled();
    expect(clickEnlace).toHaveBeenCalled();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:reporte');
    expect(await screen.findByText('Reporte exportado')).toBeInTheDocument();
  });
});
