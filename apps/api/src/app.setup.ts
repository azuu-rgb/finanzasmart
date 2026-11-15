import { INestApplication, ValidationPipe, HttpStatus } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import { ErrorNegocio } from './modules/auth/application/errores';

export function configurarApp(app: INestApplication) {
  app.use(cookieParser());
  app.useGlobalPipes(new ValidationPipe({
    whitelist: true, forbidNonWhitelisted: true, transform: true,
    exceptionFactory: (errs) => new ErrorNegocio(HttpStatus.BAD_REQUEST, 'DATOS_INVALIDOS', 'Hay datos inválidos',
      { detalles: errs.flatMap((e) => Object.values(e.constraints ?? {})) }),
  }));
  (app as any).set?.('trust proxy', 1);
}
