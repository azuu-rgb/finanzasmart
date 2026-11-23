import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { ConsejosService } from './application/consejos.service';
import { ConsejosRepository } from './infrastructure/consejos.repository';
import { GENERADOR_CONSEJOS, GeminiCliente } from './infrastructure/gemini.cliente';
import { ConsejosController } from './presentation/consejos.controller';

@Module({
  imports: [AuthModule],
  controllers: [ConsejosController],
  providers: [ConsejosService, ConsejosRepository, { provide: GENERADOR_CONSEJOS, useClass: GeminiCliente }],
})
export class ConsejosModule {}
