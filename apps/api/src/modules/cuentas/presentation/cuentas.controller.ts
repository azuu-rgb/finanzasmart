import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard, UsuarioId } from '../../auth/presentation/jwt-auth.guard';
import { CuentasQueryDto } from '../application/dto';
import { CuentasService } from '../application/cuentas.service';

@Controller('cuentas')
@UseGuards(JwtAuthGuard)
export class CuentasController {
  constructor(private readonly cuentas: CuentasService) {}

  @Get()
  listar(@UsuarioId() usuarioId: string, @Query() query: CuentasQueryDto) {
    return this.cuentas.listar(usuarioId, query);
  }
}
