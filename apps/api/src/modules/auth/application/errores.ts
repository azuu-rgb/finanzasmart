import { HttpException, HttpStatus } from '@nestjs/common';

/** Error de negocio con código estable para que el frontend pueda reaccionar sin parsear texto. */
export class ErrorNegocio extends HttpException {
  constructor(status: HttpStatus, codigo: string, mensaje: string, extra: Record<string, unknown> = {}) {
    super({ codigo, mensaje, ...extra }, status);
  }
}
