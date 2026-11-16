import { INestApplication, ValidationPipe, HttpStatus } from '@nestjs/common';
import { existsSync } from 'fs';
import { join } from 'path';
import cookieParser from 'cookie-parser';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import { loadEnv } from './config/env';
import { ErrorNegocio } from './modules/auth/application/errores';

export function configurarApp(app: INestApplication) {
  const env = loadEnv();
  app.use(cookieParser());
  app.useGlobalPipes(new ValidationPipe({
    whitelist: true, forbidNonWhitelisted: true, transform: true,
    exceptionFactory: (errs) => new ErrorNegocio(HttpStatus.BAD_REQUEST, 'DATOS_INVALIDOS', 'Hay datos inválidos',
      { detalles: errs.flatMap((e) => Object.values(e.constraints ?? {})) }),
  }));
  const expressApp = app.getHttpAdapter().getInstance();
  expressApp.set('trust proxy', env.trustProxy);
  if (env.serveWeb) {
    app.setGlobalPrefix('api');
    const webDistPath = env.webDistPath ?? join(__dirname, '../../../apps/web/dist');
    const indexPath = join(webDistPath, 'index.html');
    if (!existsSync(indexPath)) throw new Error(`No se encontró la web compilada en ${webDistPath}`);
    app.use(express.static(webDistPath, { index: 'index.html' }));
    app.use((req: Request, res: Response, next: NextFunction) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') return next();
      if (req.path === '/healthz' || req.path === '/readyz' || req.path === '/version'
        || req.path === '/api' || req.path.startsWith('/api/')) return next();
      if (!req.accepts('html') || /\.[^/]+$/.test(req.path)) return next();
      return res.sendFile(indexPath);
    });
  }
}
