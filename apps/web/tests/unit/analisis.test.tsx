import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Espacio } from '../../src/features/auth/api';

const mocks = vi.hoisted(() => ({
  obtenerProyeccion: vi.fn(),
  obtenerRecomendaciones: vi.fn(),
  descartarRecomendacion: vi.fn(),
  obtenerConsejos: vi.fn(),
  useAuth: vi.fn(),
}));

vi.mock('../../src/features/analisis/api', () => ({
  obtenerProyeccion: mocks.obtenerProyeccion,
  obtenerRecomendaciones: mocks.obtenerRecomendaciones,
  descartarRecomendacion: mocks.descartarRecomendacion,
  obtenerConsejos: mocks.obtenerConsejos,
}));
vi.mock('../../src/features/auth/AuthContext', () => ({ useAuth: mocks.useAuth }));

import AnalisisPage from '../../src/features/analisis/AnalisisPage';

const espacioPersonal: Espacio = {
  id: 'espacio-personal', tipo: 'PERSONAL', moneda: 'MXN',
  familia_nombre: null, rol: null, codigo_familia: null,
};

const proyeccion = {
  disponible: true,
  promedioMensual: 1200,
  historico: [{ mes: '2026-09', gasto: 1000 }, { mes: '2026-10', gasto: 1100 }],
  proyeccion: [{ mes: '2026-12', gastoProyectado: 1200 }, { mes: '2027-01', gastoProyectado: 1200 }],
  resumen: 'Con base en tu promedio de los últimos 2 meses, se proyecta un gasto de 1200.00 al mes.',
};

const recomendaciones = {
  disponible: true,
  recomendaciones: [{
    id: 'rec-1',
    tipo: 'REDUCCION_GASTO',
    severidad: 'AVISO',
    titulo: 'Reduce un 10 % tu gasto en Alimentación',
    mensaje: 'Tu gasto en Alimentación subió 25 % respecto a los 30 días anteriores.',
    evidencia: { categoriaId: 'cat-alimentos' },
    generadaEn: '2026-11-20T10:00:00Z',
  }],
};

function montar(p: unknown = proyeccion, r: unknown = recomendaciones) {
  mocks.useAuth.mockReturnValue({
    contexto: {
      usuario: { id: 'usuario-1', correo: 'ana@correo.mx', nombres: 'Ana', apellidos: 'Pérez', telefono: null },
      espacios: [espacioPersonal],
    },
  });
  mocks.obtenerProyeccion.mockResolvedValue(p);
  mocks.obtenerRecomendaciones.mockResolvedValue(r);
  return render(<MemoryRouter><AnalisisPage /></MemoryRouter>);
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.descartarRecomendacion.mockResolvedValue({ id: 'rec-1', descartada: true });
  mocks.obtenerConsejos.mockResolvedValue({ disponible: false, mensaje: 'Registra tus ingresos y gastos para recibir consejos de ahorro.' });
});

describe('AnalisisPage', () => {
  it('muestra la proyección y las recomendaciones', async () => {
    montar();
    expect(await screen.findByText(/se proyecta un gasto de 1200.00 al mes/)).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Histórico y proyección de gastos/ })).toBeInTheDocument();
    expect(await screen.findByText('Reduce un 10 % tu gasto en Alimentación')).toBeInTheDocument();
    expect(screen.getByText('Aviso')).toBeInTheDocument();
    expect(screen.getByText(/subió 25 %/)).toBeInTheDocument();
  });

  it('descarta una recomendación y la quita de la lista', async () => {
    montar();
    await screen.findByText('Reduce un 10 % tu gasto en Alimentación');
    await userEvent.click(screen.getByRole('button', { name: 'Descartar' }));

    await waitFor(() => expect(mocks.descartarRecomendacion).toHaveBeenCalledWith('rec-1'));
    expect(screen.queryByText('Reduce un 10 % tu gasto en Alimentación')).not.toBeInTheDocument();
    expect(await screen.findByText('Recomendación descartada')).toBeInTheDocument();
  });

  it('muestra el aviso cuando no hay historial suficiente', async () => {
    montar(
      { disponible: false, diasFaltantes: 12, mensaje: 'Necesitas al menos 30 días de historial; te faltan 12.' },
      {
        disponible: false, diasFaltantes: 12,
        mensaje: 'Necesitas al menos 30 días de movimientos; te faltan 12.',
        recomendaciones: [],
      },
    );
    expect(await screen.findByText('Necesitas al menos 30 días de historial; te faltan 12.')).toBeInTheDocument();
    expect(screen.getByText('Necesitas al menos 30 días de movimientos; te faltan 12.')).toBeInTheDocument();
  });

  it('muestra el estado sin recomendaciones relevantes', async () => {
    montar(proyeccion, { disponible: true, recomendaciones: [] });
    expect(await screen.findByText('No encontramos cambios relevantes en tus hábitos.')).toBeInTheDocument();
  });
});

describe('Consejos para ahorrar', () => {
  const consejosIa = {
    disponible: true, origen: 'IA', modelo: 'gemini', generadoEn: '2026-11-20T10:00:00Z',
    consejos: [{ titulo: 'Cocina en casa', mensaje: 'Comer fuera es tu mayor gasto.', categoria: 'Alimentación', ahorroMensualEstimado: 450 }],
  };

  it('muestra los consejos generados con IA, el ahorro estimado y la aclaración', async () => {
    mocks.obtenerConsejos.mockResolvedValue(consejosIa);
    montar();
    expect(await screen.findByText('Cocina en casa')).toBeInTheDocument();
    expect(mocks.obtenerConsejos).toHaveBeenCalledWith('espacio-personal');
    expect(screen.getByText('Generado con IA')).toBeInTheDocument();
    expect(screen.getByText(/\$450 al mes/)).toBeInTheDocument();
    expect(screen.getByText('Categoría: Alimentación')).toBeInTheDocument();
    expect(screen.getByText(/No son asesoría financiera profesional/)).toBeInTheDocument();
  });

  it('muestra consejos básicos con el aviso cuando la IA no está disponible', async () => {
    mocks.obtenerConsejos.mockResolvedValue({
      ...consejosIa, origen: 'REGLAS', modelo: null,
      aviso: 'No pudimos generar consejos con IA en este momento; te mostramos consejos básicos.',
    });
    montar();
    expect(await screen.findByText('Consejos básicos')).toBeInTheDocument();
    expect(screen.getByText(/No pudimos generar consejos con IA/)).toBeInTheDocument();
  });

  it('pide registrar movimientos cuando no hay datos', async () => {
    montar();
    expect(await screen.findByText('Registra tus ingresos y gastos para recibir consejos de ahorro.')).toBeInTheDocument();
  });

  it('permite reintentar si falla la carga', async () => {
    mocks.obtenerConsejos.mockRejectedValueOnce(new Error('Sin conexión')).mockResolvedValueOnce(consejosIa);
    montar();
    expect(await screen.findByText('Sin conexión')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('Cocina en casa')).toBeInTheDocument();
  });
});
