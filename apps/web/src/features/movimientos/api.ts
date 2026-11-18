import { api } from '../../shared/http/client';
import type { Categoria } from '../presupuestos/api';

export { listarCategorias } from '../presupuestos/api';
export type { Categoria } from '../presupuestos/api';

export type TipoMovimiento = 'GASTO' | 'INGRESO';

export interface Movimiento {
  id: string;
  tipo: TipoMovimiento;
  monto: number;
  monedaCodigo: string;
  fechaOperacion: string;
  descripcion: string | null;
  notas: string | null;
  categoriaId: string | null;
  categoriaNombre: string | null;
  cuentaId: string | null;
  cuentaNombre: string | null;
  registradoPor: string;
  integrante: string | null;
  version: number;
  creadoEn: string;
  actualizadoEn: string;
}

export interface Cuenta {
  id: string;
  nombre: string;
  tipo: string;
  monedaCodigo: string;
  saldoActual: number;
  activa: boolean;
}

export interface MovimientoNuevo {
  espacioId: string;
  tipo: TipoMovimiento;
  monto: number;
  categoriaId: string;
  cuentaId: string;
  fechaOperacion?: string;
  descripcion?: string;
  notas?: string;
}

export interface MovimientoCambios {
  version: number;
  monto?: number;
  categoriaId?: string;
  cuentaId?: string;
  fechaOperacion?: string;
  descripcion?: string;
  notas?: string;
}

export interface FiltrosMovimientos {
  espacioId: string;
  categoria?: string;
  tipo?: TipoMovimiento;
  cuenta?: string;
  desde?: string;
  hasta?: string;
  pagina?: number;
  limite?: number;
}

export interface PaginaMovimientos {
  items: Movimiento[];
  total: number;
  pagina: number;
  limite: number;
}

export const listarMovimientos = (filtros: FiltrosMovimientos) => {
  const parametros = new URLSearchParams({ espacioId: filtros.espacioId });
  if (filtros.categoria) parametros.set('categoria', filtros.categoria);
  if (filtros.tipo) parametros.set('tipo', filtros.tipo);
  if (filtros.cuenta) parametros.set('cuenta', filtros.cuenta);
  if (filtros.desde) parametros.set('desde', filtros.desde);
  if (filtros.hasta) parametros.set('hasta', filtros.hasta);
  if (filtros.pagina) parametros.set('pagina', String(filtros.pagina));
  if (filtros.limite) parametros.set('limite', String(filtros.limite));
  return api<PaginaMovimientos>(`/movimientos?${parametros}`);
};

export const listarCuentas = (espacioId: string) =>
  api<Cuenta[]>(`/cuentas?${new URLSearchParams({ espacioId })}`);

export const crearMovimiento = (datos: MovimientoNuevo) =>
  api<Movimiento & { saldoCuenta: number }>('/movimientos', { method: 'POST', json: datos });

export const editarMovimiento = (id: string, cambios: MovimientoCambios) =>
  api<Movimiento>(`/movimientos/${id}`, { method: 'PATCH', json: cambios });

export const eliminarMovimiento = (id: string) =>
  api<{ id: string; eliminado: boolean }>(`/movimientos/${id}`, { method: 'DELETE' });

export interface CategoriaMovimiento extends Categoria {}
