import { Body, Controller, Delete, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard, UsuarioId } from '../../auth/presentation/jwt-auth.guard';
import { ActualizarMovimientoDto, CrearMovimientoDto, MovimientosQueryDto } from '../application/dto';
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

  @Patch(':id')
  actualizar(@UsuarioId() usuarioId: string, @Param('id') id: string, @Body() dto: ActualizarMovimientoDto) {
    return this.movimientos.actualizar(usuarioId, id, dto);
  }

  @Delete(':id')
  eliminar(@UsuarioId() usuarioId: string, @Param('id') id: string) {
    return this.movimientos.eliminar(usuarioId, id);
  }
}
