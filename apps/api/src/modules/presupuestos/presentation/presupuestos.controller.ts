import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard, UsuarioId } from '../../auth/presentation/jwt-auth.guard';
import {
  ActualizarPresupuestoDto, CrearPresupuestoDto, PresupuestosQueryDto,
} from '../application/dto';
import { PresupuestosService } from '../application/presupuestos.service';

@Controller('presupuestos')
@UseGuards(JwtAuthGuard)
export class PresupuestosController {
  constructor(private readonly presupuestos: PresupuestosService) {}

  @Get()
  listar(@UsuarioId() usuarioId: string, @Query() query: PresupuestosQueryDto) {
    return this.presupuestos.listar(usuarioId, query);
  }

  @Post()
  crear(@UsuarioId() usuarioId: string, @Body() dto: CrearPresupuestoDto) {
    return this.presupuestos.crear(usuarioId, dto);
  }

  @Patch(':id')
  actualizar(@UsuarioId() usuarioId: string, @Param('id') id: string, @Body() dto: ActualizarPresupuestoDto) {
    return this.presupuestos.actualizar(usuarioId, id, dto);
  }
}
