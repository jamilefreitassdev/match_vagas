import { ApiProperty } from '@nestjs/swagger';
import { IsString, Length } from 'class-validator';

export class DeleteAccountDto {
  @ApiProperty()
  @IsString()
  @Length(1, 128)
  password: string;
}
