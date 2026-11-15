import { Transform } from 'class-transformer';
import { IsEmail, IsIn, IsOptional, IsString, Length, Matches, MaxLength } from 'class-validator';
import { PASSWORD_REGEX } from '../domain/politicas';

const limpiar = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class RegistroDto {
  @Transform(limpiar) @IsString() @Length(1, 80, { message: 'El nombre es obligatorio (máx. 80 caracteres)' }) nombres: string;
  @Transform(limpiar) @IsString() @Length(1, 80, { message: 'Los apellidos son obligatorios (máx. 80 caracteres)' }) apellidos: string;
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsEmail({}, { message: 'Correo inválido' }) @MaxLength(254) correo: string;
  @Transform(limpiar) @IsString() @Length(8, 25, { message: 'Teléfono inválido' }) telefono: string;
  @IsString() @Matches(PASSWORD_REGEX, { message: 'La contraseña debe tener entre 8 y 72 caracteres, con mayúscula, minúscula y número' }) password: string;
  @IsIn(['INDIVIDUAL', 'FAMILIAR'], { message: 'El plan debe ser INDIVIDUAL o FAMILIAR' }) plan: 'INDIVIDUAL' | 'FAMILIAR';
  /** Solo plan FAMILIAR: nombre de la familia nueva. */
  @IsOptional() @Transform(limpiar) @IsString() @Length(1, 80) nombreFamilia?: string;
  /** Solo plan FAMILIAR: código que compartió el administrador para unirse a una familia existente. */
  @IsOptional() @Transform(limpiar) @IsString() @MaxLength(20) codigoFamilia?: string;
}

export class VerificarDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value)) @IsEmail() correo: string;
  @IsString() @Length(6, 12) codigo: string;
}

export class ReenviarDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value)) @IsEmail() correo: string;
}

export class LoginDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value)) @IsEmail({}, { message: 'Correo inválido' }) correo: string;
  @IsString() @Length(1, 200) password: string;
}
