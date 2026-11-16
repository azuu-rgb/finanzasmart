import { api } from '../../shared/http/client';

export type TipoCategoria = 'GASTO' | 'INGRESO';

export interface Categoria {
  id: string;
  nombre: string;
  tipo: TipoCategoria;
}

export interface Presupuesto {
  id: string;
  categoriaId: string;
  categoriaNombre: string;
  periodo: string;
  limite: number;
  umbralAlertaPct: number;
  gastado: number;
  porcentajeConsumo: number;
  activo: boolean;
}

export interface PresupuestoNuevo {
  espacioId: string;
  categoriaId: string;
  periodo: string;
  limite: number;
  umbralAlertaPct?: number;
}

export interface PresupuestoCambios {
  limite?: number;
  umbralAlertaPct?: number;
  activo?: boolean;
}

export const listarCategorias = (espacioId: string, tipo: TipoCategoria) =>
  api<Categoria[]>(`/categorias?${new URLSearchParams({ espacioId, tipo })}`);

export const listarPresupuestos = (espacioId: string, periodo: string) =>
  api<Presupuesto[]>(`/presupuestos?${new URLSearchParams({ espacioId, periodo })}`);

export const crearPresupuesto = (datos: PresupuestoNuevo) =>
  api<Presupuesto>('/presupuestos', { method: 'POST', json: datos });

export const editarPresupuesto = (id: string, cambios: PresupuestoCambios) =>
  api<Presupuesto>(`/presupuestos/${id}`, { method: 'PATCH', json: cambios });
