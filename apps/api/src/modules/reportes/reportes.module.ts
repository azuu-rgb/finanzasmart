import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { ReportesService } from './application/reportes.service';
import { ReportesRepository } from './infrastructure/reportes.repository';
import { ReportesController } from './presentation/reportes.controller';

@Module({
  imports: [AuthModule],
  controllers: [ReportesController],
  providers: [ReportesService, ReportesRepository],
})
export class ReportesModule {}
