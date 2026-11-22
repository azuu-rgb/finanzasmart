import { Controller, Get, Param, Patch, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard, UsuarioId } from '../../auth/presentation/jwt-auth.guard';
import { EspacioQueryDto, ProyeccionQueryDto } from '../application/dto';
import { AnalisisService } from '../application/analisis.service';

@Controller('analisis')
@UseGuards(JwtAuthGuard)
export class AnalisisController {
  constructor(private readonly analisis: AnalisisService) {}

  @Get('proyeccion')
  proyeccion(@UsuarioId() usuarioId: string, @Query() query: ProyeccionQueryDto) {
    return this.analisis.proyeccion(usuarioId, query);
  }

  @Get('recomendaciones')
  recomendaciones(@UsuarioId() usuarioId: string, @Query() query: EspacioQueryDto) {
    return this.analisis.recomendaciones(usuarioId, query);
  }

  @Patch('recomendaciones/:id/descartar')
  descartar(@UsuarioId() usuarioId: string, @Param('id') id: string) {
    return this.analisis.descartar(usuarioId, id);
  }
}
