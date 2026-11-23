import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { NotificacionesModule } from '../notificaciones/notificaciones.module';
import { MovimientosService } from './application/movimientos.service';
import { MovimientosRepository } from './infrastructure/movimientos.repository';
import { MovimientosController } from './presentation/movimientos.controller';

@Module({
  imports: [AuthModule, NotificacionesModule],
  controllers: [MovimientosController],
  providers: [MovimientosService, MovimientosRepository],
})
export class MovimientosModule {}
