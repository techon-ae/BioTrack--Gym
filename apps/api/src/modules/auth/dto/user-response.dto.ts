export class UserResponseDto {
  id: string;
  email: string;
  name?: string | null;
  role: string;
  createdAt: Date | string;
  updatedAt: Date | string;
}

export class AuthResponseDto {
  message: string;
  user: UserResponseDto;
}

