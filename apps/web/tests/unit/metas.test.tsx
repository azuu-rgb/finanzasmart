import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../src/shared/http/client';
import { Meta } from '../../src/features/metas/api';
import { fechaMinimaMeta, metaSchema } from '../../src/features/metas/validacion';
import type { Espacio } from '../../src/features/auth/api';

const mocks = vi.hoisted(() => ({
  listarMetas: vi.fn(),
  crearMeta: vi.fn(),
  editarMeta: vi.fn(),
  useAuth: vi.fn(),
}));

vi.mock('../../src/features/metas/api', () => ({
  listarMetas: mocks.listarMetas,
  crearMeta: mocks.crearMeta,
  editarMeta: mocks.editarMeta,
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
    montar([espacioPersonal, espacioFamiliar]);
    await userEvent.selectOptions(await screen.findByLabelText('Espacio'), 'espacio-familiar');

    expect(await screen.findByText('Tu rol solo permite consultar las metas')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Nueva meta' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Crear meta' })).not.toBeInTheDocument();
  });

  it('envía cambios de edición y puede pausar una meta', async () => {
    montar([espacioPersonal], [laptop]);
    await userEvent.click(await screen.findByRole('button', { name: 'Editar' }));
    await userEvent.clear(screen.getAllByLabelText('Nombre')[1]);
    await userEvent.type(screen.getAllByLabelText('Nombre')[1], 'Laptop nueva');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    await waitFor(() => expect(mocks.editarMeta).toHaveBeenCalledWith('meta-laptop', expect.objectContaining({ nombre: 'Laptop nueva' })));
    await userEvent.click(await screen.findByRole('button', { name: 'Pausar' }));
    await waitFor(() => expect(mocks.editarMeta).toHaveBeenLastCalledWith('meta-laptop', { estado: 'PAUSADA' }));
  });
});
