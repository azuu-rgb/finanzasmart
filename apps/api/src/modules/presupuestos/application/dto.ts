import { Transform, Type } from 'class-transformer';
import {
  Allow, IsBoolean, IsInt, IsOptional, IsString, IsUUID, Matches, Max, Min, ValidateIf,
} from 'class-validator';

const PERIODO_REGEX = /^(?!0000)\d{4}-(0[1-9]|1[0-2])$/;
const numeroSiEsCadena = ({ value }: { value: unknown }) =>
  typeof value === 'string' && value.trim() !== '' ? Number(value) : value;

export class CategoriasQueryDto {
  @IsUUID() espacioId: string;
  @IsString() @Matches(/^(GASTO|INGRESO)$/) tipo: 'GASTO' | 'INGRESO';
}

export class PresupuestosQueryDto {
  @IsUUID() espacioId: string;
  @IsOptional() @IsString() @Matches(PERIODO_REGEX, { message: 'El periodo debe tener formato YYYY-MM' }) periodo?: string;
}

export class CrearPresupuestoDto {
  @IsUUID() espacioId: string;
  @IsUUID() categoriaId: string;
  @IsString() @Matches(PERIODO_REGEX, { message: 'El periodo debe tener formato YYYY-MM' }) periodo: string;
  @Transform(numeroSiEsCadena) @Allow()
  limite: unknown;
  @ValidateIf((_dto, value) => value !== undefined)
  @Type(() => Number) @IsInt() @Min(1) @Max(100)
  umbralAlertaPct?: number;
}

export class ActualizarPresupuestoDto {
  @ValidateIf((_dto, value) => value !== undefined)
  @Transform(numeroSiEsCadena) @Allow()
  limite?: unknown;
  @ValidateIf((_dto, value) => value !== undefined)
  @Type(() => Number) @IsInt() @Min(1) @Max(100)
  umbralAlertaPct?: number;
  @ValidateIf((_dto, value) => value !== undefined)
  @IsBoolean()
  activo?: boolean;
}
