import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { IsUUID } from 'class-validator';
import { JwtAuthGuard, UsuarioId } from '../../auth/presentation/jwt-auth.guard';
import { ConsejosService } from '../application/consejos.service';

export class ConsejosQueryDto {
  @IsUUID() espacioId: string;
}

@Controller('consejos')
@UseGuards(JwtAuthGuard)
export class ConsejosController {
  constructor(private readonly consejos: ConsejosService) {}

  @Get()
  obtener(@UsuarioId() usuarioId: string, @Query() query: ConsejosQueryDto) {
    return this.consejos.consejos(usuarioId, query.espacioId);
  }
}
