// Admin › Edit user: change display name and/or sign-in email.
import { adminHandler, audit, labelOf, loadTarget } from '../_shared/admin.ts'
import { RuleError, cleanEmail, cleanId, cleanName } from '../_shared/rules.ts'

Deno.serve(
  adminHandler(async (ctx) => {
    const id = cleanId(ctx.body.user_id)
    const target = await loadTarget(ctx, id)
    const changes: Record<string, { from: string; to: string }> = {}

    if (ctx.body.email !== undefined) {
      const email = cleanEmail(ctx.body.email)
      if (email !== target.email) {
        const { data: clash } = await ctx.admin.from('profiles').select('id').ilike('email', email).neq('id', id).maybeSingle()
        if (clash) throw new RuleError('Another user already has that email.', 409)
        const { error } = await ctx.admin.auth.admin.updateUserById(id, { email, email_confirm: true })
        if (error) throw new RuleError(error.message, 400)
        // The auth trigger also syncs this; set it directly so the change shows at once.
        await ctx.admin.from('profiles').update({ email }).eq('id', id)
        changes.email = { from: target.email, to: email }
      }
    }

    if (ctx.body.display_name !== undefined) {
      const display_name = cleanName(ctx.body.display_name)
      if (display_name !== target.display_name) {
        const { error } = await ctx.admin.from('profiles').update({ display_name }).eq('id', id)
        if (error) throw error
        changes.display_name = { from: target.display_name, to: display_name }
      }
    }

    if (Object.keys(changes).length > 0) {
      await audit(ctx, 'update_user', { id, label: labelOf(target) }, changes)
    }
    return { id, changed: Object.keys(changes) }
  }),
)
