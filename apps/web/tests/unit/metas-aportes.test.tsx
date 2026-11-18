import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Espacio } from '../../src/features/auth/api';
import type { Meta, ReporteMeta } from '../../src/features/metas/api';

const mocks = vi.hoisted(() => ({ listarReportesMetas: vi.fn(), useAuth: vi.fn() }));
vi.mock('../../src/features/metas/api', () => ({ listarReportesMetas: mocks.listarReportesMetas }));
vi.mock('../../src/features/auth/AuthContext', () => ({ useAuth: mocks.useAuth }));

import MetasAportesPage from '../../src/features/metas/MetasAportesPage';

const personal: Espacio = { id: 'espacio-personal', tipo: 'PERSONAL', moneda: 'MXN', familia_nombre: null, rol: null, codigo_familia: null };
const familiar: Espacio = { id: 'espacio-familia', tipo: 'FAMILIAR', moneda: 'MXN', familia_nombre: 'Familia Pérez', rol: 'EDITOR', codigo_familia: null };

const meta = (id: string, nombre: string): Meta & { creadaEn: string } => ({
  id, nombre, descripcion: null, montoObjetivo: 10000, monedaCodigo: 'MXN', fechaLimite: '2027-12-20',
  estado: 'ACTIVA', aportado: 350, porcentaje: 3.5, restante: 9650, creadaEn: '2026-10-01T10:00:00Z',
});

const laptop: ReporteMeta = {
  meta: meta('meta-laptop', 'Laptop'),
  resumen: { totalAportado: 350, aportesRealizados: 2, promedioPorAporte: 175, ultimoAporte: '2026-11-16' },
  eventos: [
    { id: 'creada', tipo: 'CREADA', fecha: '2026-10-01', monto: null, integrante: 'Ana Pérez', acumuladoDespues: null, cambios: [] },
    { id: 'aporte-1', tipo: 'APORTE', fecha: '2026-11-02', monto: 100, integrante: 'Ana Pérez', acumuladoDespues: 100, cambios: [] },
    { id: 'aporte-2', tipo: 'APORTE', fecha: '2026-11-16', monto: 250, integrante: 'Beto Ruiz', acumuladoDespues: 350, cambios: [] },
    { id: 'editada', tipo: 'ACTUALIZADA', fecha: '2026-11-05', monto: null, integrante: null, acumuladoDespues: null, cambios: ['monto_objetivo'] },
  ],
  eventosTotal: 4,
  serieAportes: [],
};

const viaje: ReporteMeta = {
  meta: meta('meta-viaje', 'Viaje'),
  resumen: { totalAportado: 0, aportesRealizados: 0, promedioPorAporte: null, ultimoAporte: null },
  eventos: [{ id: 'creada-viaje', tipo: 'CREADA', fecha: '2026-11-01', monto: null, integrante: null, acumuladoDespues: null, cambios: [] }],
  eventosTotal: 1,
  serieAportes: [],
};

function montar(espacios: Espacio[] = [personal], ruta = '/metas/aportes?espacioId=espacio-personal') {
  mocks.useAuth.mockReturnValue({ contexto: { espacios } });
  return render(<MemoryRouter initialEntries={[ruta]}><MetasAportesPage /></MemoryRouter>);
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.listarReportesMetas.mockResolvedValue([laptop, viaje]);
});

describe('MetasAportesPage', () => {
  it('agrupa todos los movimientos por meta, del más reciente al más antiguo', async () => {
    montar();
    const grupoLaptop = await screen.findByRole('region', { name: 'Laptop' });
    expect(screen.getByRole('region', { name: 'Viaje' })).toBeInTheDocument();
    expect(mocks.listarReportesMetas).toHaveBeenCalledWith({ espacioId: 'espacio-personal', estado: 'TODAS', limite: 200 });

    const filas = within(grupoLaptop).getAllByRole('listitem');
    expect(filas.map((fila) => fila.querySelector('time')?.getAttribute('datetime')))
      .toEqual(['2026-11-16', '2026-11-05', '2026-11-02', '2026-10-01']);
    expect(filas[0]).toHaveTextContent('Aporte');
    expect(filas[0]).toHaveTextContent('16 nov 2026');
    expect(filas[0]).toHaveTextContent('Beto Ruiz');
    expect(filas[0]).toHaveTextContent('+$250');
    expect(filas[0]).toHaveTextContent('Acumulado: $350');
    expect(filas[1]).toHaveTextContent('Cambió: monto objetivo');
    expect(within(grupoLaptop).getByText('2 aportes · $350 de $10,000')).toBeInTheDocument();
  });

  it('puede mostrar solo los aportes', async () => {
    montar();
    await screen.findByRole('region', { name: 'Laptop' });
    await userEvent.selectOptions(screen.getByLabelText('Mostrar'), 'APORTES');
    expect(within(screen.getByRole('region', { name: 'Laptop' })).getAllByRole('listitem')).toHaveLength(2);
    expect(within(screen.getByRole('region', { name: 'Viaje' })).getByText('Aún no hay aportes')).toBeInTheDocument();
  });

  it('cambia de espacio y vuelve a pedir el historial', async () => {
    montar([personal, familiar]);
    await screen.findByRole('region', { name: 'Laptop' });
    mocks.listarReportesMetas.mockResolvedValueOnce([]);
    await userEvent.selectOptions(screen.getByLabelText('Espacio'), 'espacio-familia');
    expect(await screen.findByText('Aún no tienes metas en este espacio.')).toBeInTheDocument();
    expect(mocks.listarReportesMetas).toHaveBeenLastCalledWith({ espacioId: 'espacio-familia', estado: 'TODAS', limite: 200 });
  });

  it('muestra el error con opción de reintentar', async () => {
    mocks.listarReportesMetas.mockRejectedValueOnce(new Error('Sin conexión'));
    montar();
    expect(await screen.findByRole('alert')).toHaveTextContent('Sin conexión');
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByRole('region', { name: 'Laptop' })).toBeInTheDocument();
  });

  it('tiene el botón para volver a Metas en el mismo espacio', async () => {
    montar();
    await screen.findByRole('region', { name: 'Laptop' });
    expect(screen.getByRole('link', { name: 'Volver' })).toHaveAttribute('href', '/metas?espacioId=espacio-personal');
    expect(screen.getByRole('heading', { level: 1, name: 'Aportes' })).toBeInTheDocument();
  });
});
