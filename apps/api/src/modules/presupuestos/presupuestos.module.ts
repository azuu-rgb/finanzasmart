import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PresupuestosService } from './application/presupuestos.service';
import { PresupuestosRepository } from './infrastructure/presupuestos.repository';
import { CategoriasController } from './presentation/categorias.controller';
import { PresupuestosController } from './presentation/presupuestos.controller';

@Module({
  imports: [AuthModule],
  controllers: [CategoriasController, PresupuestosController],
  providers: [PresupuestosService, PresupuestosRepository],
})
export class PresupuestosModule {}
