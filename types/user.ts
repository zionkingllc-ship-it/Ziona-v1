// types/user.ts
export type UserRole = 'user' | 'admin'

export type User = {
  id: string
  username: string
  email?: string
  avatarUrl?: string
  role: UserRole
  createdAt: string
  displayName?: string
  fullName?: string
  /** Whether the account has a password set (false for OAuth-only/Google users). */
  hasPassword?: boolean
}

