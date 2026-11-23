import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../src/shared/http/client';
import type { Espacio } from '../../src/features/auth/api';
import type { Familia, InvitacionPublica } from '../../src/features/familia/api';

const mocks = vi.hoisted(() => ({
  crearFamilia: vi.fn(),
  obtenerFamilia: vi.fn(),
  invitar: vi.fn(),
  cancelarInvitacion: vi.fn(),
  verInvitacion: vi.fn(),
  aceptarInvitacion: vi.fn(),
  unirseFamilia: vi.fn(),
  obtenerResumenFamiliar: vi.fn(),
  obtenerResumenMensual: vi.fn(),
  obtenerReporteCategorias: vi.fn(),
  refrescarContexto: vi.fn(),
  useAuth: vi.fn(),
  listarMovimientos: vi.fn(),
}));

vi.mock('../../src/features/familia/api', () => ({
  crearFamilia: mocks.crearFamilia,
  obtenerFamilia: mocks.obtenerFamilia,
  invitar: mocks.invitar,
  cancelarInvitacion: mocks.cancelarInvitacion,
  verInvitacion: mocks.verInvitacion,
  aceptarInvitacion: mocks.aceptarInvitacion,
  unirseFamilia: mocks.unirseFamilia,
  obtenerResumenFamiliar: mocks.obtenerResumenFamiliar,
}));
vi.mock('../../src/features/reportes/resumenMensual', () => ({
  obtenerResumenMensual: mocks.obtenerResumenMensual,
}));
vi.mock('../../src/features/reportes/api', () => ({
  obtenerReporteCategorias: mocks.obtenerReporteCategorias,
}));
vi.mock('../../src/features/auth/AuthContext', () => ({ useAuth: mocks.useAuth }));
vi.mock('../../src/features/movimientos/api', () => ({ listarMovimientos: mocks.listarMovimientos }));

import FamiliaPage from '../../src/features/familia/FamiliaPage';
import InvitacionPage from '../../src/features/familia/InvitacionPage';

const espacioFamiliar: Espacio = {
  id: 'espacio-familia',
  tipo: 'FAMILIAR',
  moneda: 'MXN',
  familia_id: 'familia-id',
  familia_nombre: 'Familia Rodríguez',
  rol: 'ADMIN',
  codigo_familia: 'FAM-ABCD-EFGH',
};

const familia: Familia = {
  id: 'familia-id',
  nombre: 'Familia Rodríguez',
  miRol: 'ADMIN',
  miembros: [{ usuarioId: 'admin', nombres: 'Ana', apellidos: 'Pérez', rol: 'ADMIN', unidoEn: '2026-01-01' }],
  invitacionesPendientes: [],
};

const invitacion: InvitacionPublica = {
  familia: 'Familia Rodríguez',
  rol: 'EDITOR',
  correoEnmascarado: 'm***@gmail.com',
  estado: 'PENDIENTE',
  expiraEn: '2099-12-20T00:00:00Z',
};

function renderFamilia(espacios: Espacio[] = [], lista: Familia | null = null) {
  mocks.useAuth.mockReturnValue({ contexto: { espacios }, refrescarContexto: mocks.refrescarContexto });
  if (lista) mocks.obtenerFamilia.mockResolvedValue(lista);
  return render(<MemoryRouter><FamiliaPage /></MemoryRouter>);
}

function renderInvitacion(estado: 'autenticado' | 'anonimo' = 'anonimo', respuesta?: InvitacionPublica) {
  mocks.useAuth.mockReturnValue({ estado, refrescarContexto: mocks.refrescarContexto });
  if (respuesta) mocks.verInvitacion.mockResolvedValue(respuesta);
  return render(
    <MemoryRouter initialEntries={['/invitaciones/token-abc']}>
      <Routes><Route path="/invitaciones/:token" element={<InvitacionPage />} /><Route path="/familia" element={<p>Familia abierta</p>} /></Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.crearFamilia.mockResolvedValue({ id: 'familia-id', nombre: 'Familia Rodríguez' });
  mocks.obtenerFamilia.mockResolvedValue(familia);
  mocks.invitar.mockResolvedValue({ id: 'inv-1', correo: 'persona@gmail.com', rol: 'EDITOR', expiraEn: '2099-12-20' });
  mocks.cancelarInvitacion.mockResolvedValue(undefined);
  mocks.verInvitacion.mockResolvedValue(invitacion);
  mocks.aceptarInvitacion.mockResolvedValue({ familiaId: 'familia-id', familia: 'Familia Rodríguez', rol: 'EDITOR' });
  mocks.unirseFamilia.mockResolvedValue({ familiaId: 'familia-id', familia: 'Familia Rodríguez', rol: 'EDITOR' });
  mocks.obtenerResumenMensual.mockResolvedValue([]);
  mocks.obtenerReporteCategorias.mockResolvedValue({
    desde: '2026-11-01', hasta: '2026-11-30', tipo: 'GASTO', total: 0, categorias: [],
  });
  mocks.refrescarContexto.mockResolvedValue(undefined);
  mocks.listarMovimientos.mockResolvedValue({ items: [], total: 0, pagina: 1, limite: 100 });
});

describe('FamiliaPage', () => {
  it('crea una familia y refresca el contexto', async () => {
    renderFamilia();
    await userEvent.type(screen.getByLabelText('Nombre de la familia'), 'Familia Rodríguez');
    await userEvent.click(screen.getByRole('button', { name: 'Crear familia' }));

    expect(await screen.findByRole('heading', { name: 'Familia Rodríguez' })).toBeInTheDocument();
    expect(mocks.crearFamilia).toHaveBeenCalledWith('Familia Rodríguez');
    expect(mocks.refrescarContexto).toHaveBeenCalled();
  });

  it('invita y muestra el aviso de éxito', async () => {
    renderFamilia([espacioFamiliar], familia);
    await screen.findByRole('heading', { name: 'Familia Rodríguez' });
    await userEvent.click(screen.getByRole('button', { name: /Invitar integrante/ }));
    await userEvent.type(screen.getByLabelText('Correo electrónico'), 'persona@gmail.com');
    await userEvent.click(screen.getByRole('button', { name: 'Invitar' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Invitación enviada a persona@gmail.com. Vence en 7 días');
    expect(mocks.invitar).toHaveBeenCalledWith('familia-id', { correo: 'persona@gmail.com', rol: 'EDITOR' });
  });

  it('no llama a la API cuando el correo es inválido', async () => {
    renderFamilia([espacioFamiliar], familia);
    await screen.findByRole('heading', { name: 'Familia Rodríguez' });
    await userEvent.click(screen.getByRole('button', { name: /Invitar integrante/ }));
    await userEvent.type(screen.getByLabelText('Correo electrónico'), 'no-es-correo');
    await userEvent.click(screen.getByRole('button', { name: 'Invitar' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Correo inválido');
    expect(mocks.invitar).not.toHaveBeenCalled();
  });

  it('muestra errores de conflicto debajo del correo', async () => {
    mocks.invitar.mockRejectedValue(new ApiError(409, 'YA_ES_MIEMBRO', 'Esa persona ya es integrante de la familia'));
    renderFamilia([espacioFamiliar], familia);
    await screen.findByRole('heading', { name: 'Familia Rodríguez' });
    await userEvent.click(screen.getByRole('button', { name: /Invitar integrante/ }));
    await userEvent.type(screen.getByLabelText('Correo electrónico'), 'persona@gmail.com');
    await userEvent.click(screen.getByRole('button', { name: 'Invitar' }));

    expect(await screen.findByText('Esa persona ya es integrante de la familia')).toBeInTheDocument();
  });

  it('un EDITOR no ve el formulario para invitar', async () => {
    renderFamilia([{ ...espacioFamiliar, rol: 'EDITOR' }], { ...familia, miRol: 'EDITOR' });
    expect(await screen.findByText('Solo el administrador de la familia puede invitar integrantes')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Invitar' })).not.toBeInTheDocument();
  });

  it('enlaza al resumen del hogar y a los movimientos de la familia', async () => {
    renderFamilia([espacioFamiliar], familia);
    await screen.findByRole('heading', { name: 'Familia Rodríguez' });
    expect(screen.getByRole('link', { name: 'Resumen del hogar' }))
      .toHaveAttribute('href', '/familia/familia-id/resumen');
    expect(screen.getByRole('link', { name: 'Movimientos de la familia' }))
      .toHaveAttribute('href', '/movimientos?espacioId=espacio-familia');
  });

  it('muestra las gráficas del hogar con datos del espacio familiar', async () => {
    mocks.obtenerResumenMensual.mockResolvedValue([
      { mes: '2026-11', etiqueta: 'Nov', ingresos: 2000, gastos: 800 },
    ]);
    mocks.obtenerReporteCategorias.mockResolvedValue({
      desde: '2026-11-01', hasta: '2026-11-30', tipo: 'GASTO', total: 500,
      categorias: [{ categoriaId: 'cat-alimentos', categoriaNombre: 'Alimentación', total: 500, porcentaje: 100 }],
    });

    renderFamilia([espacioFamiliar], familia);
    expect(await screen.findByRole('heading', { name: 'Ingresos y gastos' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Gastos por integrante' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Gastos por categoría' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Ingresos por categoría' })).toBeInTheDocument();
  });

  it('se une a una familia con un código y refresca el contexto', async () => {
    renderFamilia();
    await userEvent.type(screen.getByLabelText('Código de familia'), 'FAM-ABCD-EFGH');
    await userEvent.click(screen.getByRole('button', { name: 'Unirme' }));

    expect(await screen.findByRole('heading', { name: 'Familia Rodríguez' })).toBeInTheDocument();
    expect(mocks.unirseFamilia).toHaveBeenCalledWith('FAM-ABCD-EFGH');
    expect(mocks.refrescarContexto).toHaveBeenCalled();
  });

  it('valida el formato del código antes de unirse', async () => {
    renderFamilia();
    await userEvent.type(screen.getByLabelText('Código de familia'), 'abc');
    await userEvent.click(screen.getByRole('button', { name: 'Unirme' }));

    expect(await screen.findByText('El código debe tener el formato FAM-XXXX-XXXX')).toBeInTheDocument();
    expect(mocks.unirseFamilia).not.toHaveBeenCalled();
  });
});

describe('InvitacionPage', () => {
  it('muestra la invitación vencida', async () => {
    renderInvitacion('anonimo', { ...invitacion, estado: 'EXPIRADA' });
    expect(await screen.findByRole('heading', { name: 'La invitación expiró' })).toBeInTheDocument();
  });

  it('muestra la acción de unirse cuando hay sesión', async () => {
    renderInvitacion('autenticado');
    expect(await screen.findByRole('button', { name: 'Unirme a la familia' })).toBeInTheDocument();
  });

  it('muestra login y registro cuando no hay sesión', async () => {
    renderInvitacion('anonimo');
    expect(await screen.findByRole('link', { name: 'Iniciar sesión' })).toHaveAttribute(
      'href',
      '/login?volver=%2Finvitaciones%2Ftoken-abc',
    );
    expect(screen.getByRole('link', { name: 'Crear cuenta' })).toBeInTheDocument();
  });

  it('después de aceptar refresca el contexto y navega a familia', async () => {
    renderInvitacion('autenticado');
    await userEvent.click(await screen.findByRole('button', { name: 'Unirme a la familia' }));
    expect(await screen.findByText('Familia abierta')).toBeInTheDocument();
    expect(mocks.refrescarContexto).toHaveBeenCalled();
  });

  it('muestra el error de correo distinto', async () => {
    mocks.aceptarInvitacion.mockRejectedValue(new ApiError(403, 'INVITACION_OTRO_CORREO', 'Esta invitación es para otro correo'));
    renderInvitacion('autenticado');
    await userEvent.click(await screen.findByRole('button', { name: 'Unirme a la familia' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Esta invitación es para otro correo. Cierra sesión e inicia con el correo invitado',
    );
  });

  it('muestra el estado no encontrada para un token inexistente', async () => {
    mocks.verInvitacion.mockRejectedValue(new ApiError(404, 'INVITACION_NO_ENCONTRADA', 'No encontrada'));
    renderInvitacion();
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Esta invitación no existe' })).toBeInTheDocument());
  });
});

describe('FamiliaPage · cancelar invitación', () => {
  const conInvitacion: Familia = {
    ...familia,
    invitacionesPendientes: [{ id: 'inv-9', correo: 'beto@gmail.com', rol: 'LECTOR', creadaEn: '2026-11-10', expiraEn: '2099-12-20T00:00:00Z' }],
  };

  it('pide confirmación antes de cancelar y no llama a la API si se arrepiente', async () => {
    renderFamilia([espacioFamiliar], conInvitacion);
    await userEvent.click(await screen.findByRole('button', { name: 'Cancelar invitación de beto@gmail.com' }));
    expect(screen.getByRole('heading', { name: 'Cancelar invitación' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Volver' }));
    expect(mocks.cancelarInvitacion).not.toHaveBeenCalled();
  });

  it('al confirmar cancela una sola vez y avisa', async () => {
    renderFamilia([espacioFamiliar], conInvitacion);
    await userEvent.click(await screen.findByRole('button', { name: 'Cancelar invitación de beto@gmail.com' }));
    const confirmar = screen.getByRole('button', { name: 'Sí, cancelar invitación' });
    await userEvent.dblClick(confirmar);
    expect(await screen.findByText('Invitación cancelada')).toBeInTheDocument();
    expect(mocks.cancelarInvitacion).toHaveBeenCalledTimes(1);
    expect(mocks.cancelarInvitacion).toHaveBeenCalledWith('familia-id', 'inv-9');
  });

  it('nombra los roles igual en la lista de integrantes y en las invitaciones', async () => {
    renderFamilia([espacioFamiliar], {
      ...familia,
      miembros: [...familia.miembros, { usuarioId: 'b', nombres: 'Beto', apellidos: 'Ruiz', rol: 'EDITOR', unidoEn: '2026-01-02' }],
    });
    expect(await screen.findByText('Integrante')).toBeInTheDocument();
    expect(screen.getByText('Administrador')).toBeInTheDocument();
    expect(screen.queryByText('Editor')).not.toBeInTheDocument();
  });

  it('los botones de la familia usan el sistema de botones', async () => {
    renderFamilia([espacioFamiliar], familia);
    expect(await screen.findByRole('button', { name: 'Copiar código' })).toHaveClass('boton', 'boton--secundario');
    expect(screen.getByRole('button', { name: /Invitar integrante/ })).toHaveClass('boton', 'boton--primario');
  });
});

describe('FamiliaPage · fechas y botón de invitar', () => {
  it('muestra el vencimiento de la invitación con el nombre del mes', async () => {
    renderFamilia([espacioFamiliar], {
      ...familia,
      invitacionesPendientes: [{ id: 'inv-1', correo: 'beto@gmail.com', rol: 'EDITOR', creadaEn: '2099-12-13T18:00:00Z', expiraEn: '2099-12-20T18:00:00Z' }],
    });
    expect(await screen.findByText('20 dic 2099')).toHaveClass('fecha');
    expect(document.body).not.toHaveTextContent('2099-12-20');
  });

  it('"Invitar integrante" usa el botón compartido y conserva su acción', async () => {
    renderFamilia([espacioFamiliar], familia);
    const boton = await screen.findByRole('button', { name: 'Invitar integrante' });
    expect(boton).toHaveClass('boton-anadir');
    await userEvent.click(boton);
    expect(screen.getByRole('dialog', { name: 'Invitar integrante' })).toBeInTheDocument();
  });
});

describe('FamiliaPage · gastos por integrante', () => {
  const gasto = (id: string, registradoPor: string, integrante: string | null, monto: number) => ({
    id, tipo: 'GASTO' as const, monto, monedaCodigo: 'MXN', fechaOperacion: '2026-11-10', descripcion: null, notas: null,
    categoriaId: 'c', categoriaNombre: 'Ropa', cuentaId: 'k', cuentaNombre: 'Efectivo', registradoPor, integrante,
    version: 1, creadoEn: '2026-11-10T00:00:00Z', actualizadoEn: '2026-11-10T00:00:00Z',
  });

  it('suma los gastos del mes por integrante, recorriendo todas las páginas', async () => {
    const pagina1 = Array.from({ length: 100 }, (_, i) => gasto(`a${i}`, 'u-ana', 'Ana Pérez', 10));
    mocks.listarMovimientos
      .mockResolvedValueOnce({ items: pagina1, total: 101, pagina: 1, limite: 100 })
      .mockResolvedValueOnce({ items: [gasto('b1', 'u-beto', 'Beto Ruiz', 500)], total: 101, pagina: 2, limite: 100 });
    renderFamilia([espacioFamiliar], familia);
    const lista = await screen.findByLabelText(/Gastos de .* por integrante/);
    expect(lista).toHaveTextContent('Ana Pérez$1,000.00 · 67%');
    expect(lista).toHaveTextContent('Beto Ruiz$500.00 · 33%');
    expect(lista).toHaveTextContent('$1,500.00');
    expect(screen.getByRole('img', { name: /Gastos por integrante: Ana Pérez 67%, Beto Ruiz 33%/ })).toBeInTheDocument();
    expect(mocks.listarMovimientos).toHaveBeenCalledWith(expect.objectContaining({ espacioId: 'espacio-familia', tipo: 'GASTO', pagina: 2, limite: 100 }));
  });

  it('un EDITOR ve el aviso de que solo ve sus propios gastos', async () => {
    renderFamilia([{ ...espacioFamiliar, rol: 'EDITOR' }], { ...familia, miRol: 'EDITOR' });
    expect(await screen.findByText('Como integrante solo ves tus propios gastos.')).toBeInTheDocument();
  });

  it('sin gastos muestra el estado vacío y si falla permite reintentar', async () => {
    mocks.listarMovimientos.mockRejectedValueOnce(new Error('Sin conexión'));
    renderFamilia([espacioFamiliar], familia);
    const alerta = await screen.findByRole('alert');
    expect(alerta).toHaveTextContent('Sin conexión');
    await userEvent.click(within(alerta).getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('Aún no hay gastos por integrante para graficar')).toBeInTheDocument();
  });
});
