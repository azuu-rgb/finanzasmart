import { Transform } from 'class-transformer';
import { IsInt, IsOptional, IsUUID, Max, Min } from 'class-validator';

const numeroSiEsCadena = ({ value }: { value: unknown }) =>
  typeof value === 'string' && value.trim() !== '' ? Number(value) : value;

export class EspacioQueryDto {
  @IsUUID()
  espacioId: string;
}

export class ProyeccionQueryDto extends EspacioQueryDto {
  @IsOptional() @Transform(numeroSiEsCadena) @IsInt() @Min(1) @Max(12)
  meses?: number;
}
