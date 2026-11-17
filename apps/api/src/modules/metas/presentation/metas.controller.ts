import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard, UsuarioId } from '../../auth/presentation/jwt-auth.guard';
import { ActualizarMetaDto, CrearMetaDto, MetasQueryDto, RegistrarAporteMetaDto, ReportesMetasQueryDto } from '../application/dto';
import { MetasService } from '../application/metas.service';

@Controller('metas')
@UseGuards(JwtAuthGuard)
export class MetasController {
  constructor(private readonly metas: MetasService) {}

  @Get()
  listar(@UsuarioId() usuarioId: string, @Query() query: MetasQueryDto) {
    return this.metas.listar(usuarioId, query);
  }

  @Get('reportes')
  reportes(@UsuarioId() usuarioId: string, @Query() query: ReportesMetasQueryDto) {
    return this.metas.reportes(usuarioId, query);
  }

  @Get(':id')
  detalle(@UsuarioId() usuarioId: string, @Param('id') id: string) {
    return this.metas.detalle(usuarioId, id);
  }

  @Post(':id/aportes')
  registrarAporte(
    @UsuarioId() usuarioId: string,
    @Param('id') id: string,
    @Body() dto: RegistrarAporteMetaDto,
  ) {
    return this.metas.registrarAporte(usuarioId, id, dto);
  }

  @Post()
  crear(@UsuarioId() usuarioId: string, @Body() dto: CrearMetaDto) {
    return this.metas.crear(usuarioId, dto);
  }

  @Patch(':id')
  actualizar(@UsuarioId() usuarioId: string, @Param('id') id: string, @Body() dto: ActualizarMetaDto) {
    return this.metas.actualizar(usuarioId, id, dto);
  }
}
