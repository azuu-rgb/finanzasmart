import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Alerta, Boton, Logo } from '../../../shared/ui/ui';
import { useAuth } from '../AuthContext';

/** Pantalla provisional: el Dashboard real se construye en la HU del Módulo de operaciones. */
export default function InicioPage() {
  const { contexto, salir } = useAuth();
  const nav = useNavigate();
  const st = (useLocation().state ?? {}) as { bienvenida?: boolean; avisoFamilia?: string };
  const [copiado, setCopiado] = useState(false);
  if (!contexto) return null;
  const { usuario, espacios } = contexto;
  const familiar = espacios.find((e) => e.tipo === 'FAMILIAR');

  const copiar = async (codigo: string) => {
    try { await navigator.clipboard.writeText(codigo); setCopiado(true); setTimeout(() => setCopiado(false), 2000); } catch { /* sin permiso de portapapeles */ }
  };
  const compartir = async (codigo: string) => {
    const texto = `Únete a mi familia en FinanzasSmart con este código: ${codigo}`;
    if (navigator.share) { try { await navigator.share({ text: texto }); return; } catch { return; } }
    await copiar(codigo);
  };

  return (
    <div className="app">
      <header className="barra">
        <Logo />
        <div className="acciones"><Link to="/presupuestos" className="enlace">Presupuestos</Link><Link to="/metas" className="enlace">Metas</Link><Link to="/familia" className="enlace">Familia</Link><Link to="/perfil" className="enlace">Mi perfil</Link><Boton variante="secundario" onClick={async () => { await salir(); nav('/login', { replace: true }); }}>Cerrar sesión</Boton></div>
      </header>
      <main className="contenido">
        <h1>{st.bienvenida ? `¡Bienvenida, ${usuario.nombres}!` : `Hola, ${usuario.nombres}`}</h1>
        {st.bienvenida ? <Alerta tipo="exito">Tu cuenta quedó verificada. A partir de ahora entras solo con tu correo y contraseña.</Alerta> : null}
        {st.avisoFamilia ? <Alerta>El código de familia que usaste ya no era válido, así que no te unimos a la familia. Pídele a tu administrador uno nuevo.</Alerta> : null}

        {familiar?.codigo_familia ? (
          <section className="panel" aria-labelledby="cf">
            <h2 id="cf">Invita a tu familia</h2>
            <p>Comparte este código con quienes quieras agregar a <strong>{familiar.familia_nombre}</strong>. Lo usarán al crear su cuenta.</p>
            <div className="codigo-familia"><code>{familiar.codigo_familia}</code></div>
            <div className="acciones">
              <Boton variante="secundario" onClick={() => copiar(familiar.codigo_familia!)}>{copiado ? '¡Copiado!' : 'Copiar código'}</Boton>
              <Boton onClick={() => compartir(familiar.codigo_familia!)}>Compartir</Boton>
            </div>
            <p className="muted">Vence en 7 días y admite hasta 10 integrantes.</p>
          </section>
        ) : null}

        <section className="panel">
          <h2>Tus espacios</h2>
          <ul className="lista">
            {espacios.map((e) => (
              <li key={e.id}><strong>{e.tipo === 'PERSONAL' ? 'Personal' : e.familia_nombre}</strong><span className="etiqueta">{e.tipo === 'PERSONAL' ? 'Solo tú' : e.rol}</span></li>
            ))}
          </ul>
          <p><Link to="/presupuestos" className="enlace">Administrar presupuestos</Link></p>
          <p className="muted">El Dashboard con tus saldos y metas llegará en las siguientes historias.</p>
        </section>
      </main>
    </div>
  );
}
