import { useEffect, useMemo, useState } from 'react';

export type Breakpoint = 'mobile' | 'tablet' | 'desktop' | 'wide';

const variablePorBreakpoint: Record<Breakpoint, string[]> = {
  mobile: ['--breakpoint-mobile-max'],
  tablet: ['--breakpoint-tablet-min', '--breakpoint-tablet-max'],
  desktop: ['--breakpoint-desktop-min'],
  wide: ['--breakpoint-wide-min'],
};

const fallbackPorBreakpoint: Record<Breakpoint, string[]> = {
  mobile: ['0px'],
  tablet: ['0px', '0px'],
  desktop: ['0px'],
  wide: ['0px'],
};

function valorBreakpoint(nombre: string, fallback: string) {
  if (typeof document === 'undefined') return fallback;
  return getComputedStyle(document.documentElement).getPropertyValue(nombre).trim() || fallback;
}

function consultaBreakpoint(breakpoint: Breakpoint) {
  const variables = variablePorBreakpoint[breakpoint];
  const fallbacks = fallbackPorBreakpoint[breakpoint];
  const valores = variables.map((variable, indice) => valorBreakpoint(variable, fallbacks[indice]));
  if (breakpoint === 'mobile') return `(max-width: ${valores[0]})`;
  if (breakpoint === 'tablet') return `(min-width: ${valores[0]}) and (max-width: ${valores[1]})`;
  return `(min-width: ${valores[0]})`;
}

export function useMediaQuery(breakpoint: Breakpoint) {
  const query = useMemo(() => consultaBreakpoint(breakpoint), [breakpoint]);
  const [coincide, setCoincide] = useState(false);

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const media = window.matchMedia(query);
    const actualizar = () => setCoincide(media.matches);
    actualizar();
    if (media.addEventListener) media.addEventListener('change', actualizar);
    else media.addListener?.(actualizar);
    return () => {
      if (media.removeEventListener) media.removeEventListener('change', actualizar);
      else media.removeListener?.(actualizar);
    };
  }, [query]);

  return coincide;
}
