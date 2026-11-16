import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import type { Response } from 'express';
import { DatabaseService } from '../../common/db/database.service';

/** Endpoints de plataforma (probes de Kubernetes / Docker). */
@SkipThrottle()
@Controller()
export class HealthController {
  constructor(private readonly db: DatabaseService) {}

  /** Liveness: el proceso responde. */
  @Get('healthz')
  vivo() { return { estado: 'ok' }; }

  /** Readiness: además hay conexión con la base de datos. */
  @Get('readyz')
  async listo(@Res({ passthrough: true }) res: Response) {
    try { await this.db.query('SELECT 1'); return { estado: 'ok', bd: 'ok' }; }
    catch { res.status(HttpStatus.SERVICE_UNAVAILABLE); return { estado: 'no-listo', bd: 'caida' }; }
  }

  @Get('version')
  version(@Res({ passthrough: true }) res: Response) {
    const v = process.env.APP_VERSION ?? 'dev';
    res.setHeader('X-App-Version', v);
    return { version: v };
  }
}
