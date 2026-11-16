export function rutaDeRetorno(valor: string | null | undefined): string {
  if (!valor || !valor.startsWith('/') || valor.startsWith('//') || valor.includes('\\')) return '/inicio';
  if (/[\u0000-\u001f\u007f]/.test(valor)) return '/inicio';

  try {
    const destino = new URL(valor, 'https://finanzasmart.local');
    return destino.origin === 'https://finanzasmart.local' ? `${destino.pathname}${destino.search}${destino.hash}` : '/inicio';
  } catch {
    return '/inicio';
  }
}
