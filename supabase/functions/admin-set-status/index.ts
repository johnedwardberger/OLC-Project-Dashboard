// Admin › Deactivate / Reactivate. Deactivating also bans the login in
// Supabase Auth so existing sessions stop working.
import { adminHandler, audit, labelOf, loadTarget } from '../_shared/admin.ts'
import { RuleError, cleanId, forbidSelf } from '../_shared/rules.ts'

Deno.serve(
  adminHandler(async (ctx) => {
    const id = cleanId(ctx.body.user_id)
    const status = ctx.body.status
    if (status !== 'active' && status !== 'deactivated') throw new RuleError('Status must be active or deactivated.')
    forbidSelf(ctx.caller, id, status === 'deactivated' ? 'deactivate' : 'change the status of')

    const target = await loadTarget(ctx, id)
    if (target.status === status) return { id, status }

    const { error: banError } = await ctx.admin.auth.admin.updateUserById(id, {
      ban_duration: status === 'deactivated' ? '876000h' : 'none',
    })
    if (banError) throw new RuleError(banError.message, 400)

    const { error } = await ctx.admin.from('profiles').update({ status }).eq('id', id)
    if (error) throw error

    await audit(ctx, status === 'deactivated' ? 'deactivate_user' : 'reactivate_user', { id, label: labelOf(target) })
    return { id, status }
  }),
)
