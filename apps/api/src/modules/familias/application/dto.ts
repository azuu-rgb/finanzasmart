import { Transform } from 'class-transformer';
import { IsEmail, IsIn, IsString, Length, MaxLength } from 'class-validator';

export class CrearFamiliaDto {
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString()
  @Length(1, 80, { message: 'El nombre de la familia debe tener entre 1 y 80 caracteres' })
  nombre: string;
}

export class UnirseFamiliaDto {
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString()
  @Length(8, 20, { message: 'El código debe tener el formato FAM-XXXX-XXXX' })
  codigo: string;
}

export class CrearInvitacionDto {
  @Transform(({ value }) => typeof value === 'string' ? value.trim().toLowerCase() : value)
  @IsEmail({}, { message: 'El correo no es válido' })
  @MaxLength(254)
  correo: string;

  @IsString()
  @IsIn(['EDITOR', 'LECTOR'], { message: 'El rol debe ser EDITOR o LECTOR' })
  rol: 'EDITOR' | 'LECTOR';
}
