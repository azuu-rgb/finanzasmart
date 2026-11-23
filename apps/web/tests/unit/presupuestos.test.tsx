import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../src/shared/http/client';
import { Presupuesto } from '../../src/features/presupuestos/api';
import { presupuestoSchema } from '../../src/features/presupuestos/validacion';
import type { Espacio } from '../../src/features/auth/api';

const mocks = vi.hoisted(() => ({
  listarCategorias: vi.fn(),
  listarPresupuestos: vi.fn(),
  crearPresupuesto: vi.fn(),
  editarPresupuesto: vi.fn(),
  useAuth: vi.fn(),
}));

vi.mock('../../src/features/presupuestos/api', () => ({
  listarCategorias: mocks.listarCategorias,
  listarPresupuestos: mocks.listarPresupuestos,
  crearPresupuesto: mocks.crearPresupuesto,
  editarPresupuesto: mocks.editarPresupuesto,
}));
vi.mock('../../src/features/auth/AuthContext', () => ({ useAuth: mocks.useAuth }));

import PresupuestosPage from '../../src/features/presupuestos/PresupuestosPage';

const espacioPersonal = {
  id: 'espacio-personal',
  tipo: 'PERSONAL' as const,
  moneda: 'MXN',
  familia_nombre: null,
  rol: null,
  codigo_familia: null,
};
const espacioFamiliar = {
  id: 'espacio-familiar',
  tipo: 'FAMILIAR' as const,
  moneda: 'MXN',
  familia_nombre: 'Familia Pérez',
  rol: 'ADMIN',
  codigo_familia: null,
};
const categorias = [
  { id: 'categoria-alimentos', nombre: 'Alimentación', tipo: 'GASTO' as const },
  { id: 'categoria-transporte', nombre: 'Transporte', tipo: 'GASTO' as const },
];

const presupuesto = (porcentajeConsumo: number, umbralAlertaPct = 90): Presupuesto => ({
  id: `presupuesto-${porcentajeConsumo}`,
  categoriaId: 'categoria-alimentos',
  categoriaNombre: 'Alimentación',
  periodo: '2026-11',
  limite: 2000,
  umbralAlertaPct,
  gastado: 2000 * porcentajeConsumo / 100,
  porcentajeConsumo,
  activo: true,
});

function montar(espacios: Espacio[] = [espacioPersonal], lista: Presupuesto[] = []) {
  mocks.useAuth.mockReturnValue({ contexto: { espacios } });
  mocks.listarCategorias.mockResolvedValue(categorias);
  mocks.listarPresupuestos.mockResolvedValue(lista);
  return render(<MemoryRouter><PresupuestosPage /></MemoryRouter>);
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.crearPresupuesto.mockResolvedValue(presupuesto(0));
  mocks.editarPresupuesto.mockResolvedValue(presupuesto(0));
});

describe('validación del presupuesto', () => {
  it('requiere elegir una categoría', () => {
    const resultado = presupuestoSchema.safeParse({ categoriaId: '', limite: '2000', umbralAlertaPct: '90' });
    expect(resultado.success).toBe(false);
    if (!resultado.success) {
      expect(resultado.error.issues.find((issue) => issue.path[0] === 'categoriaId')?.message)
        .toBe('Elige una categoría');
    }
  });

  it.each(['', '0', '-5'])('rechaza un límite vacío, cero o negativo (%s)', (limite) => {
    const resultado = presupuestoSchema.safeParse({
      categoriaId: 'categoria-alimentos',
      limite,
      umbralAlertaPct: '90',
    });
    expect(resultado.success).toBe(false);
    if (!resultado.success) {
      expect(resultado.error.issues.find((issue) => issue.path[0] === 'limite')?.message)
        .toBe('Escribe un monto mayor a cero');
    }
  });
});

describe('PresupuestosPage', () => {
  it('crea un presupuesto y muestra la confirmación', async () => {
    montar();
    await userEvent.click(await screen.findByRole('button', { name: 'Nuevo presupuesto' }));
    await userEvent.selectOptions(screen.getByLabelText('Categoría de gasto'), 'categoria-alimentos');
    await userEvent.clear(screen.getByLabelText('Límite mensual'));
    await userEvent.type(screen.getByLabelText('Límite mensual'), '2000');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Presupuesto creado');
    expect(mocks.crearPresupuesto).toHaveBeenCalledWith(expect.objectContaining({
      espacioId: espacioPersonal.id,
      categoriaId: 'categoria-alimentos',
      limite: 2000,
      umbralAlertaPct: 90,
    }));
    expect(screen.queryByRole('heading', { name: 'Nuevo presupuesto' })).not.toBeInTheDocument();
  });

  it('muestra el error de duplicado bajo la categoría', async () => {
    mocks.crearPresupuesto.mockRejectedValue(new ApiError(
      409, 'PRESUPUESTO_DUPLICADO', 'Ya existe un presupuesto para esa categoría y mes',
    ));
    montar();
    await userEvent.click(await screen.findByRole('button', { name: 'Nuevo presupuesto' }));
    await userEvent.selectOptions(screen.getByLabelText('Categoría de gasto'), 'categoria-alimentos');
    await userEvent.type(screen.getByLabelText('Límite mensual'), '2000');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }));

    const error = await screen.findByRole('alert');
    expect(error).toHaveTextContent('Ya existe un presupuesto para esa categoría y mes');
    const categoria = screen.getByLabelText('Categoría de gasto');
    expect(error.id).not.toBe('');
    expect(categoria).toHaveAttribute('aria-describedby', error.id);
    expect(categoria).toHaveAttribute('aria-invalid', 'true');
  });

  it.each([
    [50, 'normal'],
    [90, 'advertencia'],
    [100, 'error'],
  ])('muestra el color de barra correspondiente a %i %% de consumo', async (porcentaje, tono) => {
    montar([espacioPersonal], [presupuesto(porcentaje)]);
    const barra = await screen.findByRole('progressbar', { name: 'Consumo de Alimentación' });
    expect(barra).toHaveClass(`presupuesto__barra--${tono}`);
    expect(barra).toHaveAttribute('aria-valuenow', String(porcentaje));
    expect(within(barra.parentElement as HTMLElement).getByText(`${porcentaje}% consumido`)).toBeInTheDocument();
  });

  it('oculta crear y editar para un EDITOR de espacio familiar', async () => {
    montar(
      [{ ...espacioPersonal, tipo: 'PERSONAL' }, { ...espacioFamiliar, rol: 'EDITOR' }],
      [presupuesto(50)],
    );
    await userEvent.selectOptions(await screen.findByLabelText('Espacio'), 'espacio-familiar');

    expect(await screen.findByText('Solo el administrador de la familia puede crear o editar presupuestos')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Nuevo presupuesto' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Editar límite' })).not.toBeInTheDocument();
  });

  it('edita el límite con la API PATCH', async () => {
    montar([espacioPersonal], [presupuesto(50)]);
    await userEvent.click(await screen.findByRole('button', { name: 'Editar límite' }));
    const entrada = screen.getByLabelText('Nuevo límite para Alimentación');
    await userEvent.clear(entrada);
    await userEvent.type(entrada, '2500');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }));

    await waitFor(() => expect(mocks.editarPresupuesto).toHaveBeenCalledWith('presupuesto-50', { limite: 2500 }));
  });
});

describe('PresupuestosPage · errores y periodos', () => {
  it('muestra el error del servidor dentro del diálogo de edición, no detrás', async () => {
    mocks.editarPresupuesto.mockRejectedValue(new ApiError(500, 'ERROR', 'No pudimos guardar el límite'));
    montar([espacioPersonal], [presupuesto(50)]);
    await userEvent.click(await screen.findByRole('button', { name: 'Editar límite' }));
    const dialogo = screen.getByRole('dialog', { name: 'Editar Alimentación' });
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Guardar' }));
    expect(await within(dialogo).findByRole('alert')).toHaveTextContent('No pudimos guardar el límite');
    expect(within(dialogo).getByRole('button', { name: 'Guardar' })).toBeEnabled();
  });

  it('LIMITE_INVALIDO se marca en el campo', async () => {
    mocks.editarPresupuesto.mockRejectedValue(new ApiError(400, 'LIMITE_INVALIDO', 'El límite es demasiado alto'));
    montar([espacioPersonal], [presupuesto(50)]);
    await userEvent.click(await screen.findByRole('button', { name: 'Editar límite' }));
    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByText('El límite es demasiado alto')).toBeInTheDocument();
    expect(screen.getByLabelText('Nuevo límite para Alimentación')).toHaveAttribute('aria-invalid', 'true');
  });

  it('el selector de mes solo pide periodos válidos a la API', async () => {
    montar();
    await screen.findByLabelText('Mes');
    await waitFor(() => expect(mocks.listarPresupuestos).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole('button', { name: /^Mes anterior/ }));
    await waitFor(() => expect(mocks.listarPresupuestos).toHaveBeenCalledTimes(2));
    for (const [, periodo] of mocks.listarPresupuestos.mock.calls) expect(periodo).toMatch(/^\d{4}-(0[1-9]|1[0-2])$/);
  });

  it('una respuesta vieja no pisa la del mes elegido después', async () => {
    let resolverVieja: (lista: Presupuesto[]) => void = () => {};
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 10, 17, 10));
    montar();
    await screen.findByText('Aún no tienes presupuestos para este mes', { selector: 'section[aria-labelledby="lista-presupuestos"] p' });
    mocks.listarPresupuestos
      .mockReturnValueOnce(new Promise((resolver) => { resolverVieja = resolver; }))
      .mockResolvedValueOnce([]);
    fireEvent.click(screen.getByRole('button', { name: 'Mes anterior: Octubre 2026' }));
    fireEvent.click(screen.getByRole('button', { name: 'Mes anterior: Septiembre 2026' }));
    await waitFor(() => expect(mocks.listarPresupuestos).toHaveBeenCalledWith('espacio-personal', '2026-09'));
    resolverVieja([presupuesto(50)]);
    await waitFor(() => expect(screen.queryByText('Cargando presupuestos…')).not.toBeInTheDocument());
    expect(screen.queryByText('Alimentación')).not.toBeInTheDocument();
    vi.useRealTimers();
  });
});

describe('PresupuestosPage · fechas y botón de añadir', () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(2026, 10, 17, 10)); });
  afterEach(() => vi.useRealTimers());

  it('muestra "Noviembre 2026" en el encabezado y en el selector, y pide "2026-11" a la API', async () => {
    montar();
    await waitFor(() => expect(mocks.listarPresupuestos).toHaveBeenCalledWith('espacio-personal', '2026-11'));
    expect(screen.getByRole('banner')).toHaveTextContent('Noviembre 2026');
    expect(screen.getByLabelText('Mes')).toHaveTextContent('Noviembre 2026');
    expect(document.body).not.toHaveTextContent('2026-11');
  });

  it('el botón de añadir está en la barra de herramientas junto a los selectores', async () => {
    montar();
    const boton = await screen.findByRole('button', { name: 'Nuevo presupuesto' });
    expect(boton).toHaveClass('boton-anadir');
    expect(boton.closest('.barra-herramientas')).toContainElement(screen.getByLabelText('Mes'));
  });
});

describe('PresupuestosPage · umbral de cada presupuesto', () => {
  it('la etiqueta y la marca de la barra usan el umbral configurado, no un 80 % fijo', async () => {
    montar([espacioPersonal], [presupuesto(85, 90)]);
    const fila = (await screen.findByText('Alimentación')).closest('li') as HTMLElement;
    expect(fila).toHaveTextContent('En orden');
    expect(fila).not.toHaveTextContent('Cerca del límite');
    expect(fila.querySelector('.grafico-barra__marca')).toHaveStyle({ left: '90%' });
  });

  it('al llegar al umbral marca "Cerca del límite"', async () => {
    montar([espacioPersonal], [presupuesto(70, 70)]);
    const fila = (await screen.findByText('Alimentación')).closest('li') as HTMLElement;
    expect(fila).toHaveTextContent('Cerca del límite');
  });
});
