import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ApiError } from '../../../shared/http/client';
import { Alerta, Boton, Campo, Logo, Tarjeta } from '../../../shared/ui/ui';
import { reenviarCodigo, verificar } from '../api';
import { useAuth } from '../AuthContext';
import { codigoSchema } from '../validacion';
import { rutaDeRetorno } from '../returnTo';

const ESPERA = 60;

export default function VerificarPage() {
  const { entrar } = useAuth();
  const nav = useNavigate();
  const location = useLocation();
  const st = (location.state ?? {}) as { correo?: string; pendiente?: boolean };
  const volver = rutaDeRetorno(new URLSearchParams(location.search).get('volver'));
  const volverQuery = volver !== '/inicio' ? `?volver=${encodeURIComponent(volver)}` : '';
  const [codigo, setCodigo] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(st.pendiente ? 'Tu cuenta aún no está verificada. Escribe el código que te enviamos o pide uno nuevo.' : null);
  const [enviando, setEnviando] = useState(false);
  const [reenviando, setReenviando] = useState(false);
  const [espera, setEspera] = useState(st.pendiente ? 0 : ESPERA);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { inputRef.current?.focus(); }, []);
  useEffect(() => {
    if (espera <= 0) return;
    const t = setTimeout(() => setEspera((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [espera]);

  if (!st.correo) return <Navigate to={`/registro${volverQuery}`} replace />;
  const correo = st.correo;

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null); setInfo(null);
    if (enviando) return;
    const v = codigoSchema.safeParse(codigo);
    if (!v.success) { setError(v.error.issues[0].message); return; }
    setEnviando(true);
    try {
      const s = await verificar(correo, v.data);
      await entrar(s.accessToken, s.contexto);
      nav(volver, { replace: true, state: volver === '/inicio' ? { bienvenida: true, avisoFamilia: s.avisoFamilia } : undefined });
    } catch (err) {
      if (err instanceof ApiError && err.codigo === 'CODIGO_INVALIDO' && typeof err.extra.intentosRestantes === 'number')
        setError(`El código no es correcto. Te quedan ${err.extra.intentosRestantes} intento${err.extra.intentosRestantes === 1 ? '' : 's'}.`);
      else setError(err instanceof Error ? err.message : 'Ocurrió un error inesperado');
    } finally { setEnviando(false); }
  };

  const reenviar = async () => {
    if (reenviando) return;
    setError(null); setInfo(null); setReenviando(true);
    try { await reenviarCodigo(correo); setInfo('Si tu cuenta está pendiente, te enviamos un código nuevo. Revisa también tu carpeta de spam.'); setCodigo(''); setEspera(ESPERA); }
    catch (err) { setError(err instanceof Error ? err.message : 'No pudimos reenviar el código'); }
    finally { setReenviando(false); }
  };

  return (
    <Tarjeta>
      <Logo />
      <h1>Verifica tu correo</h1>
      <p className="subtitulo">Enviamos un código de 8 caracteres a <strong>{correo}</strong>. Vence en 10 minutos.</p>
      {info ? <Alerta tipo="info">{info}</Alerta> : null}
      {error ? <Alerta>{error}</Alerta> : null}
      <form onSubmit={enviar} noValidate>
        <Campo ref={inputRef} etiqueta="Código de verificación" value={codigo} onChange={(e) => setCodigo(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8))}
          className="codigo" autoComplete="one-time-code" autoCapitalize="characters" spellCheck={false} placeholder="ABCD2345" maxLength={8} />
        <Boton type="submit" cargando={enviando} disabled={codigo.length !== 8}>Verificar y entrar</Boton>
      </form>
      <p className="enlace-centro">
        {espera > 0 ? <span className="muted">¿No llegó? Podrás pedir otro en {espera} s</span>
          : <Boton variante="enlace" cargando={reenviando} onClick={() => void reenviar()}>Reenviar código</Boton>}
      </p>
      <hr className="separador" />
      <p className="enlace-centro"><Link to={`/registro${volverQuery}`}>Cambiar mis datos</Link> · <Link to={`/login${volverQuery}`}>Iniciar sesión</Link></p>
    </Tarjeta>
  );
}
