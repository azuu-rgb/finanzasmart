import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard, UsuarioId } from '../../auth/presentation/jwt-auth.guard';
import { CrearMovimientoDto, MovimientosQueryDto } from '../application/dto';
import { MovimientosService } from '../application/movimientos.service';

@Controller('movimientos')
@UseGuards(JwtAuthGuard)
export class MovimientosController {
  constructor(private readonly movimientos: MovimientosService) {}

  @Get()
  listar(@UsuarioId() usuarioId: string, @Query() query: MovimientosQueryDto) {
    return this.movimientos.listar(usuarioId, query);
  }

  @Post()
  crear(@UsuarioId() usuarioId: string, @Body() dto: CrearMovimientoDto) {
    return this.movimientos.crear(usuarioId, dto);
  }
}
