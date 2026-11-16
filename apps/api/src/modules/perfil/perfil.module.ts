import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PerfilService } from './application/perfil.service';
import { PerfilRepository } from './infrastructure/perfil.repository';
import { PerfilController } from './presentation/perfil.controller';

@Module({
  imports: [AuthModule],
  controllers: [PerfilController],
  providers: [PerfilService, PerfilRepository],
})
export class PerfilModule {}
