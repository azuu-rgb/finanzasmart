import { useState } from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Selector } from '../../src/shared/ui/Selector';
import { SelectorMes } from '../../src/shared/ui/SelectorMes';
import { BotonAnadir } from '../../src/shared/ui/BotonAnadir';
import { AyudaFecha, Fecha } from '../../src/shared/ui/Fecha';

describe('Selector', () => {
  it('se asocia a su etiqueta y avisa los cambios', async () => {
    const alCambiar = vi.fn();
    render(<Selector etiqueta="Espacio" defaultValue="p" onChange={(evento) => alCambiar(evento.target.value)}>
      <option value="p">Personal</option><option value="f">Familia</option>
    </Selector>);
    const control = screen.getByLabelText('Espacio');
    expect(control.tagName).toBe('SELECT');
    expect(control).toHaveClass('selector__control');
    await userEvent.selectOptions(control, 'f');
    expect(alCambiar).toHaveBeenCalledWith('f');
  });

  it('muestra el error con aria-invalid, aria-describedby y role="alert"', () => {
    render(<Selector etiqueta="Categoría" error="Elige una categoría"><option value="">—</option></Selector>);
    const control = screen.getByLabelText('Categoría');
    const error = screen.getByRole('alert');
    expect(error).toHaveTextContent('Elige una categoría');
    expect(control).toHaveAttribute('aria-invalid', 'true');
    expect(control).toHaveAttribute('aria-describedby', error.id);
  });

  it('tiene variante para encabezados oscuros y respeta disabled', () => {
    render(<Selector etiqueta="Mes" variante="sobre-oscuro" disabled><option>Noviembre 2026</option></Selector>);
    expect(screen.getByLabelText('Mes')).toBeDisabled();
    expect(screen.getByLabelText('Mes').closest('.selector')).toHaveClass('selector--sobre-oscuro');
  });
});

describe('SelectorMes', () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(2026, 10, 17, 10)); });
  afterEach(() => vi.useRealTimers());

  function Controlado({ inicial = '2026-11', alCambiar = vi.fn(), ...props }: { inicial?: string; alCambiar?: (mes: string) => void; minimo?: string; maximo?: string; variante?: 'claro' | 'sobre-oscuro' }) {
    const [valor, setValor] = useState(inicial);
    return <SelectorMes {...props} valor={valor} alCambiar={(mes) => { alCambiar(mes); setValor(mes); }} />;
  }

  it('muestra "Noviembre 2026" con nombre accesible y sin lista larga', () => {
    render(<Controlado />);
    const boton = screen.getByLabelText('Mes');
    expect(boton).toHaveAccessibleName('Mes Noviembre 2026');
    expect(boton).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('option')).not.toBeInTheDocument();
    expect(document.body).not.toHaveTextContent(/2026-11|11\/2026/);
  });

  it('las flechas pasan al mes anterior y al siguiente, cruzando el año', async () => {
    const alCambiar = vi.fn();
    render(<Controlado inicial="2026-12" alCambiar={alCambiar} />);
    await userEvent.click(screen.getByRole('button', { name: 'Mes siguiente: Enero 2027' }));
    expect(alCambiar).toHaveBeenLastCalledWith('2027-01');
    await userEvent.click(screen.getByRole('button', { name: 'Mes anterior: Diciembre 2026' }));
    expect(alCambiar).toHaveBeenLastCalledWith('2026-12');
  });

  it('abre un panel con el año y los 12 meses; elegir uno cierra y devuelve el foco', async () => {
    const alCambiar = vi.fn();
    render(<Controlado alCambiar={alCambiar} />);
    const boton = screen.getByLabelText('Mes');
    await userEvent.click(boton);
    const panel = screen.getByRole('dialog', { name: 'Elegir mes' });
    expect(boton).toHaveAttribute('aria-expanded', 'true');
    expect(within(panel).getByText('2026')).toBeInTheDocument();
    expect(within(panel).getAllByRole('button', { pressed: false }).length + within(panel).getAllByRole('button', { pressed: true }).length).toBe(12);
    const actual = within(panel).getByRole('button', { name: 'Noviembre 2026' });
    expect(actual).toHaveAttribute('aria-pressed', 'true');
    expect(actual).toHaveFocus();
    await userEvent.click(within(panel).getByRole('button', { name: 'Marzo 2026' }));
    expect(alCambiar).toHaveBeenCalledWith('2026-03');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(boton).toHaveFocus();
    expect(boton).toHaveTextContent('Marzo 2026');
  });

  it('cambia de año dentro del panel y vuelve a este mes', async () => {
    const alCambiar = vi.fn();
    render(<Controlado inicial="2026-03" alCambiar={alCambiar} />);
    await userEvent.click(screen.getByLabelText('Mes'));
    await userEvent.click(screen.getByRole('button', { name: 'Año anterior: 2025' }));
    await userEvent.click(screen.getByRole('button', { name: 'Julio 2025' }));
    expect(alCambiar).toHaveBeenLastCalledWith('2025-07');
    await userEvent.click(screen.getByLabelText('Mes'));
    await userEvent.click(screen.getByRole('button', { name: 'Este mes' }));
    expect(alCambiar).toHaveBeenLastCalledWith('2026-11');
  });

  it('se maneja con teclado: flechas entre meses, Enter elige y Escape cierra', async () => {
    const alCambiar = vi.fn();
    render(<Controlado alCambiar={alCambiar} />);
    await userEvent.click(screen.getByLabelText('Mes'));
    await userEvent.keyboard('{ArrowUp}');
    expect(screen.getByRole('button', { name: 'Agosto 2026' })).toHaveFocus();
    await userEvent.keyboard('{ArrowLeft}');
    expect(screen.getByRole('button', { name: 'Julio 2026' })).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    expect(alCambiar).toHaveBeenCalledWith('2026-07');
    await userEvent.click(screen.getByLabelText('Mes'));
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Mes')).toHaveFocus();
  });

  it('respeta los límites: deshabilita flechas y meses fuera de rango', async () => {
    const alCambiar = vi.fn();
    render(<Controlado alCambiar={alCambiar} minimo="2026-10" maximo="2026-11" />);
    expect(screen.getByRole('button', { name: /^Mes siguiente/ })).toBeDisabled();
    await userEvent.click(screen.getByLabelText('Mes'));
    expect(screen.getByRole('button', { name: 'Diciembre 2026' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Septiembre 2026' })).toBeDisabled();
    expect(screen.getByRole('button', { name: /^Año siguiente/ })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Diciembre 2026' }));
    expect(alCambiar).not.toHaveBeenCalled();
  });

  it('cierra al tocar fuera y tiene variante para el encabezado oscuro', async () => {
    render(<div><Controlado variante="sobre-oscuro" /><p>Fuera</p></div>);
    expect(screen.getByLabelText('Mes').closest('.selector-mes')).toHaveClass('selector-mes--sobre-oscuro');
    await userEvent.click(screen.getByLabelText('Mes'));
    await userEvent.click(screen.getByText('Fuera'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('Fecha y AyudaFecha', () => {
  it('muestra la fecha legible con su valor ISO en dateTime', () => {
    render(<Fecha valor="2026-11-01" formato="larga" />);
    const fecha = screen.getByText('1 de noviembre de 2026');
    expect(fecha).toHaveAttribute('dateTime', '2026-11-01');
    expect(fecha).toHaveClass('fecha');
  });

  it('la ayuda bajo el input de fecha solo aparece con una fecha válida', () => {
    const { container, rerender } = render(<p><AyudaFecha prefijo="Se registrará el" valor="2026-11-17" /></p>);
    expect(container).toHaveTextContent('Se registrará el 17 de noviembre de 2026');
    rerender(<p><AyudaFecha prefijo="Se registrará el" valor="" /></p>);
    expect(container).toHaveTextContent('');
  });
});

describe('BotonAnadir', () => {
  it('muestra el texto con el icono decorativo y el estilo compartido', () => {
    render(<BotonAnadir etiqueta="Nueva meta" />);
    const boton = screen.getByRole('button', { name: 'Nueva meta' });
    expect(boton).toHaveClass('boton', 'boton-anadir');
    expect(boton).toHaveAttribute('type', 'button');
    expect(boton.querySelector('.boton-anadir__icono')).toHaveAttribute('aria-hidden', 'true');
  });

  it('se bloquea mientras carga y cuando está deshabilitado', async () => {
    const alPulsar = vi.fn();
    const { rerender } = render(<BotonAnadir etiqueta="Nuevo presupuesto" cargando onClick={alPulsar} />);
    const boton = screen.getByRole('button', { name: 'Nuevo presupuesto' });
    expect(boton).toBeDisabled();
    expect(boton).toHaveAttribute('aria-busy', 'true');
    rerender(<BotonAnadir etiqueta="Nuevo presupuesto" disabled onClick={alPulsar} />);
    await userEvent.click(boton);
    expect(alPulsar).not.toHaveBeenCalled();
  });
});
