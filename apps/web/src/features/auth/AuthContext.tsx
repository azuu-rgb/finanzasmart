import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { setAccessToken, setOnSesionExpirada } from '../../shared/http/client';
import * as authApi from './api';
import type { Contexto } from './api';

type Estado = 'cargando' | 'anonimo' | 'autenticado';
interface AuthValor {
  estado: Estado; contexto: Contexto | null;
  entrar(accessToken: string, contexto?: Contexto): Promise<void>; salir(): Promise<void>; refrescarContexto(): Promise<void>;
}
const Ctx = createContext<AuthValor | null>(null);
export const useAuth = () => { const v = useContext(Ctx); if (!v) throw new Error('useAuth fuera de AuthProvider'); return v; };

export function AuthProvider({ children }: { children: ReactNode }) {
  const [estado, setEstado] = useState<Estado>('cargando');
  const [contexto, setContexto] = useState<Contexto | null>(null);

  const limpiar = useCallback(() => { setAccessToken(null); setContexto(null); setEstado('anonimo'); }, []);

  const entrar = useCallback(async (token: string, ctx?: Contexto) => {
    setAccessToken(token);
    setContexto(ctx ?? (await authApi.miContexto()));
    setEstado('autenticado');
  }, []);

  const salir = useCallback(async () => { try { await authApi.cerrarSesion(); } catch { /* sin conexión: igual se limpia local */ } limpiar(); }, [limpiar]);

  const refrescarContexto = useCallback(async () => { setContexto(await authApi.miContexto()); }, []);

  useEffect(() => {
    setOnSesionExpirada(limpiar);
    let vivo = true;
    authApi.refrescarSesion()
      .then(async (s) => { if (vivo) await entrar(s.accessToken); })
      .catch(() => { if (vivo) limpiar(); });
    return () => { vivo = false; };
  }, [entrar, limpiar]);

  const valor = useMemo(() => ({ estado, contexto, entrar, salir, refrescarContexto }), [estado, contexto, entrar, salir, refrescarContexto]);
  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>;
}
