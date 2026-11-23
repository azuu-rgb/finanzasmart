import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { NotificacionesService } from './application/notificaciones.service';
import { NotificacionesRepository } from './infrastructure/notificaciones.repository';
import { NotificacionesController } from './presentation/notificaciones.controller';

@Module({
  imports: [AuthModule],
  controllers: [NotificacionesController],
  providers: [NotificacionesService, NotificacionesRepository],
  exports: [NotificacionesService],
})
export class NotificacionesModule {}
