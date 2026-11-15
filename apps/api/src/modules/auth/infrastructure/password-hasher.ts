import { Injectable } from '@nestjs/common';
import * as argon2 from 'argon2';

@Injectable()
export class PasswordHasher {
  private readonly opts = { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 } as const;
  private dummy?: Promise<string>;

  hash(plain: string): Promise<string> {
    return argon2.hash(plain, this.opts);
  }

  verify(hash: string, plain: string): Promise<boolean> {
    return argon2.verify(hash, plain).catch(() => false);
  }

  /** Gasta el mismo tiempo que una verificación real para no revelar si un correo existe. */
  async verificarFalso(plain: string): Promise<void> {
    this.dummy ??= this.hash('contraseña-de-relleno');
    await this.verify(await this.dummy, plain);
  }
}
