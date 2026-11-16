import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard, UsuarioId } from '../../auth/presentation/jwt-auth.guard';
import { CategoriasQueryDto } from '../application/dto';
import { PresupuestosService } from '../application/presupuestos.service';

@Controller('categorias')
@UseGuards(JwtAuthGuard)
export class CategoriasController {
  constructor(private readonly presupuestos: PresupuestosService) {}

  @Get()
  listar(@UsuarioId() usuarioId: string, @Query() query: CategoriasQueryDto) {
    return this.presupuestos.categorias(usuarioId, query);
  }
}
