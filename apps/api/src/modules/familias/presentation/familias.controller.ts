import { Body, Controller, Get, HttpCode, Param, Post, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { JwtAuthGuard, UsuarioId } from '../../auth/presentation/jwt-auth.guard';
import { CrearFamiliaDto, CrearInvitacionDto, UnirseFamiliaDto } from '../application/dto';
import { FamiliasService } from '../application/familias.service';

@Controller('familias')
@UseGuards(JwtAuthGuard)
export class FamiliasController {
  constructor(private readonly familias: FamiliasService) {}

  @Post()
  crear(@UsuarioId() usuarioId: string, @Body() dto: CrearFamiliaDto) {
    return this.familias.crear(usuarioId, dto);
  }

  @Post('unirse')
  unirse(@UsuarioId() usuarioId: string, @Body() dto: UnirseFamiliaDto) {
    return this.familias.unirse(usuarioId, dto.codigo);
  }

  @Get(':id')
  obtener(@UsuarioId() usuarioId: string, @Param('id') id: string) {
    return this.familias.obtener(usuarioId, id);
  }

  @Get(':id/resumen')
  resumen(@UsuarioId() usuarioId: string, @Param('id') id: string) {
    return this.familias.resumen(usuarioId, id);
  }

  @Post(':id/invitaciones')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  invitar(@UsuarioId() usuarioId: string, @Param('id') id: string, @Body() dto: CrearInvitacionDto) {
    return this.familias.invitar(usuarioId, id, dto);
  }

  @Post(':id/invitaciones/:invitacionId/cancelar')
  @HttpCode(204)
  cancelar(
    @UsuarioId() usuarioId: string,
    @Param('id') id: string,
    @Param('invitacionId') invitacionId: string,
  ) {
    return this.familias.cancelar(usuarioId, id, invitacionId);
  }
}
