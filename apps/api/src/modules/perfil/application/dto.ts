import { Transform } from 'class-transformer';
import { IsOptional, IsString, Length, Matches } from 'class-validator';
import { PASSWORD_REGEX } from '../../auth/domain/politicas';

const limpiar = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

/** Todos los campos son opcionales: solo se cambia lo que llega. */
export class ActualizarPerfilDto {
  @IsOptional() @Transform(limpiar) @IsString() @Length(1, 80, { message: 'El nombre es obligatorio (máx. 80 caracteres)' }) nombres?: string;
  @IsOptional() @Transform(limpiar) @IsString() @Length(1, 80, { message: 'Los apellidos son obligatorios (máx. 80 caracteres)' }) apellidos?: string;
  @IsOptional() @Transform(limpiar) @IsString() @Length(8, 25, { message: 'Teléfono inválido' }) telefono?: string;
  @IsOptional() @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @Matches(/^[A-Z]{3}$/, { message: 'Moneda inválida' }) monedaCodigo?: string;
}

export class CambiarContrasenaDto {
  @IsString() @Length(1, 200) actual: string;
  @IsString() @Matches(PASSWORD_REGEX, { message: 'La contraseña debe tener entre 8 y 72 caracteres, con mayúscula, minúscula y número' }) nueva: string;
}
