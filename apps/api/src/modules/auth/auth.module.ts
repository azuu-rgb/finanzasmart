import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ENV } from '../../common/db/database.service';
import { Env } from '../../config/env';
import { AuthService } from './application/auth.service';
import { AuthRepository } from './infrastructure/auth.repository';
import { PasswordHasher } from './infrastructure/password-hasher';
import { AuthController } from './presentation/auth.controller';
import { JwtAuthGuard } from './presentation/jwt-auth.guard';

@Module({
  imports: [JwtModule.registerAsync({ inject: [ENV], useFactory: (env: Env) => ({ secret: env.jwtSecret, signOptions: { algorithm: 'HS256' } }) })],
  controllers: [AuthController],
  providers: [AuthService, AuthRepository, PasswordHasher, JwtAuthGuard],
  exports: [JwtAuthGuard, JwtModule, AuthRepository, PasswordHasher],
})
export class AuthModule {}
