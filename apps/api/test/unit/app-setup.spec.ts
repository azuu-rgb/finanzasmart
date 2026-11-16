import { Controller, Get, Module, Req } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { Request } from 'express';
import request from 'supertest';
import { configurarApp } from '../../src/app.setup';

@Controller()
class IpController {
  @Get('ip')
  ip(@Req() req: Request) { return { ip: req.ip }; }
}

@Module({ controllers: [IpController] })
class IpModule {}

describe('trust proxy', () => {
  const original = process.env.TRUST_PROXY;

  afterEach(() => {
    if (original === undefined) delete process.env.TRUST_PROXY;
    else process.env.TRUST_PROXY = original;
  });

  async function consultarIp(proxy?: string) {
    if (proxy === undefined) delete process.env.TRUST_PROXY;
    else process.env.TRUST_PROXY = proxy;
    const app = await NestFactory.create(IpModule, { logger: false });
    configurarApp(app);
    await app.listen(0);
    try {
      return (await request(app.getHttpServer()).get('/ip').set('X-Forwarded-For', '203.0.113.10').expect(200)).body.ip as string;
    } finally {
      await app.close();
    }
  }

  it('usa X-Forwarded-For con TRUST_PROXY=1', async () => {
    expect(await consultarIp('1')).toBe('203.0.113.10');
  });

  it('ignora X-Forwarded-For si TRUST_PROXY no está configurado', async () => {
    expect(await consultarIp()).not.toBe('203.0.113.10');
  });
});
