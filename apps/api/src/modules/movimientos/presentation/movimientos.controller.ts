import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { JwtAuthGuard, UsuarioId } from '../../auth/presentation/jwt-auth.guard';
import { CrearMovimientoDto } from '../application/dto';
import { MovimientosService } from '../application/movimientos.service';

@Controller('movimientos')
@UseGuards(JwtAuthGuard)
export class MovimientosController {
  constructor(private readonly movimientos: MovimientosService) {}

  @Post()
  crear(@UsuarioId() usuarioId: string, @Body() dto: CrearMovimientoDto) {
    return this.movimientos.crear(usuarioId, dto);
  }
}
