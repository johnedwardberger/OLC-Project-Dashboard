// Admin › Delete user (permanent). Requires the user's name typed to confirm.
// Their content stays and shows as "Former user".
import { adminHandler, audit, labelOf, loadTarget } from '../_shared/admin.ts'
import { RuleError, cleanId, forbidSelf, namesMatch } from '../_shared/rules.ts'

Deno.serve(
  adminHandler(async (ctx) => {
    const id = cleanId(ctx.body.user_id)
    forbidSelf(ctx.caller, id, 'delete')
    const target = await loadTarget(ctx, id)
    if (!namesMatch(ctx.body.confirm_name, target.display_name || target.email)) {
      throw new RuleError("The name you typed doesn't match. Nothing was deleted.")
    }

    // Audit first so the entry exists even if the delete half-fails.
    await audit(ctx, 'delete_user', { id, label: labelOf(target) })

    const { error } = await ctx.admin.auth.admin.deleteUser(id)
    if (error) throw new RuleError(error.message, 400)
    return { id, deleted: true }
  }),
)
