import { Transform } from 'class-transformer';
import {
  Allow, IsDateString, IsIn, IsInt, IsOptional, IsString, IsUUID, Length, Matches, Max, MaxLength, Min, ValidateIf,
} from 'class-validator';

const limpiar = ({ value }: { value: unknown }) => typeof value === 'string' ? value.trim() : value;
const numeroSiEsCadena = ({ value }: { value: unknown }) =>
  typeof value === 'string' && value.trim() !== '' ? Number(value) : value;

export class MetasQueryDto {
  @IsUUID() espacioId: string;
}

export class ReportesMetasQueryDto {
  @IsUUID() espacioId: string;
  @IsOptional() @IsUUID() metaId?: string;
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) @IsDateString({ strict: true }) desde?: string;
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) @IsDateString({ strict: true }) hasta?: string;
  @IsOptional() @IsIn(['ACTIVAS', 'LOGRADAS', 'TODAS'])
  estado?: 'ACTIVAS' | 'LOGRADAS' | 'TODAS';
  @IsOptional() @Transform(numeroSiEsCadena) @IsInt() @Min(1) @Max(200)
  limite?: number;
}

export class CrearMetaDto {
  @IsUUID() espacioId: string;
  @Transform(limpiar)
  @IsString()
  @Length(1, 80, { message: 'El nombre es obligatorio' })
  nombre: string;
  @ValidateIf((_dto, value) => value !== undefined)
  @Transform(limpiar)
  @IsString()
  @MaxLength(200, { message: 'La descripción no puede exceder 200 caracteres' })
  descripcion?: string;
  @Transform(numeroSiEsCadena) @Allow()
  montoObjetivo: unknown;
  @IsString()
  fechaLimite: string;
}

export class ActualizarMetaDto {
  @ValidateIf((_dto, value) => value !== undefined)
  @Transform(limpiar)
  @IsString()
  @Length(1, 80, { message: 'El nombre es obligatorio' })
  nombre?: string;
  @ValidateIf((_dto, value) => value !== undefined)
  @Transform(limpiar)
  @IsString()
  @MaxLength(200, { message: 'La descripción no puede exceder 200 caracteres' })
  descripcion?: string;
  @ValidateIf((_dto, value) => value !== undefined)
  @Transform(numeroSiEsCadena) @Allow()
  montoObjetivo?: unknown;
  @ValidateIf((_dto, value) => value !== undefined)
  @IsString()
  fechaLimite?: string;
  @ValidateIf((_dto, value) => value !== undefined)
  @IsIn(['ACTIVA', 'PAUSADA', 'CANCELADA'], { message: 'El estado de la meta no es válido' })
  estado?: 'ACTIVA' | 'PAUSADA' | 'CANCELADA';
}

export class RegistrarAporteMetaDto {
  @Transform(numeroSiEsCadena) @Allow()
  monto: unknown;
  @ValidateIf((_dto, value) => value !== undefined)
  @Allow()
  fechaAporte?: unknown;
  @ValidateIf((_dto, value) => value !== undefined)
  @Transform(limpiar)
  @IsString()
  @MaxLength(200, { message: 'La nota no puede exceder 200 caracteres' })
  nota?: string;
}
