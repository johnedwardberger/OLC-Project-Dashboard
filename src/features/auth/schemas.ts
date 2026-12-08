import { z } from 'zod'
import { MIN_PASSWORD_LENGTH } from '@/lib/permissions'

export const emailSchema = z.string().trim().min(1, 'Enter your email address.').email('Enter a valid email address.')

export const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Enter your password.'),
})

export const emailOnlySchema = z.object({ email: emailSchema })

export const newPasswordSchema = z
  .object({
    password: z.string().min(MIN_PASSWORD_LENGTH, `Use at least ${MIN_PASSWORD_LENGTH} characters.`),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { message: "The passwords don't match.", path: ['confirm'] })

export type SignInValues = z.infer<typeof signInSchema>
export type EmailOnlyValues = z.infer<typeof emailOnlySchema>
export type NewPasswordValues = z.infer<typeof newPasswordSchema>

/** Turns Supabase auth errors into plain sentences. */
export function friendlyAuthError(message: string): string {
  const m = message.toLowerCase()
  if (m.includes('invalid login credentials')) return 'That email and password combination is not correct.'
  if (m.includes('banned')) return 'Your account is deactivated. Contact the admin if you think this is a mistake.'
  if (m.includes('email not confirmed')) return 'This account has not been confirmed yet. Use the link in your invite email.'
  if (m.includes('signups not allowed') || m.includes('user not found'))
    return 'There is no account for that email. Ask the admin to create one for you.'
  if (m.includes('rate limit') || m.includes('security purposes'))
    return 'Too many attempts. Please wait a minute and try again.'
  if (m.includes('same') && m.includes('password')) return 'Choose a password that is different from your current one.'
  return message
}
