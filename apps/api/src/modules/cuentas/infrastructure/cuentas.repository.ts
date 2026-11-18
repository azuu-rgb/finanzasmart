import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../../../common/db/database.service';

export interface CuentaRow {
  id: string;
  nombre: string;
  tipo: string;
  moneda_codigo: string;
  saldo_actual: string | number;
  activa: boolean;
}

@Injectable()
export class CuentasRepository {
  constructor(private readonly db: DatabaseService) {}

  async espacioAccesible(usuarioId: string, espacioId: string): Promise<{ id: string } | undefined> {
    const r = await this.db.pool.query(
      `SELECT e.id
         FROM espacio_financiero e
         LEFT JOIN familia f ON f.id = e.familia_id AND f.eliminada_en IS NULL
         LEFT JOIN miembro_familia m ON m.familia_id = f.id AND m.usuario_id = $1 AND m.estado = 'ACTIVO'
        WHERE e.id = $2
          AND ((e.tipo = 'PERSONAL' AND e.usuario_id = $1)
            OR (e.tipo = 'FAMILIAR' AND m.id IS NOT NULL))`,
      [usuarioId, espacioId],
    );
    return r.rows[0];
  }

  async listar(espacioId: string): Promise<CuentaRow[]> {
    const r = await this.db.pool.query(
      `SELECT c.id, c.nombre, c.tipo, c.moneda_codigo,
              COALESCE(v.saldo_actual, c.saldo_inicial) AS saldo_actual, c.activa
         FROM cuenta_financiera c
         LEFT JOIN v_saldo_cuenta v ON v.cuenta_id = c.id
        WHERE c.espacio_id = $1 AND c.activa AND c.archivada_en IS NULL
        ORDER BY c.creada_en, c.nombre`,
      [espacioId],
    );
    return r.rows;
  }
}
