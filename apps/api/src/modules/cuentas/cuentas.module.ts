import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { CuentasService } from './application/cuentas.service';
import { CuentasRepository } from './infrastructure/cuentas.repository';
import { CuentasController } from './presentation/cuentas.controller';

@Module({
  imports: [AuthModule],
  controllers: [CuentasController],
  providers: [CuentasService, CuentasRepository],
})
export class CuentasModule {}
