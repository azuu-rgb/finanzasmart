import { HttpStatus, Injectable } from '@nestjs/common';
import { ErrorNegocio } from '../../auth/application/errores';
import { CuentasQueryDto } from './dto';
import { CuentasRepository } from '../infrastructure/cuentas.repository';

@Injectable()
export class CuentasService {
  constructor(private readonly repo: CuentasRepository) {}

  async listar(usuarioId: string, query: CuentasQueryDto) {
    const espacio = await this.repo.espacioAccesible(usuarioId, query.espacioId);
    if (!espacio) throw new ErrorNegocio(HttpStatus.NOT_FOUND, 'ESPACIO_NO_ENCONTRADO', 'No encontramos el espacio');
    return (await this.repo.listar(espacio.id)).map((c) => ({
      id: c.id,
      nombre: c.nombre,
      tipo: c.tipo,
      monedaCodigo: c.moneda_codigo,
      saldoActual: Number(c.saldo_actual),
      activa: c.activa,
    }));
  }
}
