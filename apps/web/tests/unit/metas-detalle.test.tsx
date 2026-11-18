import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MetaDetalle } from '../../src/features/metas/api';

const mocks = vi.hoisted(() => ({ obtenerMeta: vi.fn(), registrarAporte: vi.fn() }));
vi.mock('../../src/features/auth/AuthContext', () => ({ useAuth: () => ({ salir: vi.fn() }) }));
vi.mock('../../src/features/metas/api', () => ({
  obtenerMeta: mocks.obtenerMeta,
  registrarAporte: mocks.registrarAporte,
}));

import MetaDetallePage from '../../src/features/metas/MetaDetallePage';

const detalle: MetaDetalle = {
  id: 'm1',
  nombre: 'Viaje',
  descripcion: null,
  montoObjetivo: 10000,
  monedaCodigo: 'MXN',
  fechaLimite: '2099-12-20',
  estado: 'ACTIVA',
  aportado: 100,
  porcentaje: 1,
  restante: 9900,
  aportes: [{ id: 'a1', monto: 100, fechaAporte: '2026-02-01', nota: null }],
};

function mostrarDetalle() {
  return render(<MemoryRouter initialEntries={['/metas/m1']}>
    <Routes><Route path="/metas/:id" element={<MetaDetallePage />} /></Routes>
  </MemoryRouter>);
}

describe('MetaDetallePage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.obtenerMeta.mockResolvedValue(detalle);
    mocks.registrarAporte.mockResolvedValue({});
  });

  it('muestra la meta, aportes reales y explica qué plan no puede calcular', async () => {
    mostrarDetalle();
    expect(await screen.findByRole('heading', { name: 'Viaje' })).toBeInTheDocument();
    expect(screen.getByText('El plan lineal no está disponible porque la API no expone la fecha de creación de la meta.')).toBeInTheDocument();
    expect(screen.getByText('Integrante no disponible')).toBeInTheDocument();
  });

  it('registra aportes con la API disponible y recarga el detalle', async () => {
    mostrarDetalle();
    await screen.findByRole('heading', { name: 'Viaje' });
    fireEvent.click(screen.getByRole('button', { name: 'Registrar aporte' }));
    fireEvent.change(screen.getByLabelText('Monto del aporte'), { target: { value: '250' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar aporte' }));

    await waitFor(() => expect(mocks.registrarAporte).toHaveBeenCalledWith('m1', expect.objectContaining({ monto: 250 })));
    await waitFor(() => expect(mocks.obtenerMeta).toHaveBeenCalledTimes(2));
    expect(await screen.findByRole('status')).toHaveTextContent('Aporte registrado');
  });
});

describe('MetaDetallePage · errores del aporte', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.obtenerMeta.mockResolvedValue(detalle);
  });

  it('marca el monto inválido en el campo y le da el foco', async () => {
    mostrarDetalle();
    await screen.findByRole('heading', { name: 'Viaje' });
    fireEvent.click(screen.getByRole('button', { name: 'Registrar aporte' }));
    fireEvent.click(screen.getByRole('button', { name: 'Guardar aporte' }));
    const monto = screen.getByLabelText('Monto del aporte');
    expect(monto).toHaveAttribute('aria-invalid', 'true');
    expect(monto).toHaveFocus();
    expect(mocks.registrarAporte).not.toHaveBeenCalled();
  });

  it('el error del servidor se ve dentro del diálogo', async () => {
    mocks.registrarAporte.mockRejectedValue(new Error('Solo puedes aportar a metas activas'));
    mostrarDetalle();
    await screen.findByRole('heading', { name: 'Viaje' });
    fireEvent.click(screen.getByRole('button', { name: 'Registrar aporte' }));
    const dialogo = screen.getByRole('dialog', { name: 'Registrar aporte a Viaje' });
    fireEvent.change(within(dialogo).getByLabelText('Monto del aporte'), { target: { value: '250' } });
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Guardar aporte' }));
    expect(await within(dialogo).findByRole('alert')).toHaveTextContent('Solo puedes aportar a metas activas');
  });
});
