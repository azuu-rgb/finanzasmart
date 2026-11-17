import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Selector, SelectorMes } from '../../src/shared/ui/Selector';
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

  it('muestra "Noviembre 2026" y entrega el valor ISO', () => {
    const alCambiar = vi.fn();
    render(<SelectorMes valor="2026-11" alCambiar={alCambiar} />);
    const control = screen.getByLabelText('Mes');
    expect(control).toHaveDisplayValue('Noviembre 2026');
    expect(screen.getByRole('option', { name: 'Octubre 2026' })).toHaveValue('2026-10');
    expect(screen.queryByRole('option', { name: /2026-11|11\/2026/ })).not.toBeInTheDocument();
    expect(control).toHaveClass('fecha');
    fireEvent.change(control, { target: { value: '2026-10' } });
    expect(alCambiar).toHaveBeenCalledWith('2026-10');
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
