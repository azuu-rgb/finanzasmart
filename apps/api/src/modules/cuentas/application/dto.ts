import { IsUUID } from 'class-validator';

export class CuentasQueryDto {
  @IsUUID()
  espacioId: string;
}
