import { IsDateString, IsIn, IsOptional, IsUUID, Matches } from 'class-validator';

export class ReporteCategoriasDto {
  @IsUUID()
  espacioId: string;

  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) @IsDateString({ strict: true })
  desde?: string;

  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) @IsDateString({ strict: true })
  hasta?: string;

  @IsOptional() @IsIn(['GASTO', 'INGRESO'])
  tipo?: 'GASTO' | 'INGRESO';
}
