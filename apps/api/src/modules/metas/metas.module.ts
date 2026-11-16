import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { MetasService } from './application/metas.service';
import { MetasRepository } from './infrastructure/metas.repository';
import { MetasController } from './presentation/metas.controller';

@Module({
  imports: [AuthModule],
  controllers: [MetasController],
  providers: [MetasService, MetasRepository],
})
export class MetasModule {}
