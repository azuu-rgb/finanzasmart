import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Boton } from '../../src/shared/ui/ui';
import { DialogoConfirmacion } from '../../src/shared/ui/DialogoConfirmacion';
import { LimiteError } from '../../src/shared/ui/LimiteError';

describe('Boton', () => {
  it('es type="button" por defecto para no enviar formularios por accidente', () => {
    const enviar = vi.fn((evento: React.FormEvent) => evento.preventDefault());
    render(<form onSubmit={enviar}><Boton>Acción</Boton></form>);
    expect(screen.getByRole('button', { name: 'Acción' })).toHaveAttribute('type', 'button');
  });

  it('cargando gana sobre disabled={false}: se deshabilita y anuncia aria-busy', () => {
    render(<Boton cargando disabled={false}>Guardar</Boton>);
    const boton = screen.getByRole('button', { name: 'Guardar' });
    expect(boton).toBeDisabled();
    expect(boton).toHaveAttribute('aria-busy', 'true');
  });

  it('conserva las clases del sistema cuando recibe className', () => {
    render(<Boton variante="secundario" className="perfil__salir">Cerrar sesión</Boton>);
    expect(screen.getByRole('button', { name: 'Cerrar sesión' })).toHaveClass('boton', 'boton--secundario', 'perfil__salir');
  });

  it('ofrece variantes de peligro, enlace y tamaño compacto', () => {
    render(<><Boton variante="peligro" tamano="compacto">Borrar</Boton><Boton variante="enlace">Ver</Boton></>);
    expect(screen.getByRole('button', { name: 'Borrar' })).toHaveClass('boton--peligro', 'boton--compacto');
    expect(screen.getByRole('button', { name: 'Ver' })).toHaveClass('boton--enlace');
  });
});

describe('DialogoConfirmacion', () => {
  it('pide confirmar y bloquea los botones mientras la acción está en curso', async () => {
    const confirmar = vi.fn();
    const cancelar = vi.fn();
    const { rerender } = render(
      <DialogoConfirmacion abierto titulo="Cancelar meta" textoConfirmar="Sí, cancelar" alConfirmar={confirmar} alCancelar={cancelar}>
        <p>¿Seguro?</p>
      </DialogoConfirmacion>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Volver' }));
    expect(cancelar).toHaveBeenCalledOnce();
    await userEvent.click(screen.getByRole('button', { name: 'Sí, cancelar' }));
    expect(confirmar).toHaveBeenCalledOnce();

    rerender(
      <DialogoConfirmacion abierto ocupado titulo="Cancelar meta" textoConfirmar="Sí, cancelar" alConfirmar={confirmar} alCancelar={cancelar}>
        <p>¿Seguro?</p>
      </DialogoConfirmacion>,
    );
    expect(screen.getByRole('button', { name: 'Sí, cancelar' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Volver' })).toBeDisabled();
  });
});

describe('LimiteError', () => {
  it('muestra un mensaje con opción de recargar en lugar de una pantalla en blanco', () => {
    const consola = vi.spyOn(console, 'error').mockImplementation(() => {});
    const Falla = () => { throw new Error('Failed to fetch dynamically imported module'); };
    render(<LimiteError><Falla /></LimiteError>);
    expect(screen.getByRole('alert')).toHaveTextContent('Algo salió mal');
    expect(screen.getByRole('button', { name: 'Recargar' })).toBeInTheDocument();
    consola.mockRestore();
  });
});
