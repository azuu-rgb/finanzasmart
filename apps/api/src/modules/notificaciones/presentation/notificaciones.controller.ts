import { Controller, Get, Param, Patch, UseGuards } from '@nestjs/common';
import { JwtAuthGuard, UsuarioId } from '../../auth/presentation/jwt-auth.guard';
import { NotificacionesService } from '../application/notificaciones.service';

@Controller('notificaciones')
@UseGuards(JwtAuthGuard)
export class NotificacionesController {
  constructor(private readonly notificaciones: NotificacionesService) {}

  @Get()
  listar(@UsuarioId() usuarioId: string) {
    return this.notificaciones.listar(usuarioId);
  }

  @Patch(':id/leida')
  marcarLeida(@UsuarioId() usuarioId: string, @Param('id') id: string) {
    return this.notificaciones.marcarLeida(usuarioId, id);
  }
}
