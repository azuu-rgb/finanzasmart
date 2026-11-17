import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../src/shared/http/client';
import { Aporte, AporteRegistrado, Meta } from '../../src/features/metas/api';
import { aporteSchema, fechaMinimaMeta, hoyMeta, metaSchema } from '../../src/features/metas/validacion';
import type { Espacio } from '../../src/features/auth/api';

const mocks = vi.hoisted(() => ({
  listarMetas: vi.fn(),
  crearMeta: vi.fn(),
  editarMeta: vi.fn(),
  registrarAporte: vi.fn(),
  obtenerMeta: vi.fn(),
  useAuth: vi.fn(),
}));

vi.mock('../../src/features/metas/api', () => ({
  listarMetas: mocks.listarMetas,
  crearMeta: mocks.crearMeta,
  editarMeta: mocks.editarMeta,
  registrarAporte: mocks.registrarAporte,
  obtenerMeta: mocks.obtenerMeta,
}));
vi.mock('../../src/features/auth/AuthContext', () => ({ useAuth: mocks.useAuth }));

import MetasPage from '../../src/features/metas/MetasPage';

const espacioPersonal: Espacio = {
  id: 'espacio-personal',
  tipo: 'PERSONAL',
  moneda: 'MXN',
  familia_nombre: null,
  rol: null,
  codigo_familia: null,
};
const espacioFamiliar: Espacio = {
  id: 'espacio-familiar',
  tipo: 'FAMILIAR',
  moneda: 'MXN',
  familia_nombre: 'Familia Pérez',
  rol: 'LECTOR',
  codigo_familia: null,
};
const laptop: Meta = {
  id: 'meta-laptop',
  nombre: 'Laptop',
  descripcion: null,
  montoObjetivo: 10000,
  monedaCodigo: 'MXN',
  fechaLimite: '2099-12-20',
  estado: 'ACTIVA',
  aportado: 0,
  porcentaje: 0,
  restante: 10000,
};

function montar(espacios: Espacio[] = [espacioPersonal], lista: Meta[] = []) {
  mocks.useAuth.mockReturnValue({ contexto: { espacios } });
  mocks.listarMetas.mockResolvedValue(lista);
  return render(<MemoryRouter><MetasPage /></MemoryRouter>);
}

async function llenarFormulario({
  nombre = 'Laptop',
  montoObjetivo = '10000',
  fechaLimite = fechaMinimaMeta(),
}: { nombre?: string; montoObjetivo?: string; fechaLimite?: string } = {}) {
  if (!screen.queryByLabelText('Nombre')) {
    await userEvent.click(screen.getByRole('button', { name: 'Nueva meta' }));
  }
  await userEvent.clear(screen.getByLabelText('Nombre'));
  if (nombre) await userEvent.type(screen.getByLabelText('Nombre'), nombre);
  await userEvent.clear(screen.getByLabelText('Objetivo'));
  if (montoObjetivo) await userEvent.type(screen.getByLabelText('Objetivo'), montoObjetivo);
  await userEvent.clear(screen.getByLabelText('Fecha límite'));
  if (fechaLimite) await userEvent.type(screen.getByLabelText('Fecha límite'), fechaLimite);
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.crearMeta.mockResolvedValue(laptop);
  mocks.editarMeta.mockResolvedValue(laptop);
  mocks.registrarAporte.mockResolvedValue({
    aporte: { id: 'aporte-2500', monto: 2500, fechaAporte: hoyMeta(), nota: null },
    meta: { ...laptop, aportado: 2500, porcentaje: 25, restante: 7500 },
    lograda: false,
  } satisfies AporteRegistrado);
  mocks.obtenerMeta.mockResolvedValue({ ...laptop, aportes: [] });
});

describe('validación de metas', () => {
  it.each([
    [{ nombre: 'Laptop', montoObjetivo: '0', fechaLimite: fechaMinimaMeta(), descripcion: '' }, 'montoObjetivo'],
    [{ nombre: 'Laptop', montoObjetivo: '-5', fechaLimite: fechaMinimaMeta(), descripcion: '' }, 'montoObjetivo'],
    [{ nombre: 'Laptop', montoObjetivo: '100', fechaLimite: '2000-01-01', descripcion: '' }, 'fechaLimite'],
    [{ nombre: '   ', montoObjetivo: '100', fechaLimite: fechaMinimaMeta(), descripcion: '' }, 'nombre'],
  ])('rechaza valores inválidos en %s', (valores, campo) => {
    const resultado = metaSchema.safeParse(valores);
    expect(resultado.success).toBe(false);
    if (!resultado.success) expect(resultado.error.issues.some((issue) => issue.path[0] === campo)).toBe(true);
  });

  it.each([
    ['montoObjetivo', '0'],
    ['montoObjetivo', '-5'],
    ['fechaLimite', new Date(new Date(`${fechaMinimaMeta()}T12:00:00Z`).getTime() - 86400000).toISOString().slice(0, 10)],
    ['nombre', ''],
  ])('no llama a la API cuando %s es inválido', async (campo, valor) => {
    montar();
    await screen.findByRole('heading', { name: 'Mis metas' });
    const valores = {
      nombre: campo === 'nombre' ? valor : 'Laptop',
      montoObjetivo: campo === 'montoObjetivo' ? valor : '10000',
      fechaLimite: campo === 'fechaLimite' ? valor : fechaMinimaMeta(),
    };
    await llenarFormulario(valores);
    await userEvent.click(screen.getByRole('button', { name: 'Crear meta' }));

    await screen.findByRole('alert');
    expect(mocks.crearMeta).not.toHaveBeenCalled();
  });
});

describe('MetasPage', () => {
  it('crea una meta, muestra confirmación y progreso inicial de 0 %', async () => {
    mocks.listarMetas.mockResolvedValueOnce([]).mockResolvedValueOnce([laptop]);
    montar();
    await screen.findByRole('heading', { name: 'Mis metas' });
    await llenarFormulario();
    await userEvent.click(screen.getByRole('button', { name: 'Crear meta' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Meta creada');
    expect(await screen.findByRole('heading', { name: 'Laptop' })).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Progreso de Laptop' })).toHaveAttribute('aria-valuenow', '0');
    expect(mocks.crearMeta).toHaveBeenCalledWith(expect.objectContaining({
      espacioId: espacioPersonal.id,
      nombre: 'Laptop',
      montoObjetivo: 10000,
    }));
  });

  it('muestra el duplicado bajo el campo de nombre', async () => {
    mocks.crearMeta.mockRejectedValue(new ApiError(409, 'META_DUPLICADA', 'Ya tienes una meta con ese nombre'));
    montar();
    await screen.findByRole('heading', { name: 'Mis metas' });
    await llenarFormulario();
    await userEvent.click(screen.getByRole('button', { name: 'Crear meta' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Ya tienes una meta con ese nombre');
    expect(mocks.crearMeta).toHaveBeenCalledTimes(1);
  });

  it('refleja el porcentaje de avance de la meta', async () => {
    montar([espacioPersonal], [{ ...laptop, aportado: 2500, porcentaje: 25, restante: 7500 }]);
    const barra = await screen.findByRole('progressbar', { name: 'Progreso de Laptop' });
    expect(barra).toHaveAttribute('aria-valuenow', '25');
    expect(screen.getByText('25% completado')).toBeInTheDocument();
  });

  it('oculta el formulario a un LECTOR de espacio familiar', async () => {
    montar([espacioPersonal, espacioFamiliar], [laptop]);
    await userEvent.selectOptions(await screen.findByLabelText('Espacio'), 'espacio-familiar');

    expect(await screen.findByText('Tu rol solo permite consultar las metas')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Nueva meta' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Crear meta' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Aportar' })).not.toBeInTheDocument();
  });

  it('ya no muestra el botón de reportes en Mis metas (el selector de meta se conserva)', async () => {
    montar([espacioPersonal], [laptop]);
    const selector = await screen.findByLabelText('Meta para el reporte');
    await screen.findByRole('heading', { name: 'Laptop' });
    expect(screen.queryByRole('link', { name: 'Ver reportes' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ver reportes' })).not.toBeInTheDocument();
    expect(document.querySelector('a[href^="/metas/reportes"]')).toBeNull();
    await userEvent.selectOptions(selector, laptop.id);
    expect(selector).toHaveValue(laptop.id);
  });

  it('envía cambios de edición y puede pausar una meta', async () => {
    montar([espacioPersonal], [laptop]);
    await userEvent.click(await screen.findByRole('button', { name: 'Editar' }));
    await userEvent.clear(screen.getByLabelText('Nombre'));
    await userEvent.type(screen.getByLabelText('Nombre'), 'Laptop nueva');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    await waitFor(() => expect(mocks.editarMeta).toHaveBeenCalledWith('meta-laptop', expect.objectContaining({ nombre: 'Laptop nueva' })));
    await userEvent.click(await screen.findByRole('button', { name: 'Pausar' }));
    await waitFor(() => expect(mocks.editarMeta).toHaveBeenLastCalledWith('meta-laptop', { estado: 'PAUSADA' }));
  });
});

describe('aportes', () => {
  async function abrirFormularioAporte(meta: Meta = laptop) {
    montar([espacioPersonal], [meta]);
    await userEvent.click(await screen.findByRole('button', { name: 'Aportar' }));
    return within(screen.getByRole('form', { name: 'Registrar aporte' }));
  }

  it.each(['', '0', '-5'])('no llama a la API si el monto es %s', async (monto) => {
    const formulario = await abrirFormularioAporte();
    if (monto) await userEvent.type(formulario.getByLabelText('Monto del aporte'), monto);
    await userEvent.click(formulario.getByRole('button', { name: 'Aportar' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('El monto debe ser mayor a cero');
    expect(mocks.registrarAporte).not.toHaveBeenCalled();
  });

  it('registra $2,500 y actualiza el progreso y el restante sin recargar', async () => {
    const formulario = await abrirFormularioAporte();
    await userEvent.type(formulario.getByLabelText('Monto del aporte'), '2500');
    await userEvent.click(formulario.getByRole('button', { name: 'Aportar' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Aporte registrado');
    expect(screen.getByRole('progressbar', { name: 'Progreso de Laptop' })).toHaveAttribute('aria-valuenow', '25');
    expect(screen.getByText('25% completado')).toBeInTheDocument();
    expect(screen.getByText('Te faltan $7,500')).toBeInTheDocument();
    expect(mocks.registrarAporte).toHaveBeenCalledWith('meta-laptop', {
      monto: 2500, fechaAporte: hoyMeta(), nota: undefined,
    });
    expect(mocks.listarMetas).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('form', { name: 'Registrar aporte' })).not.toBeInTheDocument();
  });

  it('muestra felicitación y oculta el botón al completar la meta', async () => {
    mocks.registrarAporte.mockResolvedValueOnce({
      aporte: { id: 'aporte-final', monto: 10000, fechaAporte: hoyMeta(), nota: null },
      meta: { ...laptop, aportado: 10000, porcentaje: 100, restante: 0, estado: 'LOGRADA' },
      lograda: true,
    });
    const formulario = await abrirFormularioAporte();
    await userEvent.type(formulario.getByLabelText('Monto del aporte'), '10000');
    await userEvent.click(formulario.getByRole('button', { name: 'Aportar' }));

    expect(await screen.findByText('¡Felicidades! Lograste tu meta «Laptop»')).toHaveAttribute('role', 'status');
    expect(screen.getByText('Lograda')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Progreso de Laptop' })).toHaveAttribute('aria-valuenow', '100');
    expect(screen.queryByRole('button', { name: 'Aportar' })).not.toBeInTheDocument();
  });

  it('muestra META_NO_ACTIVA y refresca la lista', async () => {
    const formulario = await abrirFormularioAporte();
    mocks.registrarAporte.mockRejectedValue(new ApiError(409, 'META_NO_ACTIVA', 'Solo puedes aportar a metas activas'));
    mocks.listarMetas.mockResolvedValueOnce([{ ...laptop, estado: 'PAUSADA' }]);
    await userEvent.type(formulario.getByLabelText('Monto del aporte'), '500');
    await userEvent.click(formulario.getByRole('button', { name: 'Aportar' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Solo puedes aportar a metas activas');
    expect(await screen.findByText('Pausada')).toBeInTheDocument();
    expect(mocks.listarMetas).toHaveBeenCalledTimes(2);
  });

  it('muestra el historial en orden de fecha más reciente a más antigua', async () => {
    const aportes: Aporte[] = [
      { id: 'aporte-reciente', monto: 700, fechaAporte: '2026-11-15', nota: 'Reciente' },
      { id: 'aporte-anterior', monto: 500, fechaAporte: '2026-11-12', nota: null },
    ];
    mocks.obtenerMeta.mockResolvedValueOnce({ ...laptop, aportes });
    montar([espacioPersonal], [laptop]);
    await userEvent.click(await screen.findByRole('button', { name: 'Ver aportes' }));

    const historial = await screen.findByRole('region', { name: 'Historial de aportes de Laptop' });
    expect(mocks.obtenerMeta).toHaveBeenCalledWith('meta-laptop');
    const filas = within(historial).getAllByRole('listitem');
    expect(filas).toHaveLength(2);
    expect(filas.map((fila) => fila.querySelector('time')?.getAttribute('datetime')))
      .toEqual(['2026-11-15', '2026-11-12']);
    expect(within(historial).getByText('Reciente')).toBeInTheDocument();
  });

  it.each(['', '0', '-2'])('valida aporte vacío/cero/negativo (%s) en el esquema', (monto) => {
    const resultado = aporteSchema.safeParse({ monto, fechaAporte: hoyMeta(), nota: '' });
    expect(resultado.success).toBe(false);
    if (!resultado.success) {
      expect(resultado.error.issues.find((issue) => issue.path[0] === 'monto')?.message)
        .toBe('El monto debe ser mayor a cero');
    }
  });
});

describe('metas · errores dentro del diálogo y acciones de estado', () => {
  it('un error genérico al aportar se ve dentro del diálogo y el formulario sigue abierto', async () => {
    mocks.registrarAporte.mockRejectedValue(new ApiError(500, 'ERROR', 'Servidor no disponible'));
    montar([espacioPersonal], [laptop]);
    await userEvent.click(await screen.findByRole('button', { name: 'Aportar' }));
    const dialogo = screen.getByRole('dialog', { name: 'Aportar a Laptop' });
    await userEvent.type(within(dialogo).getByLabelText('Monto del aporte'), '500');
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Aportar' }));
    expect(await within(dialogo).findByRole('alert')).toHaveTextContent('Servidor no disponible');
    expect(within(dialogo).getByRole('form', { name: 'Registrar aporte' })).toBeInTheDocument();
  });

  it('cancelar meta pide confirmación en un diálogo propio', async () => {
    const confirmar = vi.spyOn(window, 'confirm');
    montar([espacioPersonal], [laptop]);
    await userEvent.click(await screen.findByRole('button', { name: 'Cancelar meta' }));
    expect(confirmar).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { name: 'Cancelar meta' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Volver' }));
    expect(mocks.editarMeta).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'Cancelar meta' }));
    await userEvent.click(screen.getByRole('button', { name: 'Sí, cancelar meta' }));
    await waitFor(() => expect(mocks.editarMeta).toHaveBeenCalledWith('meta-laptop', { estado: 'CANCELADA' }));
    expect(await screen.findByText('Meta «Laptop» cancelada')).toBeInTheDocument();
    confirmar.mockRestore();
  });

  it('pausar bloquea los botones de la meta para evitar el doble envío', async () => {
    mocks.editarMeta.mockReturnValue(new Promise(() => {}));
    montar([espacioPersonal], [laptop]);
    const pausar = await screen.findByRole('button', { name: 'Pausar' });
    await userEvent.click(pausar);
    expect(pausar).toBeDisabled();
    expect(pausar).toHaveAttribute('aria-busy', 'true');
    await userEvent.click(pausar);
    expect(mocks.editarMeta).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Cancelar meta' })).toBeDisabled();
  });
});

describe('metas · fechas y botón de añadir', () => {
  it('muestra la fecha límite con el nombre del mes, sin formato ISO', async () => {
    montar([espacioPersonal], [{ ...laptop, fechaLimite: '2026-12-31' }]);
    expect(await screen.findByText('31 dic 2026')).toHaveAttribute('dateTime', '2026-12-31');
    expect(document.body).not.toHaveTextContent('2026-12-31');
  });

  it('usa el botón compartido de añadir y ya no la tarjeta punteada', async () => {
    montar([espacioPersonal], [laptop]);
    const boton = await screen.findByRole('button', { name: 'Nueva meta' });
    expect(boton).toHaveClass('boton-anadir');
    expect(document.querySelector('.meta-nueva__tarjeta')).toBeNull();
    expect(screen.getAllByRole('button', { name: 'Nueva meta' })).toHaveLength(1);
  });

  it('el rol LECTOR no ve el botón de añadir', async () => {
    montar([espacioFamiliar]);
    await screen.findByText('Tu rol solo permite consultar las metas');
    expect(screen.queryByRole('button', { name: 'Nueva meta' })).not.toBeInTheDocument();
  });

  it('bajo la fecha límite muestra la fecha ya legible', async () => {
    montar();
    await userEvent.click(await screen.findByRole('button', { name: 'Nueva meta' }));
    fireEvent.change(screen.getByLabelText('Fecha límite'), { target: { value: '2099-11-17' } });
    expect(await screen.findByText(/Vence el/)).toHaveTextContent('Vence el 17 de noviembre de 2099');
  });
});

describe('metas · Ver aportes en la barra superior', () => {
  const viaje: Meta = { ...laptop, id: 'meta-viaje', nombre: 'Viaje' };

  it('está junto a «Nueva meta» y ya no aparece dentro de cada tarjeta', async () => {
    montar([espacioPersonal], [laptop, viaje]);
    await screen.findByRole('heading', { name: 'Laptop' });
    const botones = screen.getAllByRole('button', { name: 'Ver aportes' });
    expect(botones).toHaveLength(1);
    const barra = botones[0].closest('.barra-anadir');
    expect(barra).toContainElement(screen.getByRole('button', { name: 'Nueva meta' }));
    expect(botones[0].closest('.meta')).toBeNull();
  });

  it('muestra los aportes de todas las metas y permite filtrar por una', async () => {
    mocks.obtenerMeta.mockImplementation(async (id: string) => ({
      ...(id === 'meta-viaje' ? viaje : laptop),
      aportes: [{ id: `aporte-${id}`, monto: 100, fechaAporte: '2026-11-10', nota: id === 'meta-viaje' ? 'Hotel' : 'Teclado' }],
    }));
    montar([espacioPersonal], [laptop, viaje]);
    await userEvent.click(await screen.findByRole('button', { name: 'Ver aportes' }));
    const dialogo = screen.getByRole('dialog', { name: 'Aportes' });
    expect(await within(dialogo).findByRole('region', { name: 'Historial de aportes de Laptop' })).toHaveTextContent('Teclado');
    expect(within(dialogo).getByRole('region', { name: 'Historial de aportes de Viaje' })).toHaveTextContent('Hotel');

    await userEvent.selectOptions(within(dialogo).getByLabelText('Meta'), 'meta-viaje');
    expect(within(dialogo).queryByRole('region', { name: 'Historial de aportes de Laptop' })).not.toBeInTheDocument();
    expect(within(dialogo).getByRole('region', { name: 'Historial de aportes de Viaje' })).toBeInTheDocument();
    expect(mocks.obtenerMeta).toHaveBeenCalledTimes(2);
  });

  it('el rol LECTOR puede ver aportes aunque no pueda crear metas', async () => {
    montar([espacioFamiliar], [laptop]);
    await screen.findByText('Tu rol solo permite consultar las metas');
    expect(await screen.findByRole('button', { name: 'Ver aportes' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Nueva meta' })).not.toBeInTheDocument();
  });

  it('si falla la carga, el error y el reintento se ven dentro de la ventana', async () => {
    mocks.obtenerMeta.mockRejectedValueOnce(new Error('Sin conexión')).mockResolvedValueOnce({ ...laptop, aportes: [] });
    montar([espacioPersonal], [laptop]);
    await userEvent.click(await screen.findByRole('button', { name: 'Ver aportes' }));
    const dialogo = screen.getByRole('dialog', { name: 'Aportes' });
    expect(await within(dialogo).findByRole('alert')).toHaveTextContent('Sin conexión');
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Reintentar' }));
    expect(await within(dialogo).findByText('Aún no hay aportes')).toBeInTheDocument();
  });
});
