import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { vi } from 'vitest';

vi.mock('../../src/features/auth/AuthContext', () => ({ useAuth: () => ({ salir: vi.fn() }) }));
import {
  Anillo, BarraApilada, BarraProgreso, BarrasMensuales, Dona, EtiquetaEstado, etiquetaMonto, maximoRedondo,
  LineaAcumulada, NavegacionInferior, estadoPresupuesto,
} from '../../src/shared/ui/graficos';

describe('gráficos accesibles', () => {
  it.each([0, 100, 125])('Dona resume el consumo de %s%% y ofrece estado vacío', (porcentaje) => {
    const { rerender } = render(<Dona segmentos={[{ nombre: 'Alimentación', valor: 50 }]} porcentaje={porcentaje} />);
    expect(screen.getByRole('img')).toHaveAttribute('aria-label', `${porcentaje}% gastado; 1 categorías`);
    rerender(<Dona segmentos={[]} porcentaje={0} />);
    expect(screen.getByText('Aún no hay datos para graficar')).toBeInTheDocument();
  });

  it.each([0, 100, 140])('Anillo expone %s%% y limita visualmente el exceso', (porcentaje) => {
    render(<Anillo porcentaje={porcentaje} />);
    expect(screen.getByRole('img')).toHaveAttribute('aria-label', `Progreso: ${Math.min(100, porcentaje)}%`);
  });

  it.each([0, 100, 140])('BarraProgreso expone el progreso %s%%', (porcentaje) => {
    render(<BarraProgreso porcentaje={porcentaje} etiqueta="Progreso" />);
    expect(screen.getByRole('progressbar', { name: 'Progreso' })).toHaveAttribute('aria-valuenow', String(Math.min(100, porcentaje)));
  });

  it('BarrasMensuales tiene resumen accesible y vacío explícito', () => {
    const { rerender } = render(<BarrasMensuales meses={[{ mes: 'ene', ingresos: 100, gastos: 70 }]} />);
    expect(screen.getByRole('img')).toHaveAttribute('aria-label', 'Ingresos y gastos de 1 meses. ene: ingresos 100, gastos 70');
    rerender(<BarrasMensuales meses={[]} />);
    expect(screen.getByText('Aún no hay movimientos para graficar')).toBeInTheDocument();
  });

  it('LineaAcumulada indica si no hay aportes y etiqueta los datos reales', () => {
    const { rerender } = render(<LineaAcumulada aportes={[]} objetivo={100} />);
    expect(screen.getByText('Aún no hay aportes para graficar')).toBeInTheDocument();
    rerender(<LineaAcumulada aportes={[{ fecha: 'ene', acumulado: 20 }]} objetivo={100} />);
    expect(screen.getByRole('img')).toHaveAttribute('aria-label', 'Aportes acumulados y plan de ahorro. 1 aportes; total actual 20; objetivo 100');
    expect(screen.getByText('Plan lineal no disponible')).toBeInTheDocument();
  });

  it('LineaAcumulada admite objetivos de 0%, 100% y más de 100%', () => {
    const { rerender } = render(<LineaAcumulada aportes={[{ fecha: 'ene', acumulado: 0 }]} objetivo={100} />);
    expect(screen.getByRole('img')).toHaveAttribute('aria-label', expect.stringContaining('total actual 0'));
    rerender(<LineaAcumulada aportes={[{ fecha: 'ene', acumulado: 100 }]} objetivo={100} />);
    expect(screen.getByRole('img')).toHaveAttribute('aria-label', expect.stringContaining('total actual 100'));
    rerender(<LineaAcumulada aportes={[{ fecha: 'ene', acumulado: 120 }]} objetivo={100} />);
    expect(screen.getByRole('img')).toHaveAttribute('aria-label', expect.stringContaining('total actual 120'));
  });

  it('BarraApilada resume y explica su estado vacío', () => {
    const { rerender } = render(<BarraApilada segmentos={[]} />);
    expect(screen.getByText('Aún no hay gastos por integrante para graficar')).toBeInTheDocument();
    rerender(<BarraApilada segmentos={[{ nombre: 'Ana', valor: 3 }, { nombre: 'Luis', valor: 1 }]} />);
    expect(screen.getByRole('img')).toHaveAttribute('aria-label', 'Gastos por integrante: Ana 75%, Luis 25%');
  });

  it.each([
    [0, 'En orden'],
    [79.9, 'En orden'],
    [80, 'Cerca del límite'],
    [100, 'Cerca del límite'],
    [100.1, 'Excedido'],
  ])('EtiquetaEstado para %s%% es %s', (porcentaje, texto) => {
    render(<EtiquetaEstado porcentaje={porcentaje} />);
    expect(screen.getByText(texto)).toBeInTheDocument();
  });

  it('centraliza los umbrales', () => {
    expect([estadoPresupuesto(79.99), estadoPresupuesto(80), estadoPresupuesto(100), estadoPresupuesto(100.01)])
      .toEqual(['orden', 'cerca', 'cerca', 'excedido']);
  });
});

it('el componente de navegación marca la ruta actual', () => {
  render(<MemoryRouter initialEntries={['/metas']}><NavegacionInferior /></MemoryRouter>);
  expect(screen.getByRole('link', { name: 'Metas' })).toHaveAttribute('aria-current', 'page');
});

describe('fechas del eje de LineaAcumulada', () => {
  it('muestra el nombre del mes y el año en lugar de la fecha numérica', () => {
    render(<LineaAcumulada aportes={[{ fecha: '2026-02-01', acumulado: 20 }, { fecha: '2026-11-16', acumulado: 80 }]} objetivo={100} />);
    expect(screen.getByText('Febrero 2026')).toBeInTheDocument();
    expect(screen.getByText('Noviembre 2026')).toBeInTheDocument();
    expect(screen.queryByText('2026-11-16')).not.toBeInTheDocument();
  });

  it('no repite la etiqueta cuando todos los aportes son del mismo mes', () => {
    render(<LineaAcumulada aportes={[{ fecha: '2026-11-01', acumulado: 20 }, { fecha: '2026-11-16', acumulado: 80 }]} objetivo={100} />);
    expect(screen.getAllByText('Noviembre 2026')).toHaveLength(1);
  });
});

describe('BarrasMensuales · eje dentro del recuadro', () => {
  it('redondea el máximo y abrevia las etiquetas del eje', () => {
    expect([maximoRedondo(10000), maximoRedondo(2900), maximoRedondo(13000), maximoRedondo(1), maximoRedondo(0)])
      .toEqual([10000, 5000, 20000, 1, 1]);
    expect(etiquetaMonto(10000)).toBe('10 mil');
    expect(etiquetaMonto(1500000)).toBe('1.5 M');
    expect(etiquetaMonto(0)).toBe('0');
  });

  it('dibuja las etiquetas del eje y las barras dentro del área visible', () => {
    const { container } = render(<BarrasMensuales meses={['Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov'].map((mes, i) => ({
      mes, ingresos: i === 5 ? 10000 : 0, gastos: i === 5 ? 2900 : 0,
    }))} />);
    const etiquetas = [...container.querySelectorAll('text[text-anchor="end"]')].map((t) => t.textContent);
    expect(etiquetas).toEqual(['0', '5 mil', '10 mil']);
    for (const texto of container.querySelectorAll('text[text-anchor="end"]')) expect(Number(texto.getAttribute('x'))).toBeGreaterThanOrEqual(50);
    for (const barra of container.querySelectorAll('rect')) {
      const x = Number(barra.getAttribute('x'));
      expect(x).toBeGreaterThanOrEqual(58);
      expect(x + Number(barra.getAttribute('width'))).toBeLessThanOrEqual(334);
    }
  });
});
