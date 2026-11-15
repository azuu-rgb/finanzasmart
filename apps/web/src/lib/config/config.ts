export interface AppConfig { apiBaseUrl: string }
let cfg: AppConfig = { apiBaseUrl: '/api' };

/** Configuración en runtime (config.json): la misma imagen sirve a todos los entornos. */
export async function cargarConfig(): Promise<AppConfig> {
  try {
    const r = await fetch('/config.json', { cache: 'no-store' });
    if (r.ok) cfg = { ...cfg, ...(await r.json()) };
  } catch { /* se usan los valores por defecto */ }
  return cfg;
}
export const config = () => cfg;
