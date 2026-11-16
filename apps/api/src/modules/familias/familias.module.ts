import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { FamiliasService } from './application/familias.service';
import { FamiliasRepository } from './infrastructure/familias.repository';
import { FamiliasController } from './presentation/familias.controller';
import { InvitacionesController } from './presentation/invitaciones.controller';

@Module({
  imports: [AuthModule],
  controllers: [FamiliasController, InvitacionesController],
  providers: [FamiliasService, FamiliasRepository],
})
export class FamiliasModule {}
