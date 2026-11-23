import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { loadEnv } from './config/env';
import { DatabaseModule } from './common/db/database.module';
import { MailModule } from './common/mail/mail.module';
import { AuthModule } from './modules/auth/auth.module';
import { PerfilModule } from './modules/perfil/perfil.module';
import { PresupuestosModule } from './modules/presupuestos/presupuestos.module';
import { MetasModule } from './modules/metas/metas.module';
import { FamiliasModule } from './modules/familias/familias.module';
import { MovimientosModule } from './modules/movimientos/movimientos.module';
import { CuentasModule } from './modules/cuentas/cuentas.module';
import { ReportesModule } from './modules/reportes/reportes.module';
import { AnalisisModule } from './modules/analisis/analisis.module';
import { NotificacionesModule } from './modules/notificaciones/notificaciones.module';
import { ConsejosModule } from './modules/consejos/consejos.module';
import { HealthController } from './platform/health/health.controller';

const throttle = loadEnv().throttle;

@Module({
  imports: [
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 60 }]),
    DatabaseModule, MailModule, AuthModule, PerfilModule, PresupuestosModule, MetasModule, FamiliasModule,
    MovimientosModule, CuentasModule, ReportesModule, AnalisisModule, NotificacionesModule, ConsejosModule,
  ],
  controllers: [HealthController],
  // Límite de peticiones por IP; los @Throttle de cada ruta endurecen registro, verificación y login.
  providers: throttle ? [{ provide: APP_GUARD, useClass: ThrottlerGuard }] : [],
})
export class AppModule {}
