import { HttpStatus, Injectable } from '@nestjs/common';
import { Db } from '../../../common/db/database.service';
import { ErrorNegocio } from '../../auth/application/errores';
import { NotificacionesRepository } from '../infrastructure/notificaciones.repository';

const errorNoEncontrada = () => new ErrorNegocio(
  HttpStatus.NOT_FOUND, 'NOTIFICACION_NO_ENCONTRADA', 'No encontramos la notificación',
);

@Injectable()
export class NotificacionesService {
  constructor(private readonly repo: NotificacionesRepository) {}

  /**
   * Evalúa los presupuestos activos del mes afectados por un GASTO recién registrado
   * y genera las alertas y notificaciones correspondientes. Debe ejecutarse dentro de
   * la misma transacción del movimiento para ver el consumo actualizado.
   */
  async evaluarPresupuestos(db: Db, espacioId: string, categoriaId: string, fechaOperacion: string) {
    const presupuestos = await this.repo.presupuestosAfectados(db, espacioId, categoriaId, fechaOperacion);
    for (const presupuesto of presupuestos) {
      const consumo = Number(presupuesto.porcentaje_consumo);
      const gastado = Number(presupuesto.gastado);
      const categoria = presupuesto.categoria_nombre;

      let nivel: 'UMBRAL' | 'EXCEDIDO' | null = null;
      let titulo = '';
      if (consumo >= 100) {
        nivel = 'EXCEDIDO';
        titulo = 'Presupuesto excedido';
      } else if (consumo >= presupuesto.umbral_alerta_pct) {
        nivel = 'UMBRAL';
        titulo = 'Presupuesto cerca del límite';
      }
      if (!nivel) continue;

      const alertaId = await this.repo.crearAlerta(db, {
        presupuestoId: presupuesto.presupuesto_id,
        nivel,
        porcentajeConsumo: consumo,
        gastoAcumulado: gastado,
      });
      if (!alertaId) continue; // ese nivel ya fue alertado (sin duplicados)

      const mensaje = nivel === 'EXCEDIDO'
        ? `El presupuesto de ${categoria} superó el 100 % (${consumo} %).`
        : `El presupuesto de ${categoria} alcanzó el ${consumo} % de su límite.`;

      const destinatarios = await this.repo.destinatarios(db, espacioId);
      for (const usuarioId of destinatarios) {
        await this.repo.crearNotificacion(db, {
          usuarioId,
          titulo,
          mensaje,
          entidadTipo: 'alerta_presupuesto',
          entidadId: alertaId,
        });
      }
    }
  }

  async listar(usuarioId: string) {
    const [items, noLeidas] = await Promise.all([
      this.repo.listar(usuarioId),
      this.repo.noLeidas(usuarioId),
    ]);
    return {
      items: items.map((n) => ({
        id: n.id,
        tipo: n.tipo,
        titulo: n.titulo,
        mensaje: n.mensaje,
        entidadTipo: n.entidad_tipo,
        entidadId: n.entidad_id,
        creadaEn: n.creada_en,
        leida: n.leida,
      })),
      noLeidas,
    };
  }

  async marcarLeida(usuarioId: string, id: string) {
    if (!(await this.repo.pertenece(usuarioId, id))) throw errorNoEncontrada();
    await this.repo.marcarLeida(usuarioId, id);
    return { id, leida: true };
  }
}
