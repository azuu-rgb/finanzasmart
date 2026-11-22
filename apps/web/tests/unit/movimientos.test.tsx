import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../src/shared/http/client';
import type { Espacio } from '../../src/features/auth/api';
import { movimientoSchema } from '../../src/features/movimientos/validacion';

const mocks = vi.hoisted(() => ({
  listarMovimientos: vi.fn(),
  listarCategorias: vi.fn(),
  listarCuentas: vi.fn(),
  crearMovimiento: vi.fn(),
  editarMovimiento: vi.fn(),
  eliminarMovimiento: vi.fn(),
  useAuth: vi.fn(),
}));

vi.mock('../../src/features/movimientos/api', () => ({
  listarMovimientos: mocks.listarMovimientos,
  listarCategorias: mocks.listarCategorias,
  listarCuentas: mocks.listarCuentas,
  crearMovimiento: mocks.crearMovimiento,
  editarMovimiento: mocks.editarMovimiento,
  eliminarMovimiento: mocks.eliminarMovimiento,
}));
vi.mock('../../src/features/auth/AuthContext', () => ({ useAuth: mocks.useAuth }));

import MovimientosPage from '../../src/features/movimientos/MovimientosPage';

const espacioPersonal: Espacio = {
  id: 'espacio-personal', tipo: 'PERSONAL', moneda: 'MXN',
  familia_nombre: null, rol: null, codigo_familia: null,
};
const espacioFamiliar: Espacio = {
  id: 'espacio-familiar', tipo: 'FAMILIAR', moneda: 'MXN',
  familia_nombre: 'Familia Pérez', rol: 'EDITOR', codigo_familia: null,
};

const categoriaGasto = { id: 'cat-alimentos', nombre: 'Alimentación', tipo: 'GASTO' as const };
const categoriaIngreso = { id: 'cat-salario', nombre: 'Salario', tipo: 'INGRESO' as const };
const cuenta = { id: 'cuenta-efectivo', nombre: 'Efectivo', tipo: 'EFECTIVO', monedaCodigo: 'MXN', saldoActual: 1000, activa: true };

const movimiento = (overrides: Record<string, unknown> = {}) => ({
  id: 'mov-1', tipo: 'GASTO', monto: 400, monedaCodigo: 'MXN', fechaOperacion: '2026-11-10',
  descripcion: 'Supermercado', notas: null, categoriaId: 'cat-alimentos', categoriaNombre: 'Alimentación',
  cuentaId: 'cuenta-efectivo', cuentaNombre: 'Efectivo', registradoPor: 'usuario-1', integrante: null,
  version: 1, creadoEn: '2026-11-10T10:00:00Z', actualizadoEn: '2026-11-10T10:00:00Z',
  ...overrides,
});

function montar(espacios: Espacio[] = [espacioPersonal], items = [movimiento()], total = items.length) {
  mocks.useAuth.mockReturnValue({
    contexto: {
      usuario: { id: 'usuario-1', correo: 'ana@correo.mx', nombres: 'Ana', apellidos: 'Pérez', telefono: null },
      espacios,
    },
  });
  mocks.listarCategorias.mockImplementation((_espacioId: string, tipo: string) =>
    Promise.resolve(tipo === 'GASTO' ? [categoriaGasto] : [categoriaIngreso]));
  mocks.listarCuentas.mockResolvedValue([cuenta]);
  mocks.listarMovimientos.mockResolvedValue({ items, total, pagina: 1, limite: 10 });
  return render(<MemoryRouter><MovimientosPage /></MemoryRouter>);
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.crearMovimiento.mockResolvedValue({ ...movimiento(), saldoCuenta: 600 });
  mocks.editarMovimiento.mockResolvedValue({ ...movimiento(), monto: 450, version: 2 });
  mocks.eliminarMovimiento.mockResolvedValue({ id: 'mov-1', eliminado: true });
});

describe('validación de movimientos', () => {
  it('rechaza una fecha futura', () => {
    const resultado = movimientoSchema.safeParse({
      tipo: 'GASTO', monto: '100', categoriaId: 'cat-alimentos', cuentaId: 'cuenta-efectivo',
      fechaOperacion: '2099-01-01', descripcion: '', notas: '',
    });
    expect(resultado.success).toBe(false);
    if (!resultado.success) {
      expect(resultado.error.issues.find((issue) => issue.path[0] === 'fechaOperacion')?.message)
        .toBe('La fecha no puede ser futura');
    }
  });
});

describe('MovimientosPage', () => {
  it('muestra el historial con categoría, cuenta y monto formateado', async () => {
    montar();
    const lista = await screen.findByRole('list', { name: 'Movimientos del periodo' });
    expect(within(lista).getByText('Alimentación')).toBeInTheDocument();
    expect(within(lista).getByText(/Efectivo/)).toBeInTheDocument();
    expect(within(lista).getByText(/−\s*\$400/)).toBeInTheDocument();
    expect(screen.getByText('Página 1 de 1')).toBeInTheDocument();
  });

  it('registra un gasto desde el diálogo', async () => {
    montar();
    await userEvent.click(await screen.findByRole('button', { name: 'Nuevo movimiento' }));
    const dialogo = await screen.findByRole('dialog', { name: 'Nuevo movimiento' });
    await userEvent.clear(within(dialogo).getByLabelText('Monto'));
    await userEvent.type(within(dialogo).getByLabelText('Monto'), '250');
    await userEvent.selectOptions(within(dialogo).getByLabelText('Categoría'), 'cat-alimentos');
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Guardar movimiento' }));

    await waitFor(() => expect(mocks.crearMovimiento).toHaveBeenCalledWith(expect.objectContaining({
      espacioId: 'espacio-personal', tipo: 'GASTO', monto: 250,
      categoriaId: 'cat-alimentos', cuentaId: 'cuenta-efectivo',
    })));
    expect(await screen.findByText('Movimiento registrado')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar aviso' }));
    expect(screen.queryByText('Movimiento registrado')).not.toBeInTheDocument();
  });

  it('filtra por tipo y envía el parámetro a la API', async () => {
    montar();
    await screen.findByRole('list', { name: 'Movimientos del periodo' });
    await userEvent.selectOptions(screen.getByLabelText('Tipo'), 'INGRESO');
    await waitFor(() => expect(mocks.listarMovimientos).toHaveBeenLastCalledWith(
      expect.objectContaining({ tipo: 'INGRESO', pagina: 1 }),
    ));
  });

  it('edita un movimiento enviando la versión', async () => {
    montar();
    await userEvent.click(await screen.findByRole('button', { name: 'Editar' }));
    const monto = screen.getByLabelText('Monto');
    await userEvent.clear(monto);
    await userEvent.type(monto, '450');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    await waitFor(() => expect(mocks.editarMovimiento).toHaveBeenCalledWith('mov-1', expect.objectContaining({
      version: 1, monto: 450,
    })));
    expect(await screen.findByText('Movimiento actualizado')).toBeInTheDocument();
  });

  it('elimina con confirmación', async () => {
    montar();
    await userEvent.click(await screen.findByRole('button', { name: 'Eliminar' }));
    const dialogo = screen.getByRole('dialog', { name: 'Eliminar movimiento' });
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Sí, eliminar' }));

    await waitFor(() => expect(mocks.eliminarMovimiento).toHaveBeenCalledWith('mov-1'));
    expect(await screen.findByText('Movimiento eliminado')).toBeInTheDocument();
  });

  it('muestra el conflicto de versión y recarga la lista', async () => {
    mocks.editarMovimiento.mockRejectedValue(new ApiError(409, 'CONFLICTO_VERSION', 'Conflicto'));
    montar();
    await userEvent.click(await screen.findByRole('button', { name: 'Editar' }));
    await userEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    expect(await screen.findByText(/modificado por otra persona/)).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Editar movimiento' })).not.toBeInTheDocument();
  });

  it('oculta las acciones a un LECTOR de familia', async () => {
    montar([{ ...espacioFamiliar, rol: 'LECTOR' }]);
    expect(await screen.findByText('Tu rol solo permite consultar los movimientos')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Nuevo movimiento' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Editar' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Eliminar' })).not.toBeInTheDocument();
  });

  it('pagina los resultados', async () => {
    montar([espacioPersonal], [movimiento()], 25);
    await screen.findByRole('list', { name: 'Movimientos del periodo' });
    await userEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
    await waitFor(() => expect(mocks.listarMovimientos).toHaveBeenLastCalledWith(
      expect.objectContaining({ pagina: 2 }),
    ));
  });
});
