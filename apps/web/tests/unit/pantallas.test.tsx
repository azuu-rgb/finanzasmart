import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { vi } from 'vitest';
import { ApiError } from '../../src/shared/http/client';

vi.mock('../../src/features/auth/api', () => ({
  iniciarSesion: vi.fn(), registrar: vi.fn(), verificar: vi.fn(), reenviarCodigo: vi.fn(),
  refrescarSesion: vi.fn().mockRejectedValue(new Error('x')), cerrarSesion: vi.fn(), miContexto: vi.fn(),
}));
import * as api from '../../src/features/auth/api';
import { AuthProvider } from '../../src/features/auth/AuthContext';
import LoginPage from '../../src/features/auth/pages/LoginPage';
import RegistroPage from '../../src/features/auth/pages/RegistroPage';
import VerificarPage from '../../src/features/auth/pages/VerificarPage';

const montar = (ui: React.ReactNode, inicial: any = '/') => render(
  <MemoryRouter initialEntries={[inicial]}><AuthProvider><Routes>
    <Route path="/" element={ui} /><Route path="/verificar" element={<VerificarPage />} /><Route path="/inicio" element={<p>INICIO</p>} />
    <Route path="/registro" element={<p>REGISTRO</p>} />
  </Routes></AuthProvider></MemoryRouter>);

beforeEach(() => vi.clearAllMocks());

describe('LoginPage', () => {
  it('muestra errores de validación sin llamar a la API', async () => {
    montar(<LoginPage />);
    await userEvent.click(screen.getByRole('button', { name: 'Iniciar sesión' }));
    expect(await screen.findByText('Escribe tu correo')).toBeInTheDocument();
    expect(api.iniciarSesion).not.toHaveBeenCalled();
  });
  it('credenciales incorrectas: muestra el mensaje genérico de la API', async () => {
    vi.mocked(api.iniciarSesion).mockRejectedValue(new ApiError(401, 'CREDENCIALES_INVALIDAS', 'Correo o contraseña incorrectos'));
    montar(<LoginPage />);
    await userEvent.type(screen.getByLabelText('Correo electrónico'), 'ana@correo.mx');
    await userEvent.type(screen.getByLabelText('Contraseña'), 'Mala12345');
    await userEvent.click(screen.getByRole('button', { name: 'Iniciar sesión' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Correo o contraseña incorrectos');
  });
  it('cuenta bloqueada: informa el bloqueo temporal', async () => {
    vi.mocked(api.iniciarSesion).mockRejectedValue(new ApiError(423, 'CUENTA_BLOQUEADA', 'x', { bloqueadoHasta: new Date(Date.now() + 900000).toISOString() }));
    montar(<LoginPage />);
    await userEvent.type(screen.getByLabelText('Correo electrónico'), 'ana@correo.mx');
    await userEvent.type(screen.getByLabelText('Contraseña'), 'Segura123');
    await userEvent.click(screen.getByRole('button', { name: 'Iniciar sesión' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('bloqueada temporalmente');
  });
  it('cuenta sin verificar: lleva a la pantalla del código', async () => {
    vi.mocked(api.iniciarSesion).mockRejectedValue(new ApiError(403, 'CORREO_NO_VERIFICADO', 'x'));
    montar(<LoginPage />);
    await userEvent.type(screen.getByLabelText('Correo electrónico'), 'Ana@Correo.mx');
    await userEvent.type(screen.getByLabelText('Contraseña'), 'Segura123');
    await userEvent.click(screen.getByRole('button', { name: 'Iniciar sesión' }));
    expect(await screen.findByRole('heading', { name: 'Verifica tu correo' })).toBeInTheDocument();
    expect(screen.getByText('ana@correo.mx')).toBeInTheDocument();
  });
});

describe('RegistroPage', () => {
  it('plan familiar: ofrece crear familia o usar un código', async () => {
    montar(<RegistroPage />);
    expect(screen.queryByText('Crear una familia')).not.toBeInTheDocument();
    await userEvent.click(screen.getByLabelText(/Familiar/));
    expect(screen.getByText('Crear una familia')).toBeInTheDocument();
    await userEvent.click(screen.getByLabelText('Tengo un código'));
    expect(screen.getByLabelText('Código de familia')).toBeInTheDocument();
  });
  it('muestra en vivo los requisitos de la contraseña', async () => {
    montar(<RegistroPage />);
    const lista = screen.getByRole('list', { name: 'Requisitos de la contraseña' });
    expect(lista.querySelectorAll('.ok')).toHaveLength(0);
    await userEvent.type(screen.getByLabelText('Contraseña'), 'Segura123');
    expect(lista.querySelectorAll('.ok')).toHaveLength(4);
  });
  it('envía el registro y avanza a verificar el código', async () => {
    vi.mocked(api.registrar).mockResolvedValue({ mensaje: 'ok', correo: 'ana@correo.mx', vigenciaMinutos: 10 });
    montar(<RegistroPage />);
    await userEvent.type(screen.getByLabelText('Nombre(s)'), 'Ana');
    await userEvent.type(screen.getByLabelText('Apellidos'), 'Pérez');
    await userEvent.type(screen.getByLabelText('Correo electrónico'), 'ana@correo.mx');
    await userEvent.type(screen.getByLabelText('Teléfono'), '8711234567');
    await userEvent.type(screen.getByLabelText('Contraseña'), 'Segura123');
    await userEvent.type(screen.getByLabelText('Confirmar contraseña'), 'Segura123');
    await userEvent.click(screen.getByRole('button', { name: /Crear cuenta y enviar código/ }));
    await waitFor(() => expect(api.registrar).toHaveBeenCalledWith(expect.objectContaining({ plan: 'INDIVIDUAL', correo: 'ana@correo.mx', telefono: '8711234567' })));
    expect(await screen.findByRole('heading', { name: 'Verifica tu correo' })).toBeInTheDocument();
  });
  it('correo ya registrado: ofrece iniciar sesión', async () => {
    vi.mocked(api.registrar).mockRejectedValue(new ApiError(409, 'CORREO_REGISTRADO', 'Ya existe una cuenta con ese correo'));
    montar(<RegistroPage />);
    await userEvent.type(screen.getByLabelText('Nombre(s)'), 'Ana');
    await userEvent.type(screen.getByLabelText('Apellidos'), 'Pérez');
    await userEvent.type(screen.getByLabelText('Correo electrónico'), 'ana@correo.mx');
    await userEvent.type(screen.getByLabelText('Teléfono'), '8711234567');
    await userEvent.type(screen.getByLabelText('Contraseña'), 'Segura123');
    await userEvent.type(screen.getByLabelText('Confirmar contraseña'), 'Segura123');
    await userEvent.click(screen.getByRole('button', { name: /Crear cuenta y enviar código/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Ya existe una cuenta');
  });
});

describe('VerificarPage', () => {
  const ir = () => montar(<p />, { pathname: '/verificar', state: { correo: 'ana@correo.mx' } });
  it('sin correo en el estado, regresa al registro', () => {
    montar(<p />, '/verificar');
    expect(screen.getByText('REGISTRO')).toBeInTheDocument();
  });
  it('convierte a mayúsculas, limita a 8 y habilita el botón solo con el código completo', async () => {
    ir();
    const campo = screen.getByLabelText('Código de verificación');
    const boton = screen.getByRole('button', { name: 'Verificar y entrar' });
    expect(boton).toBeDisabled();
    await userEvent.type(campo, 'abcd-2345xyz');
    expect(campo).toHaveValue('ABCD2345');
    expect(boton).toBeEnabled();
  });
  it('código incorrecto: muestra los intentos restantes', async () => {
    vi.mocked(api.verificar).mockRejectedValue(new ApiError(400, 'CODIGO_INVALIDO', 'El código no es correcto', { intentosRestantes: 3 }));
    ir();
    await userEvent.type(screen.getByLabelText('Código de verificación'), 'ABCD2345');
    await userEvent.click(screen.getByRole('button', { name: 'Verificar y entrar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Te quedan 3 intentos');
  });
  it('código correcto: inicia sesión y entra al inicio', async () => {
    vi.mocked(api.verificar).mockResolvedValue({ accessToken: 't', expiresIn: 900, usuario: { id: '1', correo: 'ana@correo.mx', nombres: 'Ana', apellidos: 'P' }, contexto: { usuario: { id: '1', correo: 'ana@correo.mx', nombres: 'Ana', apellidos: 'P', telefono: null }, espacios: [] } });
    ir();
    await userEvent.type(screen.getByLabelText('Código de verificación'), 'ABCD2345');
    await userEvent.click(screen.getByRole('button', { name: 'Verificar y entrar' }));
    expect(await screen.findByText('INICIO')).toBeInTheDocument();
    expect(api.verificar).toHaveBeenCalledWith('ana@correo.mx', 'ABCD2345');
  });
  it('no envía el código dos veces aunque se pulse de nuevo mientras verifica', async () => {
    vi.mocked(api.verificar).mockReturnValue(new Promise(() => {}));
    ir();
    await userEvent.type(screen.getByLabelText('Código de verificación'), 'ABCD2345');
    const boton = screen.getByRole('button', { name: 'Verificar y entrar' });
    fireEvent.click(boton);
    await waitFor(() => expect(boton).toBeDisabled());
    expect(boton).toHaveAttribute('aria-busy', 'true');
    fireEvent.submit(boton.closest('form')!);
    expect(api.verificar).toHaveBeenCalledTimes(1);
  });
  it('reenviar código se bloquea mientras la petición está en curso', async () => {
    vi.mocked(api.reenviarCodigo).mockReturnValue(new Promise(() => {}));
    montar(<p />, { pathname: '/verificar', state: { correo: 'ana@correo.mx', pendiente: true } });
    const reenviar = await screen.findByRole('button', { name: 'Reenviar código' });
    fireEvent.click(reenviar);
    await waitFor(() => expect(reenviar).toBeDisabled());
    fireEvent.click(reenviar);
    expect(api.reenviarCodigo).toHaveBeenCalledTimes(1);
  });
});

describe('LoginPage: recuperación de contraseña', () => {
  it('avisa como información, no como error', async () => {
    montar(<LoginPage />);
    await userEvent.click(screen.getByRole('button', { name: '¿Olvidaste tu contraseña?' }));
    expect(screen.getByRole('status')).toHaveTextContent('estará disponible próximamente');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
