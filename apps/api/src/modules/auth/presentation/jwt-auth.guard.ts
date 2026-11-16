import { CanActivate, createParamDecorator, ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ErrorNegocio } from '../application/errores';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly jwt: JwtService) {}
  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest();
    const h: string | undefined = req.headers['authorization'];
    const token = h?.startsWith('Bearer ') ? h.slice(7) : undefined;
    try {
      const p = await this.jwt.verifyAsync<{ sub: string; sid?: string }>(token ?? '');
      req.usuarioId = p.sub;
      req.sesionId = p.sid;
      return true;
    } catch {
      throw new ErrorNegocio(HttpStatus.UNAUTHORIZED, 'NO_AUTENTICADO', 'Inicia sesión para continuar');
    }
  }
}

export const UsuarioId = createParamDecorator((_d: unknown, ctx: ExecutionContext): string => ctx.switchToHttp().getRequest().usuarioId);

export const SesionId = createParamDecorator((_d: unknown, ctx: ExecutionContext): string | undefined => ctx.switchToHttp().getRequest().sesionId);
