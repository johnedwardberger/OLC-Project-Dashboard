export type Role = 'admin' | 'member'
export type UserStatus = 'active' | 'deactivated'

export interface Profile {
  id: string
  display_name: string
  email: string
  role: Role
  status: UserStatus
  avatar_initials: string | null
  last_seen_at: string | null
  must_change_password: boolean
  created_at: string
  updated_at: string
}

export function isActive(profile: Pick<Profile, 'status'> | null | undefined): boolean {
  return profile?.status === 'active'
}

export function isAdmin(profile: Pick<Profile, 'role' | 'status'> | null | undefined): boolean {
  return profile?.role === 'admin' && profile.status === 'active'
}

export function canSeeAdminArea(profile: Pick<Profile, 'role' | 'status'> | null | undefined): boolean {
  return isAdmin(profile)
}

/** Minimum password length from the spec (section 3.2). */
export const MIN_PASSWORD_LENGTH = 10

export function passwordProblem(password: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `Use at least ${MIN_PASSWORD_LENGTH} characters.`
  }
  return null
}
