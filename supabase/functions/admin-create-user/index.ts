// Admin › Add user. Either emails an invite (the user picks a password) or
// sets a temporary password the user must change at first sign-in.
import { adminHandler, allowedOrigins, audit, labelOf } from '../_shared/admin.ts'
import { RuleError, cleanEmail, cleanName, cleanPassword, cleanRedirect } from '../_shared/rules.ts'

Deno.serve(
  adminHandler(async (ctx) => {
    const email = cleanEmail(ctx.body.email)
    const display_name = cleanName(ctx.body.display_name)
    const mode = ctx.body.mode === 'password' ? 'password' : 'invite'
    const redirectTo = cleanRedirect(ctx.body.redirect_to, allowedOrigins())

    const { data: existing } = await ctx.admin.from('profiles').select('id').ilike('email', email).maybeSingle()
    if (existing) throw new RuleError('A user with that email already exists.', 409)

    const metadata = { display_name, created_by: ctx.caller.id }
    let userId: string

    if (mode === 'invite') {
      const { data, error } = await ctx.admin.auth.admin.inviteUserByEmail(email, { data: metadata, redirectTo })
      if (error) throw new RuleError(error.message, 400)
      userId = data.user.id
    } else {
      const password = cleanPassword(ctx.body.password)
      const { data, error } = await ctx.admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { ...metadata, must_change_password: true },
      })
      if (error) throw new RuleError(error.message, 400)
      userId = data.user.id
      // The sign-up trigger reads must_change_password from metadata; set it again in case.
      await ctx.admin.from('profiles').update({ must_change_password: true }).eq('id', userId)
    }

    await audit(ctx, 'create_user', { id: userId, label: labelOf({ display_name, email }) }, { mode })
    return { id: userId }
  }),
)
