import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  salir: vi.fn(), listarPresupuestos: vi.fn(), listarMetas: vi.fn(), obtenerReporteCategorias: vi.fn(),
}));
vi.mock('../../src/features/auth/AuthContext', () => ({
  useAuth: () => ({
    contexto: {
      usuario: { nombres: 'Ana' },
      espacios: [{ id: 'personal-1', tipo: 'PERSONAL', moneda: 'MXN' }],
    },
    salir: mocks.salir,
  }),
}));
vi.mock('../../src/features/presupuestos/api', () => ({ listarPresupuestos: mocks.listarPresupuestos }));
vi.mock('../../src/features/metas/api', () => ({ listarMetas: mocks.listarMetas }));
vi.mock('../../src/features/reportes/api', () => ({ obtenerReporteCategorias: mocks.obtenerReporteCategorias }));

// Por defecto, sin movimientos: cada mes devuelve total 0.
beforeEach(() => {
  mocks.obtenerReporteCategorias.mockImplementation(async ({ tipo }: { tipo: string }) => ({ desde: null, hasta: null, tipo, total: 0, categorias: [] }));
});

import InicioPage from '../../src/features/auth/pages/InicioPage';

function mostrarInicio() {
  return render(
    <MemoryRouter initialEntries={['/inicio']}>
      <Routes>
        <Route path="/inicio" element={<InicioPage />} />
        <Route path="/perfil" element={<p>Perfil abierto</p>} />
        <Route path="/login" element={<p>Sesión cerrada</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('InicioPage: menú de perfil', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.salir.mockResolvedValue(undefined);
    mocks.listarPresupuestos.mockResolvedValue([]);
    mocks.listarMetas.mockResolvedValue([]);
  });

  it('ofrece modificar el perfil y cierra el menú al navegar', async () => {
    mostrarInicio();
    await screen.findByRole('heading', { name: 'Tus metas' });
    fireEvent.click(screen.getByRole('button', { name: 'Abrir opciones de perfil' }));
    fireEvent.click(screen.getByRole('link', { name: 'Modificar perfil' }));
    expect(screen.getByText('Perfil abierto')).toBeInTheDocument();
  });

  it('cierra las opciones con Escape', async () => {
    mostrarInicio();
    await screen.findByRole('heading', { name: 'Tus metas' });
    fireEvent.click(screen.getByRole('button', { name: 'Abrir opciones de perfil' }));
    act(() => fireEvent.keyDown(document, { key: 'Escape' }));
    expect(screen.queryByRole('group', { name: 'Opciones de perfil' })).not.toBeInTheDocument();
  });

  it('cierra sesión y navega al acceso', async () => {
    mostrarInicio();
    fireEvent.click(screen.getByRole('button', { name: 'Abrir opciones de perfil' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }));
    expect(await screen.findByText('Sesión cerrada')).toBeInTheDocument();
    expect(mocks.salir).toHaveBeenCalledOnce();
  });

  it('cambia el mes desde el selector y recarga el presupuesto del período', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 10, 17, 10));
    mostrarInicio();
    await screen.findByRole('heading', { name: 'Tus metas' });
    const selector = screen.getByLabelText('Mes');
    fireEvent.click(selector);
    fireEvent.click(screen.getByRole('button', { name: 'Marzo 2026' }));

    expect(selector).toHaveTextContent('Marzo 2026');
    await waitFor(() => expect(mocks.listarPresupuestos).toHaveBeenCalledWith('personal-1', '2026-03'));
    fireEvent.click(screen.getByRole('button', { name: 'Mes anterior: Febrero 2026' }));
    expect(selector).toHaveTextContent('Febrero 2026');
    await waitFor(() => expect(mocks.listarPresupuestos).toHaveBeenCalledWith('personal-1', '2026-02'));
    await screen.findByRole('heading', { name: 'Tus metas' });
    vi.useRealTimers();
  });
});

describe('InicioPage: controles', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.listarPresupuestos.mockResolvedValue([]);
    mocks.listarMetas.mockResolvedValue([]);
  });

  it('cerrar sesión no se dispara dos veces', async () => {
    mocks.salir.mockReturnValue(new Promise(() => {}));
    mostrarInicio();
    await screen.findByRole('heading', { name: 'Tus metas' });
    fireEvent.click(screen.getByRole('button', { name: 'Abrir opciones de perfil' }));
    const boton = screen.getByRole('button', { name: 'Cerrar sesión' });
    fireEvent.click(boton);
    fireEvent.click(screen.getByRole('button', { name: 'Cerrando sesión…' }));
    expect(mocks.salir).toHaveBeenCalledTimes(1);
  });

  it('las flechas del mes nunca piden un periodo vacío o inválido', async () => {
    mostrarInicio();
    await screen.findByRole('heading', { name: 'Tus metas' });
    fireEvent.click(screen.getByRole('button', { name: /^Mes siguiente/ }));
    fireEvent.click(screen.getByRole('button', { name: /^Mes anterior/ }));
    await screen.findByRole('heading', { name: 'Tus metas' });
    for (const [, periodo] of mocks.listarPresupuestos.mock.calls) expect(periodo).toMatch(/^\d{4}-(0[1-9]|1[0-2])$/);
  });
});

describe('InicioPage: selector de mes legible', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 10, 17, 10));
    mocks.listarPresupuestos.mockResolvedValue([]);
    mocks.listarMetas.mockResolvedValue([]);
  });
  afterEach(() => vi.useRealTimers());

  it('muestra "Noviembre 2026" en el encabezado oscuro', async () => {
    mostrarInicio();
    await screen.findByRole('heading', { name: 'Tus metas' });
    const selector = screen.getByLabelText('Mes');
    expect(selector).toHaveTextContent('Noviembre 2026');
    expect(selector).toHaveAccessibleName('Mes Noviembre 2026');
    expect(selector.closest('.selector-mes')).toHaveClass('selector-mes--sobre-oscuro');
    expect(mocks.listarPresupuestos).toHaveBeenCalledWith('personal-1', '2026-11');
  });
});

describe('InicioPage: gráfica de ingresos y gastos con datos reales', () => {
  const totales: Record<string, { INGRESO: number; GASTO: number }> = {
    '2026-06': { INGRESO: 0, GASTO: 0 },
    '2026-07': { INGRESO: 12000, GASTO: 8000 },
    '2026-08': { INGRESO: 12000, GASTO: 9500 },
    '2026-09': { INGRESO: 15000, GASTO: 7000 },
    '2026-10': { INGRESO: 12000, GASTO: 13000 },
    '2026-11': { INGRESO: 14000, GASTO: 6000 },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 10, 17, 10));
    mocks.listarPresupuestos.mockResolvedValue([]);
    mocks.listarMetas.mockResolvedValue([]);
    mocks.obtenerReporteCategorias.mockImplementation(async ({ desde, tipo }: { desde: string; tipo: 'INGRESO' | 'GASTO' }) => ({
      desde, hasta: null, tipo, total: totales[desde.slice(0, 7)]?.[tipo] ?? 0, categorias: [],
    }));
  });
  afterEach(() => vi.useRealTimers());

  it('pide ingresos y gastos de los 6 meses que terminan en el mes elegido, con rangos de mes completos', async () => {
    mostrarInicio();
    await screen.findByRole('heading', { name: 'Tus metas' });
    await waitFor(() => expect(mocks.obtenerReporteCategorias).toHaveBeenCalledTimes(12));
    expect(mocks.obtenerReporteCategorias).toHaveBeenCalledWith({ espacioId: 'personal-1', desde: '2026-06-01', hasta: '2026-06-30', tipo: 'INGRESO' });
    expect(mocks.obtenerReporteCategorias).toHaveBeenCalledWith({ espacioId: 'personal-1', desde: '2026-11-01', hasta: '2026-11-30', tipo: 'GASTO' });
    expect(mocks.obtenerReporteCategorias).not.toHaveBeenCalledWith(expect.objectContaining({ desde: '2026-12-01' }));
  });

  it('dibuja las barras con los totales y muestra el balance del mes elegido', async () => {
    mostrarInicio();
    const grafica = await screen.findByRole('img', { name: /Ingresos y gastos de 6 meses/ });
    expect(grafica.getAttribute('aria-label')).toContain('Nov: ingresos 14000, gastos 6000');
    expect(grafica.getAttribute('aria-label')).toContain('Oct: ingresos 12000, gastos 13000');
    const resumen = screen.getByLabelText('Resumen de Noviembre 2026');
    expect(resumen.tagName).toBe('DL');
    expect(resumen).toHaveTextContent('Ingresos de Noviembre 2026$14,000.00');
    expect(resumen).toHaveTextContent('Gastos$6,000.00');
    expect(resumen).toHaveTextContent('Balance+$8,000.00 a favor');
    await screen.findByRole('heading', { name: 'Tus metas' });
  });

  it('al cambiar de mes recalcula la serie y marca el balance negativo con texto, no solo color', async () => {
    mostrarInicio();
    await screen.findByRole('img', { name: /Ingresos y gastos de 6 meses/ });
    fireEvent.click(screen.getByRole('button', { name: 'Mes anterior: Octubre 2026' }));
    await waitFor(() => expect(mocks.obtenerReporteCategorias).toHaveBeenCalledWith(expect.objectContaining({ desde: '2026-05-01', hasta: '2026-05-31' })));
    const resumen = await screen.findByLabelText('Resumen de Octubre 2026');
    expect(resumen).toHaveTextContent('Balance−$1,000.00 en contra');
    await screen.findByRole('heading', { name: 'Tus metas' });
  });

  it('sin movimientos muestra el estado vacío de la gráfica', async () => {
    mocks.obtenerReporteCategorias.mockImplementation(async ({ tipo }: { tipo: string }) => ({ desde: null, hasta: null, tipo, total: 0, categorias: [] }));
    mostrarInicio();
    expect(await screen.findByText('Aún no hay movimientos para graficar')).toBeInTheDocument();
    expect(screen.queryByLabelText(/Resumen de/)).not.toBeInTheDocument();
    await screen.findByRole('heading', { name: 'Tus metas' });
  });

  it('"Disponible este mes" es ingresos menos gastos del mes elegido y muestra lo que queda de presupuesto', async () => {
    mocks.listarPresupuestos.mockResolvedValue([
      { id: 'p1', categoriaId: 'c1', categoriaNombre: 'Ropa', periodo: '2026-11', limite: 1000, umbralAlertaPct: 90, gastado: 400, porcentajeConsumo: 40, activo: true },
    ]);
    mostrarInicio();
    await screen.findByRole('img', { name: /Ingresos y gastos de 6 meses/ });
    const encabezado = screen.getByRole('banner');
    expect(encabezado).toHaveTextContent('DISPONIBLE ESTE MES$8,000.00Ingresos menos gastos de Noviembre 2026');
    expect(encabezado).toHaveTextContent('Te quedan $600.00 de tus presupuestos del mes');
    await screen.findByRole('heading', { name: 'Tus metas' });
  });

  it('si el mes cierra en negativo lo dice con texto y signo', async () => {
    mostrarInicio();
    await screen.findByRole('img', { name: /Ingresos y gastos de 6 meses/ });
    fireEvent.click(screen.getByRole('button', { name: 'Mes anterior: Octubre 2026' }));
    await screen.findByLabelText('Resumen de Octubre 2026');
    expect(screen.getByRole('banner')).toHaveTextContent('−$1,000.00Gastaste más de lo que ingresaste en Octubre 2026');
    await screen.findByRole('heading', { name: 'Tus metas' });
  });

  it('el aviso de presupuesto usa el umbral configurado en cada presupuesto', async () => {
    mocks.listarPresupuestos.mockResolvedValue([
      { id: 'p1', categoriaId: 'c1', categoriaNombre: 'Ropa', periodo: '2026-11', limite: 1000, umbralAlertaPct: 90, gastado: 850, porcentajeConsumo: 85, activo: true },
      { id: 'p2', categoriaId: 'c2', categoriaNombre: 'Comida', periodo: '2026-11', limite: 1000, umbralAlertaPct: 70, gastado: 750, porcentajeConsumo: 75, activo: true },
    ]);
    mostrarInicio();
    const aviso = await screen.findByRole('region', { name: 'Atención a tu presupuesto' });
    expect(aviso).toHaveTextContent('Comida va al 75% de su límite');
    expect(aviso).toHaveTextContent('Cerca del límite');
    expect(aviso).not.toHaveTextContent('Ropa');
    await screen.findByRole('heading', { name: 'Tus metas' });
  });

  it('si fallan los reportes avisa solo en la gráfica y permite reintentar', async () => {
    mocks.obtenerReporteCategorias.mockRejectedValueOnce(new Error('Sin conexión'));
    mostrarInicio();
    expect(await screen.findByRole('alert')).toHaveTextContent('Sin conexión');
    expect(screen.getByRole('heading', { name: 'Tus metas' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByRole('img', { name: /Ingresos y gastos de 6 meses/ })).toBeInTheDocument();
  });
});

describe('InicioPage: Tus metas', () => {
  const meta = (id: string, nombre: string, estado: string, porcentaje: number) => ({
    id, nombre, descripcion: null, montoObjetivo: 1000, monedaCodigo: 'MXN', fechaLimite: '2099-12-31',
    estado, aportado: porcentaje * 10, porcentaje, restante: 1000 - porcentaje * 10,
  });

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.listarPresupuestos.mockResolvedValue([]);
  });

  it('muestra todas las metas (no solo 2), en curso primero y sin las canceladas', async () => {
    mocks.listarMetas.mockResolvedValue([
      meta('m1', 'Laptop', 'LOGRADA', 100),
      meta('m2', 'Celular', 'ACTIVA', 0),
      meta('m3', 'Viaje', 'CANCELADA', 20),
      meta('m4', 'Bici', 'PAUSADA', 40),
      meta('m5', 'Curso', 'ACTIVA', 10),
    ]);
    mostrarInicio();
    const lista = await screen.findByRole('list', { name: '4 metas' });
    const nombres = [...lista.querySelectorAll('.inicio__meta-nombre')].map((enlace) => enlace.textContent);
    expect(nombres).toEqual(['Celular', 'Curso', 'Bici', 'Laptop']);
    expect(screen.queryByText('Viaje')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Bici' })).toHaveAttribute('href', '/metas/m4');
    expect(lista).toHaveTextContent('Pausada');
    expect(lista).toHaveTextContent('Lograda');
  });

  it('sin metas (o solo canceladas) invita a crear una', async () => {
    mocks.listarMetas.mockResolvedValue([meta('m3', 'Viaje', 'CANCELADA', 20)]);
    mostrarInicio();
    expect(await screen.findByText('Aún no tienes metas. Crea una meta de ahorro para comenzar.')).toBeInTheDocument();
  });
});
