import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AnalisisService } from './application/analisis.service';
import { AnalisisRepository } from './infrastructure/analisis.repository';
import { AnalisisController } from './presentation/analisis.controller';

@Module({
  imports: [AuthModule],
  controllers: [AnalisisController],
  providers: [AnalisisService, AnalisisRepository],
})
export class AnalisisModule {}
