import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Espacio } from '../../src/features/auth/api';
import { crearCSV } from '../../src/features/metas/MetasReportesPage';
import type { Meta, ReporteMeta } from '../../src/features/metas/api';

const mocks = vi.hoisted(() => ({
  listarMetas: vi.fn(),
  listarReportesMetas: vi.fn(),
  useAuth: vi.fn(),
}));

vi.mock('../../src/features/metas/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/features/metas/api')>();
  return {
    ...actual,
    listarMetas: mocks.listarMetas,
    listarReportesMetas: mocks.listarReportesMetas,
  };
});
vi.mock('../../src/features/auth/AuthContext', () => ({ useAuth: mocks.useAuth }));

import MetasReportesPage from '../../src/features/metas/MetasReportesPage';

const espacio: Espacio = {
  id: 'espacio-personal',
  tipo: 'PERSONAL',
  moneda: 'MXN',
  familia_nombre: null,
  rol: null,
  codigo_familia: null,
};

const meta: Meta & { creadaEn: string } = {
  id: 'meta-laptop',
  nombre: 'Laptop',
  descripcion: null,
  montoObjetivo: 10000,
  monedaCodigo: 'MXN',
  fechaLimite: '2027-12-20',
  estado: 'ACTIVA',
  aportado: 250,
  porcentaje: 2.5,
  restante: 9750,
  creadaEn: '2026-10-01T10:00:00Z',
};

const reporte: ReporteMeta = {
  meta,
  resumen: {
    totalAportado: 250,
    aportesRealizados: 1,
    promedioPorAporte: 250,
    ultimoAporte: '2026-11-16',
  },
  eventos: [{
    id: 'aporte-1',
    tipo: 'APORTE',
    fecha: '2026-11-16',
    monto: 250,
    integrante: 'Ana Pérez',
    acumuladoDespues: 250,
    cambios: [],
  }],
  eventosTotal: 1,
  serieAportes: [{ fecha: '2026-11-16', acumulado: 250 }],
};

function montar() {
  mocks.useAuth.mockReturnValue({ contexto: { espacios: [espacio] } });
  mocks.listarMetas.mockResolvedValue([meta]);
  return render(<MemoryRouter initialEntries={['/metas/reportes?espacioId=espacio-personal']}>
    <MetasReportesPage />
  </MemoryRouter>);
}

describe('MetasReportesPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.listarMetas.mockResolvedValue([meta]);
    mocks.listarReportesMetas.mockResolvedValue([reporte]);
  });

  it('muestra secciones, índice, resumen y gráfico accesible por meta', async () => {
    montar();
    const seccion = await screen.findByRole('region', { name: /Laptop/ });
    expect(within(seccion).getByRole('heading', { name: 'Laptop' })).toBeInTheDocument();
    expect(within(seccion).getByText('Total aportado')).toBeInTheDocument();
    expect(within(seccion).getByRole('img', { name: /Progreso de Laptop/ })).toBeInTheDocument();
    expect(within(seccion).getByRole('img', { name: /Aportes acumulados/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ir a Laptop' })).toHaveAttribute('href', '#reporte-meta-laptop');
  });

  it('aplica filtros y reintenta con los valores seleccionados', async () => {
    montar();
    await screen.findByRole('heading', { name: 'Laptop' });
    await userEvent.selectOptions(screen.getByLabelText('Meta'), meta.id);
    await userEvent.selectOptions(screen.getByLabelText('Estado'), 'LOGRADAS');
    await userEvent.type(screen.getByLabelText('Desde'), '2026-11-01');
    await waitFor(() => expect(mocks.listarReportesMetas).toHaveBeenLastCalledWith(expect.objectContaining({
      espacioId: espacio.id,
      metaId: meta.id,
      desde: '2026-11-01',
      estado: 'LOGRADAS',
    })));
  });

  it('muestra el estado vacío de aportes', async () => {
    mocks.listarReportesMetas.mockResolvedValueOnce([{
      ...reporte,
      resumen: { totalAportado: 0, aportesRealizados: 0, promedioPorAporte: null, ultimoAporte: null },
      eventos: [{
        id: 'evento-creada', tipo: 'CREADA', fecha: meta.creadaEn, monto: null, integrante: null,
        acumuladoDespues: null, cambios: [],
      }],
      eventosTotal: 1,
      serieAportes: [],
    }]);
    montar();
    expect(await screen.findByText('Esta meta aún no tiene aportes')).toBeInTheDocument();
  });

  it('muestra error y permite reintentar', async () => {
    mocks.listarReportesMetas.mockRejectedValueOnce(new Error('Error de conexión')).mockResolvedValueOnce([reporte]);
    montar();
    expect(await screen.findByRole('alert')).toHaveTextContent('Error de conexión');
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByRole('heading', { name: 'Laptop' })).toBeInTheDocument();
  });

  it('exporta únicamente los eventos visibles en CSV con BOM y fecha ISO', async () => {
    const crearUrl = vi.fn().mockReturnValue('blob:reporte');
    const revocarUrl = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: crearUrl });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: revocarUrl });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    montar();
    await screen.findByRole('heading', { name: 'Laptop' });
    await userEvent.click(screen.getByRole('button', { name: 'Exportar CSV' }));
    expect(click).toHaveBeenCalled();
    expect(crearUrl).toHaveBeenCalledWith(expect.any(Blob));
    const contenido = crearCSV([reporte]);
    expect(contenido.charCodeAt(0)).toBe(0xfeff);
    expect(contenido).toContain('"2026-11-16"');
    expect(contenido).toContain('"Ana Pérez"');
    delete (URL as { createObjectURL?: unknown }).createObjectURL;
    delete (URL as { revokeObjectURL?: unknown }).revokeObjectURL;
    click.mockRestore();
  });

  it('expone el esqueleto accesible mientras espera la respuesta', async () => {
    mocks.listarMetas.mockReturnValue(new Promise(() => {}));
    mocks.listarReportesMetas.mockReturnValue(new Promise(() => {}));
    await act(async () => { montar(); });
    expect(screen.getByRole('status', { name: 'Cargando reportes' })).toBeInTheDocument();
  });
});

describe('MetasReportesPage · botones y descarga', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.listarMetas.mockResolvedValue([meta]);
    mocks.listarReportesMetas.mockResolvedValue([reporte]);
  });

  it('los botones del reporte usan el sistema de botones', async () => {
    montar();
    await screen.findByRole('heading', { name: 'Laptop' });
    expect(screen.getByRole('button', { name: 'Exportar CSV' })).toHaveClass('boton', 'boton--secundario');
  });

  it('inserta el enlace en el documento y revoca la URL después de la descarga', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const revocarUrl = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: vi.fn().mockReturnValue('blob:reporte') });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: revocarUrl });
    let enDocumento = false;
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      enDocumento = document.body.contains(this);
    });
    montar();
    await screen.findByRole('heading', { name: 'Laptop' });
    await userEvent.click(screen.getByRole('button', { name: 'Exportar CSV' }));
    expect(enDocumento).toBe(true);
    expect(revocarUrl).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
    expect(revocarUrl).toHaveBeenCalledWith('blob:reporte');
    click.mockRestore();
    vi.useRealTimers();
    delete (URL as { createObjectURL?: unknown }).createObjectURL;
    delete (URL as { revokeObjectURL?: unknown }).revokeObjectURL;
  });
});
