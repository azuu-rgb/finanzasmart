import { Controller, Get, HttpCode, Param, Post, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { JwtAuthGuard, UsuarioId } from '../../auth/presentation/jwt-auth.guard';
import { FamiliasService } from '../application/familias.service';

@Controller('invitaciones')
export class InvitacionesController {
  constructor(private readonly familias: FamiliasService) {}

  @Get(':token')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  consultar(@Param('token') token: string) {
    return this.familias.consultarInvitacion(token);
  }

  @Post(':token/aceptar')
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  aceptar(@UsuarioId() usuarioId: string, @Param('token') token: string) {
    return this.familias.aceptar(usuarioId, token);
  }
}
