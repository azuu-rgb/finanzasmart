import { Transform } from 'class-transformer';
import {
  Allow, IsDateString, IsIn, IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min,
} from 'class-validator';

const limpiar = ({ value }: { value: unknown }) => typeof value === 'string' ? value.trim() : value;
const numeroSiEsCadena = ({ value }: { value: unknown }) =>
  typeof value === 'string' && value.trim() !== '' ? Number(value) : value;

export class CrearMovimientoDto {
  @IsUUID()
  espacioId: string;

  @IsIn(['GASTO', 'INGRESO'])
  tipo: 'GASTO' | 'INGRESO';

  @Transform(numeroSiEsCadena) @Allow()
  monto: unknown;

  @IsUUID()
  categoriaId: string;

  @IsUUID()
  cuentaId: string;

  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) @IsDateString({ strict: true })
  fechaOperacion?: string;

  @IsOptional() @Transform(limpiar) @IsString() @MaxLength(200, { message: 'La descripción no puede exceder 200 caracteres' })
  descripcion?: string;

  @IsOptional() @Transform(limpiar) @IsString() @MaxLength(1000, { message: 'Las notas no pueden exceder 1000 caracteres' })
  notas?: string;
}

export class MovimientosQueryDto {
  @IsUUID()
  espacioId: string;

  @IsOptional() @IsUUID()
  categoria?: string;

  @IsOptional() @IsIn(['GASTO', 'INGRESO'])
  tipo?: 'GASTO' | 'INGRESO';

  @IsOptional() @IsUUID()
  cuenta?: string;

  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) @IsDateString({ strict: true })
  desde?: string;

  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) @IsDateString({ strict: true })
  hasta?: string;

  @IsOptional() @Transform(numeroSiEsCadena) @IsInt() @Min(1)
  pagina?: number;

  @IsOptional() @Transform(numeroSiEsCadena) @IsInt() @Min(1) @Max(100)
  limite?: number;
}

export class ActualizarMovimientoDto {
  @Transform(numeroSiEsCadena) @IsInt() @Min(1)
  version: number;

  @IsOptional() @Transform(numeroSiEsCadena) @Allow()
  monto?: unknown;

  @IsOptional() @IsUUID()
  categoriaId?: string;

  @IsOptional() @IsUUID()
  cuentaId?: string;

  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) @IsDateString({ strict: true })
  fechaOperacion?: string;

  @IsOptional() @Transform(limpiar) @IsString() @MaxLength(200, { message: 'La descripción no puede exceder 200 caracteres' })
  descripcion?: string;

  @IsOptional() @Transform(limpiar) @IsString() @MaxLength(1000, { message: 'Las notas no pueden exceder 1000 caracteres' })
  notas?: string;
}
