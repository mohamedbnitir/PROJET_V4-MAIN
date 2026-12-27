import type { UserRole, UserStatus } from './auth.types';

export interface User {
  id: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  firstName: string | null;
  lastName: string | null;
  mfaEnabled: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface UserCreateInput {
  email: string;
  password: string;
  role: UserRole;
  firstName?: string;
  lastName?: string;
}

export interface UserUpdateInput {
  firstName?: string;
  lastName?: string;
  role?: UserRole;
  status?: UserStatus;
  mfaEnabled?: boolean;
}

export interface UserMfaSetup {
  secret: string;
  otpauthUrl: string;
  qrData: string;
}

export interface UserFilters {
  page?: number;
  limit?: number;
  search?: string;
  role?: UserRole;
  status?: UserStatus;
}
