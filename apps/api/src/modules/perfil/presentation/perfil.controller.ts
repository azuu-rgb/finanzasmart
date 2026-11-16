import { Body, Controller, Get, HttpCode, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { JwtAuthGuard, SesionId, UsuarioId } from '../../auth/presentation/jwt-auth.guard';
import { ActualizarPerfilDto, CambiarContrasenaDto } from '../application/dto';
import { PerfilService } from '../application/perfil.service';

@Controller('perfil')
@UseGuards(JwtAuthGuard)
export class PerfilController {
  constructor(private readonly perfil: PerfilService) {}

  @Get()
  obtener(@UsuarioId() id: string) {
    return this.perfil.obtener(id);
  }

  @Patch()
  actualizar(@UsuarioId() id: string, @Body() dto: ActualizarPerfilDto, @Req() req: Request) {
    return this.perfil.actualizar(id, dto, req.ip ?? null);
  }

  @Post('contrasena')
  @HttpCode(204)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async cambiarContrasena(@UsuarioId() id: string, @SesionId() sesionId: string | undefined, @Body() dto: CambiarContrasenaDto, @Req() req: Request) {
    await this.perfil.cambiarContrasena(id, sesionId, dto, req.ip ?? null);
  }
}
