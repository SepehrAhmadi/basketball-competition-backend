import type { AdminLevel, Role, UserStatus } from "../../../prisma/generated/prisma/enums.ts";
import type { Advisory } from "../../../shared/advisory.ts";

export interface UpdateProfileInput {
  fullName?: string;
  phone?: string;
  email?: string;
  birthDate?: string | null;
  nationalId?: string;
  roles?: Role[];
}

export interface UpdateUserByAdminInput {
  fullName?: string;
  phone?: string;
  email?: string;
  birthDate?: string | null;
  nationalId?: string;
  roles?: Role[];
}

export interface RestoreUserInput {
  phone?: string;
  email?: string;
  nationalId?: string;
}

export interface ListUsersQuery {
  page: number;
  pageSize: number;
  query?: string;
  role?: Role;
  status?: UserStatus | "ALL";
}

export interface ChangePasswordInput {
  currentPassword: string;
  newPassword: string;
}

export interface AdminResetPasswordInput {
  newPassword: string;
}

export interface UserConflictOwner {
  userId: number;
  fullName: string;
}

export interface UserRestoreConflicts {
  phone: UserConflictOwner | null;
  email: UserConflictOwner | null;
  nationalId: UserConflictOwner | null;
}

export type UserLockCode = "IN_OPEN_LEAGUE";

export interface UserProfile {
  id: number;
  fullName: string;
  phone: string | null;
  phoneVerifiedAt: Date | null;
  email: string | null;
  avatarUrl: string | null;
  birthDate: string | null;
  nationalId: string | null;
  archivedPhone: string | null;
  archivedEmail: string | null;
  archivedNationalId: string | null;
  deletedAt: Date | null;
  status: UserStatus;
  roles: Role[];
  adminLevel: AdminLevel | null;
  createdAt: Date;
  lock?: Advisory<UserLockCode> | null;
  restoreConflicts?: UserRestoreConflicts | null;
}
