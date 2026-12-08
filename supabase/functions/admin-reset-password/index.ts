// Admin › Reset password: emails the user a link to choose a new password.
import { adminHandler, allowedOrigins, audit, labelOf, loadTarget } from '../_shared/admin.ts'
import { RuleError, cleanId, cleanRedirect } from '../_shared/rules.ts'

Deno.serve(
  adminHandler(async (ctx) => {
    const id = cleanId(ctx.body.user_id)
    const target = await loadTarget(ctx, id)
    if (target.status !== 'active') throw new RuleError('Reactivate this user before resetting their password.')
    const redirectTo = cleanRedirect(ctx.body.redirect_to, allowedOrigins())

    const { error } = await ctx.admin.auth.resetPasswordForEmail(target.email, { redirectTo })
    if (error) throw new RuleError(error.message, 400)

    await audit(ctx, 'reset_password', { id, label: labelOf(target) })
    return { id, sent: true }
  }),
)
