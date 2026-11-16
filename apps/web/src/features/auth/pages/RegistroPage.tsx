import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ApiError } from '../../../shared/http/client';
import { Alerta, Boton, Campo, Logo, Tarjeta } from '../../../shared/ui/ui';
import { registrar } from '../api';
import { REGLAS_PASSWORD, RegistroForm, registroSchema } from '../validacion';
import { rutaDeRetorno } from '../returnTo';

export default function RegistroPage() {
  const nav = useNavigate();
  const location = useLocation();
  const volver = rutaDeRetorno(new URLSearchParams(location.search).get('volver'));
  const volverQuery = volver !== '/inicio' ? `?volver=${encodeURIComponent(volver)}` : '';
  const [error, setError] = useState<string | null>(null);
  const [duplicado, setDuplicado] = useState(false);
  const [verPass, setVerPass] = useState(false);
  const { register, handleSubmit, watch, formState: { errors, isSubmitting } } = useForm<RegistroForm>({
    resolver: zodResolver(registroSchema), defaultValues: { plan: 'INDIVIDUAL', familiaModo: 'NUEVA' }, mode: 'onTouched',
  });
  const plan = watch('plan'); const modo = watch('familiaModo'); const pass = watch('password') ?? '';

  const enviar = handleSubmit(async (d) => {
    setError(null); setDuplicado(false);
    try {
      await registrar({
        nombres: d.nombres, apellidos: d.apellidos, correo: d.correo, telefono: d.telefono, password: d.password, plan: d.plan,
        ...(d.plan === 'FAMILIAR' && d.familiaModo === 'NUEVA' && d.nombreFamilia ? { nombreFamilia: d.nombreFamilia } : {}),
        ...(d.plan === 'FAMILIAR' && d.familiaModo === 'UNIRME' ? { codigoFamilia: d.codigoFamilia } : {}),
      });
      nav(`/verificar${volverQuery}`, { state: { correo: d.correo.trim().toLowerCase() } });
    } catch (e) {
      if (e instanceof ApiError && e.codigo === 'CORREO_REGISTRADO') setDuplicado(true);
      setError(e instanceof Error ? e.message : 'Ocurrió un error inesperado');
    }
  });

  return (
    <Tarjeta ancho="ancho">
      <Logo />
      <h1>Crea tu cuenta</h1>
      <p className="subtitulo">Te enviaremos un código a tu correo para confirmar que eres tú.</p>
      {error ? <Alerta>{error}{duplicado ? <> <Link to={`/login${volverQuery}`}>Iniciar sesión</Link></> : null}</Alerta> : null}
      <form onSubmit={enviar} noValidate>
        <fieldset className="planes">
          <legend>¿Cómo vas a usar FinanzasSmart?</legend>
          <label className={`plan ${plan === 'INDIVIDUAL' ? 'plan--activo' : ''}`}>
            <input type="radio" value="INDIVIDUAL" {...register('plan')} />
            <span className="plan__titulo">Individual</span><span className="plan__texto">Solo mis finanzas</span>
          </label>
          <label className={`plan ${plan === 'FAMILIAR' ? 'plan--activo' : ''}`}>
            <input type="radio" value="FAMILIAR" {...register('plan')} />
            <span className="plan__titulo">Familiar</span><span className="plan__texto">Compartir con mi familia</span>
          </label>
        </fieldset>

        {plan === 'FAMILIAR' ? (
          <div className="bloque">
            <div className="segmentos" role="radiogroup" aria-label="Familia">
              <label className={modo === 'NUEVA' ? 'activo' : ''}><input type="radio" value="NUEVA" {...register('familiaModo')} />Crear una familia</label>
              <label className={modo === 'UNIRME' ? 'activo' : ''}><input type="radio" value="UNIRME" {...register('familiaModo')} />Tengo un código</label>
            </div>
            {modo === 'NUEVA'
              ? <Campo etiqueta="Nombre de la familia (opcional)" placeholder="Ej. Familia Rodríguez" error={errors.nombreFamilia?.message}
                  ayuda="Al terminar recibirás un código para compartirlo con los demás integrantes." {...register('nombreFamilia')} />
              : <Campo etiqueta="Código de familia" placeholder="FAM-XXXX-XXXX" autoCapitalize="characters" error={errors.codigoFamilia?.message}
                  ayuda="Pídeselo a quien administra tu familia." {...register('codigoFamilia')} />}
          </div>
        ) : null}

        <div className="fila">
          <Campo etiqueta="Nombre(s)" autoComplete="given-name" error={errors.nombres?.message} {...register('nombres')} />
          <Campo etiqueta="Apellidos" autoComplete="family-name" error={errors.apellidos?.message} {...register('apellidos')} />
        </div>
        <Campo etiqueta="Correo electrónico" type="email" autoComplete="email" inputMode="email" error={errors.correo?.message} {...register('correo')} />
        <Campo etiqueta="Teléfono" type="tel" autoComplete="tel" inputMode="tel" placeholder="871 123 4567" error={errors.telefono?.message} {...register('telefono')} />
        <Campo etiqueta="Contraseña" type={verPass ? 'text' : 'password'} autoComplete="new-password" error={errors.password?.message}
          derecha={<button type="button" className="ojo" onClick={() => setVerPass((v) => !v)} aria-label={verPass ? 'Ocultar contraseña' : 'Mostrar contraseña'}>{verPass ? 'Ocultar' : 'Ver'}</button>}
          {...register('password')} />
        <ul className="requisitos" aria-label="Requisitos de la contraseña">
          {REGLAS_PASSWORD.map((r) => <li key={r.id} className={r.ok(pass) ? 'ok' : ''}><span aria-hidden="true">{r.ok(pass) ? '✓' : '•'}</span> {r.texto}</li>)}
        </ul>
        <Campo etiqueta="Confirmar contraseña" type={verPass ? 'text' : 'password'} autoComplete="new-password" error={errors.confirmar?.message} {...register('confirmar')} />
        <Boton type="submit" cargando={isSubmitting}>Crear cuenta y enviar código</Boton>
      </form>
      <p className="enlace-centro">¿Ya tienes cuenta? <Link to={`/login${volverQuery}`}>Iniciar sesión</Link></p>
    </Tarjeta>
  );
}
