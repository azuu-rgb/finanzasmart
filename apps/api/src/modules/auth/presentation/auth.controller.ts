import { Body, Controller, Get, HttpCode, Post, Req, Res, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { Inject } from '@nestjs/common';
import { ENV } from '../../../common/db/database.service';
import { Env } from '../../../config/env';
import { AuthService, Meta, SesionEmitida } from '../application/auth.service';
import { LoginDto, RegistroDto, ReenviarDto, VerificarDto } from '../application/dto';
import { REFRESH_TTL_DIAS } from '../domain/politicas';
import { JwtAuthGuard, UsuarioId } from './jwt-auth.guard';

const COOKIE = 'fs_refresh';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService, @Inject(ENV) private readonly env: Env) {}

  @Post('registro')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  registro(@Body() dto: RegistroDto) {
    return this.auth.registrar(dto);
  }

  @Post('verificar')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async verificar(@Body() dto: VerificarDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const r = await this.auth.verificar(dto, this.meta(req));
    return this.responder(res, r, { contexto: r.contexto, avisoFamilia: r.avisoFamilia });
  }

  @Post('reenviar-codigo')
  @HttpCode(202)
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  reenviar(@Body() dto: ReenviarDto) {
    return this.auth.reenviarCodigo(dto.correo);
  }

  @Post('login')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async login(@Body() dto: LoginDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.responder(res, await this.auth.login(dto, this.meta(req)));
  }

  @Post('refresh')
  @HttpCode(200)
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.responder(res, await this.auth.refrescar(req.cookies?.[COOKIE], this.meta(req)));
  }

  @Post('logout')
  @HttpCode(204)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.auth.cerrarSesion(req.cookies?.[COOKIE], this.meta(req));
    res.clearCookie(COOKIE, { path: this.env.cookiePath });
  }

  @Get('yo')
  @UseGuards(JwtAuthGuard)
  yo(@UsuarioId() id: string) {
    return this.auth.yo(id);
  }

  private meta(req: Request): Meta {
    return { ip: req.ip ?? null, dispositivo: (req.headers['user-agent'] as string) ?? null };
  }

  /** El refresh token viaja solo en cookie httpOnly; el access token en el cuerpo (se guarda en memoria del cliente). */
  private responder(res: Response, s: SesionEmitida, extra: Record<string, unknown> = {}) {
    res.cookie(COOKIE, s.refreshToken, {
      httpOnly: true, secure: this.env.cookieSecure, sameSite: 'strict', path: this.env.cookiePath, maxAge: REFRESH_TTL_DIAS * 86_400_000,
    });
    return { accessToken: s.accessToken, expiresIn: s.expiresIn, usuario: s.usuario, ...extra };
  }
}
