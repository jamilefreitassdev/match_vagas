import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsString, Length, Matches, MaxLength } from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export const PASSWORD_RULES = [
  Length(10, 128, { message: 'A senha deve ter entre 10 e 128 caracteres' }),
  Matches(/(?=.*[A-Za-z])(?=.*\d)/, {
    message: 'A senha deve conter letras e números',
  }),
];

export function StrongPassword(): PropertyDecorator {
  return (target, key) => {
    IsString()(target, key);
    for (const rule of PASSWORD_RULES) rule(target, key);
  };
}

export class EmailDto {
  @ApiProperty({ example: 'ana@example.com' })
  @Transform(trim)
  @IsEmail({}, { message: 'E-mail inválido' })
  @MaxLength(254)
  email: string;
}

export class TokenDto {
  @ApiProperty()
  @IsString()
  @MaxLength(100)
  token: string;
}

export class ResetPasswordDto extends TokenDto {
  @ApiProperty({ minLength: 10, maxLength: 128 })
  @StrongPassword()
  password: string;
}

export class ChangePasswordDto {
  @ApiProperty()
  @IsString()
  @Length(1, 128)
  currentPassword: string;

  @ApiProperty({ minLength: 10, maxLength: 128 })
  @StrongPassword()
  newPassword: string;
}

export class PasswordDto {
  @ApiProperty()
  @IsString()
  @Length(1, 128)
  password: string;
}

export class CodeDto {
  @ApiProperty({
    description:
      'Código de 6 dígitos do app autenticador ou código de recuperação',
  })
  @IsString()
  @Length(6, 20)
  code: string;
}

export class TwoFactorLoginDto extends CodeDto {
  @ApiProperty()
  @IsString()
  @MaxLength(1000)
  challengeToken: string;
}

export class DisableTwoFactorDto extends CodeDto {
  @ApiProperty()
  @IsString()
  @Length(1, 128)
  password: string;
}
