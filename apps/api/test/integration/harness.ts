import { INestApplication } from '@nestjs/common';
import { Test, TestingModuleBuilder } from '@nestjs/testing';
import { join } from 'path';
import { Pool } from 'pg';
import request from 'supertest';
import { AppModule } from '../../src/app.module';
import { configurarApp } from '../../src/app.setup';
import { migrate } from '../../src/common/db/migrate';
import { Mailer } from '../../src/common/mail/mailer';

export class MailerFalso extends Mailer {
  enviados: { para: string; nombre: string; codigo: string }[] = [];
  invitaciones: { para: string; familia: string; rol: string; enlace: string }[] = [];
  fallarInvitaciones = false;
  async enviarCodigoVerificacion(para: string, nombre: string, codigo: string) { this.enviados.push({ para, nombre, codigo }); }
  ultimoCodigo(para: string) { return [...this.enviados].reverse().find((e) => e.para === para)?.codigo as string; }
  async enviarInvitacion(
    para: string,
    d: { invitador: string; familia: string; rol: string; enlace: string; dias: number },
  ) {
    if (this.fallarInvitaciones) throw new Error('Fallo simulado de correo');
    this.invitaciones.push({ para, familia: d.familia, rol: d.rol, enlace: d.enlace });
  }
  ultimaInvitacion(para: string) { return [...this.invitaciones].reverse().find((e) => e.para === para); }
}

export interface Ctx { app: INestApplication; http: ReturnType<typeof request>; pool: Pool; mail: MailerFalso }

/** `ajustar` permite sustituir proveedores (p. ej. el generador de consejos con IA) en una suite. */
export async function iniciar(ajustar: (m: TestingModuleBuilder) => TestingModuleBuilder = (m) => m): Promise<Ctx> {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(pool, join(__dirname, '..', '..', 'db', 'migrations'));
  const mail = new MailerFalso();
  const mod = await ajustar(Test.createTestingModule({ imports: [AppModule] }).overrideProvider(Mailer).useValue(mail)).compile();
  const app = mod.createNestApplication();
  configurarApp(app);
  await app.init();
  return { app, http: request(app.getHttpServer()), pool, mail };
}

export async function cerrar(c: Ctx) { await c.app.close(); await c.pool.end(); }

let n = 0;
export const datosRegistro = (o: Record<string, unknown> = {}) => ({
  nombres: 'Ana', apellidos: 'Pérez López', correo: `ana${++n}@correo.mx`, telefono: '871 123 4567',
  password: 'Segura123', plan: 'INDIVIDUAL', ...o,
});

export const cookie = (res: request.Response, nombre = 'fs_refresh') =>
  (res.headers['set-cookie'] as unknown as string[] | undefined)?.find((c) => c.startsWith(nombre + '='));

/** Registra y verifica a un usuario; devuelve su sesión. */
export async function usuarioActivo(c: Ctx, o: Record<string, unknown> = {}) {
  const d = datosRegistro(o);
  await c.http.post('/auth/registro').send(d).expect(201);
  const v = await c.http.post('/auth/verificar').send({ correo: d.correo, codigo: c.mail.ultimoCodigo(d.correo as string) }).expect(200);
  return { datos: d as Record<string, any>, verificacion: v };
}
