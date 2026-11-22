import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard, UsuarioId } from '../../auth/presentation/jwt-auth.guard';
import { ReporteCategoriasDto } from '../application/dto';
import { ReportesService } from '../application/reportes.service';

@Controller('reportes')
@UseGuards(JwtAuthGuard)
export class ReportesController {
  constructor(private readonly reportes: ReportesService) {}

  @Get('categorias')
  categorias(@UsuarioId() usuarioId: string, @Query() query: ReporteCategoriasDto) {
    return this.reportes.categorias(usuarioId, query);
  }

  @Post('exportar')
  exportar(@UsuarioId() usuarioId: string, @Body() dto: ReporteCategoriasDto) {
    return this.reportes.exportar(usuarioId, dto);
  }
}
