import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { vi } from 'vitest';
import { ApiError } from '../../src/shared/http/client';
import { contrasenaSchema, perfilSchema } from '../../src/features/perfil/validacion';

vi.mock('../../src/features/perfil/api', () => ({ obtenerPerfil: vi.fn(), actualizarPerfil: vi.fn(), cambiarContrasena: vi.fn() }));
const authMocks = vi.hoisted(() => ({ salir: vi.fn(), refrescarContexto: vi.fn().mockResolvedValue(undefined) }));
vi.mock('../../src/features/auth/AuthContext', () => ({ useAuth: () => authMocks }));
import * as api from '../../src/features/perfil/api';
import PerfilPage from '../../src/features/perfil/PerfilPage';

const perfil = { correo: 'ana@correo.mx', nombres: 'Ana', apellidos: 'Pérez López', telefono: '+528711234567', monedaCodigo: 'MXN' };
const montar = () => render(<MemoryRouter><PerfilPage /></MemoryRouter>);

beforeEach(() => { vi.clearAllMocks(); vi.mocked(api.obtenerPerfil).mockResolvedValue(perfil); });

describe('validación del perfil', () => {
  it('exige nombre, apellidos y teléfono de 10 dígitos', () => {
    expect(perfilSchema.safeParse({ ...perfil, nombres: ' ' }).success).toBe(false);
    expect(perfilSchema.safeParse({ ...perfil, telefono: '12345678' }).success).toBe(false);
    expect(perfilSchema.safeParse(perfil).success).toBe(true);
  });
  it('la nueva contraseña cumple la política, coincide con la confirmación y es distinta a la actual', () => {
    const ok = { actual: 'Segura123', nueva: 'NuevaClave99', confirmar: 'NuevaClave99' };
    expect(contrasenaSchema.safeParse(ok).success).toBe(true);
    expect(contrasenaSchema.safeParse({ ...ok, nueva: 'corta', confirmar: 'corta' }).success).toBe(false);
    expect(contrasenaSchema.safeParse({ ...ok, confirmar: 'Otra12345' }).success).toBe(false);
    expect(contrasenaSchema.safeParse({ actual: 'Segura123', nueva: 'Segura123', confirmar: 'Segura123' }).success).toBe(false);
  });
});

describe('PerfilPage · datos', () => {
  it('permite cerrar sesión desde la pantalla de perfil', async () => {
    authMocks.salir.mockResolvedValue(undefined);
    montar();
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }));
    expect(authMocks.salir).toHaveBeenCalledOnce();
  });

  it('carga los datos y guarda los cambios mostrando "Perfil actualizado"', async () => {
    vi.mocked(api.actualizarPerfil).mockResolvedValue({ ...perfil, nombres: 'Ana María', monedaCodigo: 'USD' });
    montar();
    const nombres = await screen.findByLabelText('Nombres');
    expect(nombres).toHaveValue('Ana');
    expect(screen.getByLabelText('Correo electrónico')).toBeDisabled();
    await userEvent.clear(nombres);
    await userEvent.type(nombres, 'Ana María');
    await userEvent.selectOptions(screen.getByLabelText('Moneda preferida'), 'USD');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByText('Perfil actualizado')).toBeInTheDocument();
    expect(api.actualizarPerfil).toHaveBeenCalledWith({ nombres: 'Ana María', apellidos: 'Pérez López', telefono: '+528711234567', monedaCodigo: 'USD' });
  });
  it('no llama a la API si hay datos inválidos', async () => {
    montar();
    const nombres = await screen.findByLabelText('Nombres');
    await userEvent.clear(nombres);
    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByText('Escribe tu nombre')).toBeInTheDocument();
    expect(api.actualizarPerfil).not.toHaveBeenCalled();
  });
});

describe('PerfilPage · contraseña', () => {
  const llenar = async (actual: string, nueva: string, confirmar = nueva) => {
    await screen.findByLabelText('Nombres');
    await userEvent.type(screen.getByLabelText('Contraseña actual'), actual);
    await userEvent.type(screen.getByLabelText('Nueva contraseña'), nueva);
    await userEvent.type(screen.getByLabelText('Confirmar nueva contraseña'), confirmar);
    await userEvent.click(screen.getByRole('button', { name: 'Cambiar contraseña' }));
  };
  it('cambio correcto: avisa que se cerraron las otras sesiones y limpia el formulario', async () => {
    vi.mocked(api.cambiarContrasena).mockResolvedValue(undefined);
    montar();
    await llenar('Segura123', 'NuevaClave99');
    expect(await screen.findByText(/Contraseña actualizada/)).toHaveTextContent('otras sesiones');
    expect(api.cambiarContrasena).toHaveBeenCalledWith('Segura123', 'NuevaClave99');
    await waitFor(() => expect(screen.getByLabelText('Contraseña actual')).toHaveValue(''));
  });
  it('contraseña actual incorrecta: el error aparece en el campo', async () => {
    vi.mocked(api.cambiarContrasena).mockRejectedValue(new ApiError(401, 'CONTRASENA_ACTUAL_INCORRECTA', 'La contraseña actual es incorrecta'));
    montar();
    await llenar('Equivocada1', 'NuevaClave99');
    expect(await screen.findByText('La contraseña actual es incorrecta')).toBeInTheDocument();
  });
  it('no envía si la nueva no cumple la política o no coincide', async () => {
    montar();
    await llenar('Segura123', 'corta');
    expect(await screen.findByText('La contraseña no cumple los requisitos')).toBeInTheDocument();
    expect(api.cambiarContrasena).not.toHaveBeenCalled();
  });
});

describe('PerfilPage · botón de cerrar sesión', () => {
  it('tiene estilo del sistema y no se dispara dos veces', async () => {
    authMocks.salir.mockReturnValue(new Promise(() => {}));
    montar();
    const boton = screen.getByRole('button', { name: 'Cerrar sesión' });
    expect(boton).toHaveClass('boton', 'boton--secundario', 'perfil__salir');
    await userEvent.click(boton);
    expect(boton).toBeDisabled();
    await userEvent.click(boton);
    expect(authMocks.salir).toHaveBeenCalledTimes(1);
  });
});
