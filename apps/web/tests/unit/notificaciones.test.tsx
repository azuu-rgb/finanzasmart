import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Espacio } from '../../src/features/auth/api';

const mocks = vi.hoisted(() => ({
  listarNotificaciones: vi.fn(),
  marcarNotificacionLeida: vi.fn(),
  useAuth: vi.fn(),
}));

vi.mock('../../src/features/notificaciones/api', () => ({
  listarNotificaciones: mocks.listarNotificaciones,
  marcarNotificacionLeida: mocks.marcarNotificacionLeida,
}));
vi.mock('../../src/features/auth/AuthContext', () => ({ useAuth: mocks.useAuth }));

import NotificacionesPage from '../../src/features/notificaciones/NotificacionesPage';
import { Campana } from '../../src/features/notificaciones/Campana';

const espacioPersonal: Espacio = {
  id: 'espacio-personal', tipo: 'PERSONAL', moneda: 'MXN',
  familia_nombre: null, rol: null, codigo_familia: null,
};

const notificacion = (overrides: Record<string, unknown> = {}) => ({
  id: 'notif-1', tipo: 'ALERTA_PRESUPUESTO', titulo: 'Presupuesto cerca del límite',
  mensaje: 'El presupuesto de Alimentación alcanzó el 92 % de su límite.',
  entidadTipo: 'alerta_presupuesto', entidadId: 'alerta-1',
  creadaEn: '2026-11-23T10:00:00Z', leida: false,
  ...overrides,
});

function montar(items = [notificacion()], noLeidas = 1) {
  mocks.useAuth.mockReturnValue({
    contexto: {
      usuario: { id: 'usuario-1', correo: 'ana@correo.mx', nombres: 'Ana', apellidos: 'Pérez', telefono: null },
      espacios: [espacioPersonal],
    },
  });
  mocks.listarNotificaciones.mockResolvedValue({ items, noLeidas });
  return render(<MemoryRouter initialEntries={['/notificaciones']}><NotificacionesPage /></MemoryRouter>);
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.marcarNotificacionLeida.mockResolvedValue({ id: 'notif-1', leida: true });
});

describe('NotificacionesPage', () => {
  it('lista las notificaciones con título y mensaje', async () => {
    montar();
    const lista = await screen.findByRole('list', { name: 'Notificaciones' });
    expect(within(lista).getByText('Presupuesto cerca del límite')).toBeInTheDocument();
    expect(within(lista).getByText(/Alimentación alcanzó el 92/)).toBeInTheDocument();
  });

  it('muestra el estado vacío cuando no hay notificaciones', async () => {
    montar([], 0);
    expect(await screen.findByText('No tienes notificaciones')).toBeInTheDocument();
  });

  it('marca una notificación como leída', async () => {
    montar();
    await userEvent.click(await screen.findByRole('button', { name: 'Marcar leída' }));
    await waitFor(() => expect(mocks.marcarNotificacionLeida).toHaveBeenCalledWith('notif-1'));
    expect(await screen.findByText('Todo al día')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Marcar leída' })).not.toBeInTheDocument();
  });
});

describe('Campana', () => {
  it('muestra el contador de no leídas', async () => {
    mocks.listarNotificaciones.mockResolvedValue({ items: [], noLeidas: 3 });
    render(<MemoryRouter><Campana /></MemoryRouter>);
    expect(await screen.findByText('3')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Notificaciones, 3 sin leer' })).toBeInTheDocument();
  });

  it('no muestra contador cuando todo está leído', async () => {
    mocks.listarNotificaciones.mockResolvedValue({ items: [], noLeidas: 0 });
    render(<MemoryRouter><Campana /></MemoryRouter>);
    expect(await screen.findByRole('link', { name: 'Notificaciones' })).toBeInTheDocument();
    expect(screen.queryByText('0')).not.toBeInTheDocument();
  });
});
